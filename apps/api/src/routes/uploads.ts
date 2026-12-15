import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ALLOWED_DOC_MIMES,
  createPresignedUploadInfo,
  getDocumentMetadata,
  readCoachDocument,
  saveCoachDocument,
} from '../services/storage';

const uploadCoachDocSchema = z.object({
  docType: z.enum(['CERTIFICATION', 'KYC']),
  fileName: z.string().min(1).max(160),
  mimeType: z.string().min(3).max(80),
  contentBase64: z.string().min(4),
});

const presignSchema = z.object({
  docType: z.enum(['CERTIFICATION', 'KYC']),
  fileName: z.string().min(1).max(160),
  mimeType: z.string().min(3).max(80),
});

export async function uploadRoutes(app: FastifyInstance) {
  // Optional presign helper (returns S3/R2 URL when configured, or direct API endpoint)
  app.post('/uploads/presign', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }
    const parsed = presignSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    if (!ALLOWED_DOC_MIMES.has(parsed.data.mimeType)) {
      return reply.status(400).send({ error: 'UNSUPPORTED_FILE_TYPE', allowed: Array.from(ALLOWED_DOC_MIMES) });
    }

    const baseUrl = `${request.protocol}://${request.headers.host || 'localhost:4000'}`;
    const info = createPresignedUploadInfo({
      ownerId: request.user.sub,
      ...parsed.data,
      baseUrl,
    });
    return reply.send(info);
  });

  // Direct authenticated upload for Coach Certification / KYC PDF or image
  app.post('/uploads/coach-doc', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }
    const parsed = uploadCoachDocSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const buffer = Buffer.from(parsed.data.contentBase64, 'base64');
    const baseUrl = `${request.protocol}://${request.headers.host || 'localhost:4000'}`;

    try {
      const stored = await saveCoachDocument({
        ownerId: request.user.sub,
        docType: parsed.data.docType,
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType,
        buffer,
        baseUrl,
      });
      return reply.status(201).send({ document: stored });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UPLOAD_FAILED';
      return reply.status(400).send({ error: code });
    }
  });

  // Protected document download/preview (only owning Coach or ADMIN may view KYC/Cert docs!)
  app.get('/uploads/:key', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { key } = request.params as { key: string };
    const meta = getDocumentMetadata(key);
    if (!meta) return reply.status(404).send({ error: 'DOCUMENT_NOT_FOUND' });

    const isAllowed = request.user.role === 'ADMIN' || meta.ownerId === request.user.sub;
    if (!isAllowed) {
      return reply.status(403).send({ error: 'DOCUMENT_ACCESS_DENIED' });
    }

    const data = await readCoachDocument(key);
    if (!data) return reply.status(404).send({ error: 'DOCUMENT_NOT_FOUND' });

    reply.header('Content-Type', meta.mimeType);
    reply.header('Content-Disposition', `inline; filename="${meta.fileName}"`);
    return reply.send(data);
  });
}
