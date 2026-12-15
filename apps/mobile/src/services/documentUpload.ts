import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { apiRequest } from '../api/client';

export type CoachDocType = 'CERTIFICATION' | 'KYC';

export interface UploadedCoachDoc {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  docType: CoachDocType;
}

const ALLOWED_PICKER_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/**
 * Opens native file picker for PDF/JPG/PNG/WEBP, reads base64 content,
 * and uploads to MIBOSYNC backend (`POST /uploads/coach-doc`).
 */
export async function pickAndUploadCoachDoc(
  docType: CoachDocType,
  token: string,
): Promise<UploadedCoachDoc | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ALLOWED_PICKER_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const fileName = asset.name || `${docType.toLowerCase()}_${Date.now()}.pdf`;
  const mimeType = asset.mimeType || (fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

  const contentBase64 = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const res = await apiRequest<{ document: UploadedCoachDoc }>('/uploads/coach-doc', {
    method: 'POST',
    token,
    body: {
      docType,
      fileName,
      mimeType,
      contentBase64,
    },
  });

  return res.document;
}
