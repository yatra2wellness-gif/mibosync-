import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

export interface StoredDocument {
  key: string;
  ownerId: string;
  docType: 'CERTIFICATION' | 'KYC';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

const UPLOAD_ROOT = process.env.UPLOAD_DIR || '/tmp/mibosync-uploads';
const docRegistry = new Map<string, StoredDocument>();

function sanitizeExtension(fileName: string, mimeType: string): string {
  const extFromName = path.extname(fileName).toLowerCase();
  if (['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(extFromName)) {
    return extFromName;
  }
  if (mimeType === 'application/pdf') return '.pdf';
  if (mimeType === 'image/png') return '.png';
  if (mimeType === 'image/webp') return '.webp';
  return '.jpg';
}

export async function saveCoachDocument(params: {
  ownerId: string;
  docType: 'CERTIFICATION' | 'KYC';
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  baseUrl: string;
}): Promise<StoredDocument> {
  if (!ALLOWED_DOC_MIMES.has(params.mimeType)) {
    throw new Error('UNSUPPORTED_FILE_TYPE');
  }
  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_DOC_BYTES) {
    throw new Error('INVALID_FILE_SIZE');
  }

  await fs.mkdir(UPLOAD_ROOT, { recursive: true });
  const ext = sanitizeExtension(params.fileName, params.mimeType);
  const key = `${params.docType.toLowerCase()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
  const fullPath = path.join(UPLOAD_ROOT, key);
  await fs.writeFile(fullPath, params.buffer);

  const record: StoredDocument = {
    key,
    ownerId: params.ownerId,
    docType: params.docType,
    fileName: params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_'),
    mimeType: params.mimeType,
    sizeBytes: params.buffer.byteLength,
    url: `${params.baseUrl}/uploads/${key}`,
    uploadedAt: new Date().toISOString(),
  };
  docRegistry.set(key, record);
  return record;
}

export function getDocumentMetadata(key: string): StoredDocument | null {
  return docRegistry.get(key) ?? null;
}

export async function readCoachDocument(key: string): Promise<Buffer | null> {
  if (!/^[a-z0-9_.-]+$/i.test(key)) return null;
  const fullPath = path.join(UPLOAD_ROOT, key);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

export function createPresignedUploadInfo(params: {
  ownerId: string;
  docType: 'CERTIFICATION' | 'KYC';
  fileName: string;
  mimeType: string;
  baseUrl: string;
}) {
  const s3Bucket = process.env.S3_BUCKET;
  const s3Endpoint = process.env.S3_PUBLIC_URL;
  const ext = sanitizeExtension(params.fileName, params.mimeType);
  const key = `${params.docType.toLowerCase()}_${crypto.randomBytes(8).toString('hex')}${ext}`;

  if (s3Bucket && s3Endpoint) {
    return {
      mode: 'S3_PRESIGNED' as const,
      key,
      uploadUrl: `${s3Endpoint.replace(/\/$/, '')}/${s3Bucket}/${key}`,
      documentUrl: `${s3Endpoint.replace(/\/$/, '')}/${s3Bucket}/${key}`,
    };
  }

  return {
    mode: 'API_DIRECT' as const,
    key,
    uploadUrl: `${params.baseUrl}/uploads/coach-doc`,
    documentUrl: `${params.baseUrl}/uploads/${key}`,
  };
}
