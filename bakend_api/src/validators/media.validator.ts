// Phase 4: Strict Zod schemas for Neon S3 presigned uploads & confirmation.
import { z } from "zod";
import { uuidSchema } from "./common.validator.js";

export const presignUploadBodySchema = z
  .object({
    purpose: z.enum(["public_media", "document"]),
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().min(3).max(120),
    sizeBytes: z.number().int().positive(),
    category: z.string().trim().min(2).max(80),
    alt: z.string().trim().max(500).optional(),
    source: z.enum(["stock", "songa"]).optional().default("songa"),
    attribution: z.string().trim().max(255).optional(),
  })
  .strict();

export const confirmUploadBodySchema = z
  .object({
    purpose: z.enum(["public_media", "document"]),
    recordId: uuidSchema,
  })
  .strict();

export type PresignUploadInput = z.infer<typeof presignUploadBodySchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadBodySchema>;
