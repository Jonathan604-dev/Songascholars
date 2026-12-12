// Phase 10: Real Neon S3 3-step presigned upload & 120s private document download helper.
import { apiFetch } from "./client";

export interface PresignedUploadResult {
  recordId: string;
  purpose: "public_media" | "document";
  bucket: string;
  s3Key: string;
  publicUrl?: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

export interface ConfirmedUploadResult {
  confirmed: true;
  recordId: string;
  purpose: "public_media" | "document";
  url?: string;
  fileName?: string;
  sizeBytes: number;
}

export async function uploadFileToNeonS3(params: {
  file: File;
  purpose: "public_media" | "document";
  category: string;
  alt?: string;
}): Promise<ConfirmedUploadResult> {
  // 1. Request presigned PUT URL from backend
  const presigned = await apiFetch<PresignedUploadResult>(
    "/media/presign-upload",
    {
      method: "POST",
      entity: "cms",
      body: {
        purpose: params.purpose,
        fileName: params.file.name,
        mimeType: params.file.type,
        sizeBytes: params.file.size,
        category: params.category,
        ...(params.alt ? { alt: params.alt } : {}),
      },
    }
  );

  // 2. Upload directly to Neon S3 via presigned PUT
  const putRes = await fetch(presigned.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": params.file.type,
    },
    body: params.file,
  });

  if (!putRes.ok) {
    throw new Error(`Direct S3 upload failed with status ${putRes.status}`);
  }

  // 3. Confirm upload so backend verifies HeadObject + magic bytes
  return apiFetch<ConfirmedUploadResult>("/media/confirm-upload", {
    method: "POST",
    entity: "cms",
    body: {
      purpose: params.purpose,
      recordId: presigned.recordId,
    },
  });
}

export async function getPrivateDocumentDownloadUrl(documentId: string) {
  return apiFetch<{
    documentId: string;
    fileName: string;
    downloadUrl: string;
    expiresInSeconds: number;
  }>(`/media/documents/${documentId}/download-url`, {
    skipCache: true, // SECURITY: Never cache presigned URLs in IndexedDB!
  });
}
