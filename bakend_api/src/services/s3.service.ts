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
    inline?: boolean;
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

    async presignGet({ bucket, key, fileName, expiresInSeconds, inline }) {
      const safeName = sanitizeDownloadFileName(fileName);
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentDisposition: `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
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
const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** Plain-text formats: no NUL bytes and not disguised HTML/SVG/script markup. */
function looksLikeSafeText(bytes: Uint8Array): boolean {
  if (bytes.some((b) => b === 0x00)) return false;
  let start = 0;
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) start = 3; // UTF-8 BOM
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(start))
    .trimStart()
    .toLowerCase();
  return !/^<(!doctype|html|svg|script|\?xml)/.test(head);
}

export function verifyMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) {
    // Tiny text files (e.g. a short .txt) are still valid text
    return mimeType.startsWith("text/") && bytes.length > 0 && looksLikeSafeText(bytes);
  }

  switch (mimeType) {
    // ISO base media (MP4 / MOV): "ftyp" box at offset 4
    case "video/mp4":
    case "video/quicktime":
      return startsWith(bytes, ascii("ftyp"), 4) ||
        startsWith(bytes, ascii("moov"), 4) ||
        startsWith(bytes, ascii("wide"), 4) ||
        startsWith(bytes, ascii("mdat"), 4);
    case "video/webm":
      return startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
    case "video/ogg":
      return startsWith(bytes, ascii("OggS"));
    case "audio/mpeg":
      return startsWith(bytes, ascii("ID3")) || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
    case "text/vtt": {
      const off = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0;
      return startsWith(bytes, ascii("WEBVTT"), off);
    }
    case "application/x-subrip":
    case "text/plain":
    case "text/csv":
    case "text/markdown":
      return looksLikeSafeText(bytes);
    // Office Open XML and zip archives
    case "application/zip":
    case "application/x-zip-compressed":
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
    // Legacy Office (OLE2 compound file)
    case "application/msword":
    case "application/vnd.ms-powerpoint":
    case "application/vnd.ms-excel":
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "application/json": {
      const off = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0;
      const first = bytes.subarray(off).find((b) => b !== 0x20 && b !== 0x0a && b !== 0x0d && b !== 0x09);
      return first === 0x7b || first === 0x5b; // { or [
    }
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
      "This file cannot be opened. It may be damaged or saved with the wrong name. Please choose another file."
    );
  }

  return { actualSizeBytes: head.contentLength };
}

/** Short-lived inline GET link for public media (bucket is not world-readable). */
export async function createPublicMediaViewUrl(params: {
  bucket: string;
  key: string;
  fileName: string;
}): Promise<{ url: string; expiresInSeconds: number }> {
  const expiresInSeconds = 6 * 60 * 60; // long enough to watch and seek a whole video
  const url = await getAdapter().presignGet({
    bucket: params.bucket,
    key: params.key,
    fileName: params.fileName,
    expiresInSeconds,
    inline: true,
  });
  return { url, expiresInSeconds };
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
