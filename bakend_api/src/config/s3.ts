// Phase 4: Neon S3-compatible media storage client configuration & security allowlists.
// Separates public media assets (cover flyers, photos) from private documents (IDs, transcripts, consent forms, receipts).
import { S3Client } from "@aws-sdk/client-s3";

export const S3_BUCKETS = {
  publicMedia: process.env.S3_PUBLIC_BUCKET ?? "songa-public-media",
  privateDocs: process.env.S3_PRIVATE_BUCKET ?? "songa-private-documents",
} as const;

export const ALLOWED_UPLOAD_MIME_TYPES = {
  public_media: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
    "video/mp4",
    "video/webm",
    "video/ogg",
    "video/quicktime",
    "text/vtt",
    "application/x-subrip",
    // Course materials (lesson attachments, resources, assignment starter files)
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/msword",
    "application/vnd.ms-powerpoint",
    "application/vnd.ms-excel",
    "application/zip",
    "application/x-zip-compressed",
    "text/plain",
    "text/csv",
    "text/markdown",
    "audio/mpeg",
  ] as const,
  document: [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/msword",
    "application/vnd.ms-powerpoint",
    "application/zip",
    "application/x-zip-compressed",
    "text/plain",
    "text/csv",
    "application/json",
  ] as const,
} as const;

export const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/ogg": "ogv",
  "video/quicktime": "mov",
  "text/vtt": "vtt",
  "application/x-subrip": "srt",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls",
  "text/markdown": "md",
  "audio/mpeg": "mp3",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/msword": "doc",
  "application/vnd.ms-powerpoint": "ppt",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
};

export const UPLOAD_LIMITS = {
  maxImageBytes: 5 * 1024 * 1024, // 5 MB for public images
  maxVideoBytes: 250 * 1024 * 1024, // 250 MB for course videos stored in Neon S3
  get maxDocumentBytes(): number {
    const mb = Number(process.env.MAX_UPLOAD_SIZE_MB || 25);
    return mb * 1024 * 1024;
  },
  get presignedUploadTtlSeconds(): number {
    return Number(process.env.S3_PRESIGNED_UPLOAD_TTL_SECONDS || 300);
  },
  get presignedDownloadTtlSeconds(): number {
    return Number(process.env.S3_PRESIGNED_DOWNLOAD_TTL_SECONDS || 120);
  },
};

/** Size limit for a public media upload, by kind (video, image, other course files). */
export function maxPublicMediaBytes(mimeType: string): number {
  if (mimeType.startsWith("video/")) return UPLOAD_LIMITS.maxVideoBytes;
  if (mimeType.startsWith("image/")) return UPLOAD_LIMITS.maxImageBytes;
  return Math.max(UPLOAD_LIMITS.maxDocumentBytes, 50 * 1024 * 1024);
}

export function getPublicMediaBucket(): string {
  return process.env.S3_PUBLIC_BUCKET ?? S3_BUCKETS.publicMedia;
}

export function getPrivateDocumentsBucket(): string {
  return process.env.S3_PRIVATE_BUCKET ?? S3_BUCKETS.privateDocs;
}

export function getPublicMediaBaseUrl(): string {
  return (
    process.env.S3_PUBLIC_BASE_URL ??
    "https://media.songascholars.org"
  ).replace(/\/+$/, "");
}

let cachedS3Client: S3Client | null = null;

export function getS3Client(): S3Client {
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: process.env.S3_REGION ?? "eu-central-1",
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return cachedS3Client;
}
