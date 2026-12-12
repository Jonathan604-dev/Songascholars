// Phase 4: Neon S3-compatible media storage client configuration & security allowlists.
// Separates public media assets (cover flyers, photos) from private documents (IDs, transcripts, consent forms, receipts).
import { S3Client } from "@aws-sdk/client-s3";

export const S3_BUCKETS = {
  publicMedia: process.env.S3_PUBLIC_BUCKET ?? "songa-public-media",
  privateDocs: process.env.S3_PRIVATE_BUCKET ?? "songa-private-documents",
} as const;

export const ALLOWED_UPLOAD_MIME_TYPES = {
  public_media: ["image/jpeg", "image/png", "image/webp", "image/avif"] as const,
  document: ["application/pdf", "image/jpeg", "image/png"] as const,
} as const;

export const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
};

export const UPLOAD_LIMITS = {
  maxImageBytes: 5 * 1024 * 1024, // 5 MB for public images
  get maxDocumentBytes(): number {
    const mb = Number(process.env.MAX_UPLOAD_SIZE_MB || 10);
    return mb * 1024 * 1024;
  },
  get presignedUploadTtlSeconds(): number {
    return Number(process.env.S3_PRESIGNED_UPLOAD_TTL_SECONDS || 300);
  },
  get presignedDownloadTtlSeconds(): number {
    return Number(process.env.S3_PRESIGNED_DOWNLOAD_TTL_SECONDS || 120);
  },
};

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
