// Phase 4: Neon S3-compatible media storage client configuration.
// Separates public media assets (cover flyers, photos) from private documents (IDs, transcripts, consent forms, receipts).

export const S3_BUCKETS = {
  publicMedia: process.env.S3_PUBLIC_BUCKET ?? "songa-public-media",
  privateDocs: process.env.S3_PRIVATE_BUCKET ?? "songa-private-documents",
} as const;

export const ALLOWED_UPLOAD_MIME_TYPES = {
  media: ["image/jpeg", "image/png", "image/webp", "image/avif"],
  documents: ["application/pdf", "image/jpeg", "image/png"],
} as const;
