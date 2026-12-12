// Phase 4: Neon S3 presigned upload/download, HeadObject + magic-byte verification, and object deletion.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "node:crypto";
import {
  getS3Client,
  MIME_TO_EXTENSION,
  UPLOAD_LIMITS,
} from "../config/s3.js";
import { ValidationError } from "../utils/errors.js";

export type UploadPurpose = "public_media" | "document";

export interface S3Adapter {
  presignPut(params: {
    bucket: string;
    key: string;
    mimeType: string;
    sizeBytes: number;
    cacheControl?: string;
    expiresInSeconds: number;
  }): Promise<string>;
  headObject(params: {
    bucket: string;
    key: string;
  }): Promise<{ contentLength: number; contentType: string | undefined }>;
  readMagicBytes(params: {
    bucket: string;
    key: string;
  }): Promise<Uint8Array>;
  presignGet(params: {
    bucket: string;
    key: string;
    fileName: string;
    expiresInSeconds: number;
  }): Promise<string>;
  deleteObject(params: { bucket: string; key: string }): Promise<void>;
}

function sanitizeDownloadFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

function createAwsS3Adapter(): S3Adapter {
  return {
    async presignPut({
      bucket,
      key,
      mimeType,
      sizeBytes,
      cacheControl,
      expiresInSeconds,
    }) {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: sizeBytes,
        ...(cacheControl ? { CacheControl: cacheControl } : {}),
      });
      return getSignedUrl(getS3Client(), command, {
        expiresIn: expiresInSeconds,
      });
    },

    async headObject({ bucket, key }) {
      const res = await getS3Client().send(
        new HeadObjectCommand({ Bucket: bucket, Key: key })
      );
      return {
        contentLength: res.ContentLength ?? 0,
        contentType: res.ContentType,
      };
    },

    async readMagicBytes({ bucket, key }) {
      const res = await getS3Client().send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          Range: "bytes=0-15",
        })
      );
      if (!res.Body) {
        return new Uint8Array(0);
      }
      return res.Body.transformToByteArray();
    },

    async presignGet({ bucket, key, fileName, expiresInSeconds }) {
      const safeName = sanitizeDownloadFileName(fileName);
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${safeName}"`,
      });
      return getSignedUrl(getS3Client(), command, {
        expiresIn: expiresInSeconds,
      });
    },

    async deleteObject({ bucket, key }) {
      await getS3Client().send(
        new DeleteObjectCommand({ Bucket: bucket, Key: key })
      );
    },
  };
}

let activeAdapter: S3Adapter | null = null;

export function setS3Adapter(adapter: S3Adapter | null): void {
  activeAdapter = adapter;
}

function getAdapter(): S3Adapter {
  return activeAdapter ?? createAwsS3Adapter();
}

/**
 * Generates a server-controlled random S3 key: <purpose>/<yyyy>/<mm>/<uuid>.<ext>.
 * Never trusts user-supplied file paths (prevents path traversal and overwrite attacks).
 */
export function generateSafeObjectKey(
  purpose: UploadPurpose,
  mimeType: string,
  now: Date = new Date()
): string {
  const ext = MIME_TO_EXTENSION[mimeType];
  if (!ext) {
    throw new ValidationError(`Unsupported MIME type: ${mimeType}`);
  }
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${purpose}/${year}/${month}/${crypto.randomUUID()}.${ext}`;
}

/**
 * Verifies the first 16 bytes of an uploaded object match its declared MIME type.
 * Blocks spoofed executables, HTML, or SVG disguised as JPEG/PNG/PDF.
 */
export function verifyMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;

  switch (mimeType) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x45 && // E
        bytes[10] === 0x42 && // B
        bytes[11] === 0x50 // P
      );
    case "image/avif":
      return (
        bytes.length >= 12 &&
        bytes[4] === 0x66 && // f
        bytes[5] === 0x74 && // t
        bytes[6] === 0x79 && // y
        bytes[7] === 0x70 // p
      );
    case "application/pdf":
      return (
        bytes.length >= 5 &&
        bytes[0] === 0x25 && // %
        bytes[1] === 0x50 && // P
        bytes[2] === 0x44 && // D
        bytes[3] === 0x46 && // F
        bytes[4] === 0x2d // -
      );
    default:
      return false;
  }
}

export async function createPresignedUploadUrl(params: {
  bucket: string;
  key: string;
  mimeType: string;
  sizeBytes: number;
  isPublicMedia: boolean;
}): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
  const expiresInSeconds = UPLOAD_LIMITS.presignedUploadTtlSeconds;
  const uploadUrl = await getAdapter().presignPut({
    bucket: params.bucket,
    key: params.key,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    cacheControl: params.isPublicMedia
      ? "public, max-age=31536000, immutable"
      : undefined,
    expiresInSeconds,
  });
  return { uploadUrl, expiresInSeconds };
}

export async function verifyUploadedS3Object(params: {
  bucket: string;
  key: string;
  expectedMimeType: string;
  expectedMaxBytes: number;
}): Promise<{ actualSizeBytes: number }> {
  const adapter = getAdapter();
  const head = await adapter.headObject({
    bucket: params.bucket,
    key: params.key,
  });

  if (head.contentLength <= 0 || head.contentLength > params.expectedMaxBytes) {
    throw new ValidationError(
      "Uploaded file size is invalid or exceeds the allowed limit"
    );
  }

  if (
    head.contentType &&
    head.contentType.split(";")[0]?.trim().toLowerCase() !==
      params.expectedMimeType
  ) {
    throw new ValidationError(
      "Uploaded file Content-Type does not match declared MIME type"
    );
  }

  const magic = await adapter.readMagicBytes({
    bucket: params.bucket,
    key: params.key,
  });
  if (!verifyMagicBytes(magic, params.expectedMimeType)) {
    throw new ValidationError(
      "Uploaded file signature (magic bytes) does not match declared MIME type"
    );
  }

  return { actualSizeBytes: head.contentLength };
}

export async function createPrivateDownloadUrl(params: {
  bucket: string;
  key: string;
  fileName: string;
}): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
  const expiresInSeconds = UPLOAD_LIMITS.presignedDownloadTtlSeconds;
  const downloadUrl = await getAdapter().presignGet({
    bucket: params.bucket,
    key: params.key,
    fileName: params.fileName,
    expiresInSeconds,
  });
  return { downloadUrl, expiresInSeconds };
}

export async function deleteS3Object(params: {
  bucket: string;
  key: string;
}): Promise<void> {
  await getAdapter().deleteObject(params);
}
