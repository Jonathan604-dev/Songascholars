// Phase 4: Media library & private document service (Neon S3 bucket isolation + ownership/RBAC guards).
import { getPool, type QueryExecutor } from "../config/database.js";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  getPrivateDocumentsBucket,
  getPublicMediaBaseUrl,
  getPublicMediaBucket,
  UPLOAD_LIMITS,
} from "../config/s3.js";
import { getEffectivePermissionsForRole } from "../middlewares/rbac.middleware.js";
import type { AuthenticatedRequestUser, RoleKey } from "../types/index.js";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import type {
  ConfirmUploadInput,
  PresignUploadInput,
} from "../validators/media.validator.js";
import {
  createPresignedUploadUrl,
  createPrivateDownloadUrl,
  deleteS3Object,
  generateSafeObjectKey,
  verifyUploadedS3Object,
} from "./s3.service.js";

export interface MediaServiceDeps {
  query: QueryExecutor["query"];
}

let customDeps: MediaServiceDeps | null = null;

export function setMediaServiceDeps(deps: MediaServiceDeps | null): void {
  customDeps = deps;
}

function getQuery(): QueryExecutor["query"] {
  if (customDeps) return customDeps.query;
  return (text, params) => getPool().query(text, params ? [...params] : undefined);
}

const PRIVILEGED_DOC_VIEW_ROLES = new Set<RoleKey>([
  "coordinator",
  "manager",
  "finance",
  "admin",
  "super_admin",
]);

const PUBLIC_MEDIA_UPLOAD_ROLES = new Set<RoleKey>([
  "content_editor",
  "coordinator",
  "manager",
  "admin",
  "super_admin",
]);

export async function presignUpload(
  user: AuthenticatedRequestUser,
  input: PresignUploadInput
) {
  const mime = input.mimeType.trim().toLowerCase();

  // Explicitly block dangerous types (SVG/HTML/executables)
  if (mime === "image/svg+xml" || mime === "text/html") {
    throw new ValidationError(`MIME type '${mime}' is strictly prohibited`);
  }

  const query = getQuery();

  if (input.purpose === "public_media") {
    const perms = await getEffectivePermissionsForRole(user.role);
    const hasMediaCreate =
      perms.media?.actions.includes("create") ||
      PUBLIC_MEDIA_UPLOAD_ROLES.has(user.role);
    if (!hasMediaCreate) {
      throw new ForbiddenError(
        "You do not have permission to upload public media assets"
      );
    }

    if (
      !(ALLOWED_UPLOAD_MIME_TYPES.public_media as readonly string[]).includes(mime)
    ) {
      throw new ValidationError(
        `Invalid MIME type for public media. Allowed: ${ALLOWED_UPLOAD_MIME_TYPES.public_media.join(", ")}`
      );
    }

    const isVideo = mime.startsWith("video/");
    const maxBytes = isVideo ? UPLOAD_LIMITS.maxVideoBytes : UPLOAD_LIMITS.maxImageBytes;
    if (input.sizeBytes > maxBytes) {
      throw new ValidationError(
        `${isVideo ? "Course videos" : "Public media assets"} must be at most ${Math.round(maxBytes / (1024 * 1024))} MB`
      );
    }

    const trimmedAlt = (input.alt ?? "").trim();
    if (trimmedAlt.length < 3) {
      throw new ValidationError(
        "Public media uploads require descriptive alt text (minimum 3 characters) for accessibility."
      );
    }

    const bucket = getPublicMediaBucket();
    const s3Key = generateSafeObjectKey("public_media", mime);
    const publicUrl = `${getPublicMediaBaseUrl()}/${s3Key}`;

    const inserted = await query<{ id: string }>(
      `
        INSERT INTO media_items (
          file_name, s3_bucket, s3_key, url, alt, category, size_bytes, mime_type,
          source, attribution, uploaded_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id
      `,
      [
        input.fileName,
        bucket,
        s3Key,
        publicUrl,
        trimmedAlt,
        input.category,
        input.sizeBytes,
        mime,
        input.source ?? "songa",
        input.attribution ?? null,
        user.id,
      ]
    );

    const recordId = inserted.rows[0]?.id;
    if (!recordId) {
      throw new Error("Failed to create media_items record");
    }

    const signed = await createPresignedUploadUrl({
      bucket,
      key: s3Key,
      mimeType: mime,
      sizeBytes: input.sizeBytes,
      isPublicMedia: true,
    });

    return {
      recordId,
      purpose: input.purpose,
      bucket,
      s3Key,
      publicUrl,
      uploadUrl: signed.uploadUrl,
      expiresInSeconds: signed.expiresInSeconds,
    };
  }

  // Private document upload
  if (
    !(ALLOWED_UPLOAD_MIME_TYPES.document as readonly string[]).includes(mime)
  ) {
    throw new ValidationError(
      `Invalid MIME type for document. Allowed: ${ALLOWED_UPLOAD_MIME_TYPES.document.join(", ")}`
    );
  }

  if (input.sizeBytes > UPLOAD_LIMITS.maxDocumentBytes) {
    throw new ValidationError(
      `Documents must be at most ${Math.round(UPLOAD_LIMITS.maxDocumentBytes / (1024 * 1024))} MB`
    );
  }

  const bucket = getPrivateDocumentsBucket();
  const s3Key = generateSafeObjectKey("document", mime);

  const inserted = await query<{ id: string }>(
    `
      INSERT INTO uploaded_documents (
        owner_id, s3_bucket, s3_key, file_name, size_bytes, mime_type, category, upload_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
      RETURNING id
    `,
    [
      user.id,
      bucket,
      s3Key,
      input.fileName,
      input.sizeBytes,
      mime,
      input.category,
    ]
  );

  const recordId = inserted.rows[0]?.id;
  if (!recordId) {
    throw new Error("Failed to create uploaded_documents record");
  }

  const signed = await createPresignedUploadUrl({
    bucket,
    key: s3Key,
    mimeType: mime,
    sizeBytes: input.sizeBytes,
    isPublicMedia: false,
  });

  return {
    recordId,
    purpose: input.purpose,
    bucket,
    s3Key,
    uploadUrl: signed.uploadUrl,
    expiresInSeconds: signed.expiresInSeconds,
  };
}

export async function confirmUpload(
  user: AuthenticatedRequestUser,
  input: ConfirmUploadInput
) {
  const query = getQuery();

  if (input.purpose === "public_media") {
    const res = await query<{
      id: string;
      s3_bucket: string;
      s3_key: string;
      mime_type: string;
      uploaded_by: string;
      url: string;
      alt: string;
    }>(
      `
        SELECT id, s3_bucket, s3_key, mime_type, uploaded_by, url, alt
        FROM media_items
        WHERE id = $1
      `,
      [input.recordId]
    );

    const item = res.rows[0];
    if (!item) {
      throw new NotFoundError("Media item not found");
    }
    if (
      item.uploaded_by !== user.id &&
      user.role !== "admin" &&
      user.role !== "super_admin"
    ) {
      throw new ForbiddenError("You can only confirm your own media uploads");
    }

    const verified = await verifyUploadedS3Object({
      bucket: item.s3_bucket,
      key: item.s3_key,
      expectedMimeType: item.mime_type,
      expectedMaxBytes: UPLOAD_LIMITS.maxImageBytes,
    });

    await query(
      "UPDATE media_items SET size_bytes = $1 WHERE id = $2",
      [verified.actualSizeBytes, item.id]
    );

    await query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'media_upload_confirmed', 'media', $2, 'Confirmed public media upload via S3 HeadObject + magic bytes', 'success')
      `,
      [user.id, item.id]
    );

    return {
      confirmed: true,
      recordId: item.id,
      purpose: "public_media" as const,
      url: item.url,
      alt: item.alt,
      sizeBytes: verified.actualSizeBytes,
    };
  }

  // Private document confirmation
  const res = await query<{
    id: string;
    owner_id: string;
    s3_bucket: string;
    s3_key: string;
    mime_type: string;
    file_name: string;
  }>(
    `
      SELECT id, owner_id, s3_bucket, s3_key, mime_type, file_name
      FROM uploaded_documents
      WHERE id = $1
    `,
    [input.recordId]
  );

  const doc = res.rows[0];
  if (!doc) {
    throw new NotFoundError("Document record not found");
  }
  if (
    doc.owner_id !== user.id &&
    user.role !== "admin" &&
    user.role !== "super_admin"
  ) {
    throw new ForbiddenError("You can only confirm your own document uploads");
  }

  const verified = await verifyUploadedS3Object({
    bucket: doc.s3_bucket,
    key: doc.s3_key,
    expectedMimeType: doc.mime_type,
    expectedMaxBytes: UPLOAD_LIMITS.maxDocumentBytes,
  });

  await query(
    `
      UPDATE uploaded_documents
      SET upload_status = 'uploaded', size_bytes = $1
      WHERE id = $2
    `,
    [verified.actualSizeBytes, doc.id]
  );

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'document_upload_confirmed', 'media', $2, 'Confirmed private document upload via S3 HeadObject + magic bytes', 'success')
    `,
    [user.id, doc.id]
  );

  return {
    confirmed: true,
    recordId: doc.id,
    purpose: "document" as const,
    fileName: doc.file_name,
    uploadStatus: "uploaded" as const,
    sizeBytes: verified.actualSizeBytes,
  };
}

export async function listPublicMedia() {
  const query = getQuery();
  const res = await query(
    `
      SELECT id, file_name, s3_bucket, s3_key, url, alt, category, size_bytes,
             mime_type, source, attribution, uploaded_by, uploaded_at
      FROM media_items
      ORDER BY uploaded_at DESC
      LIMIT 200
    `
  );
  return res.rows;
}

export async function deletePublicMedia(
  user: AuthenticatedRequestUser,
  mediaId: string
): Promise<void> {
  const query = getQuery();
  const res = await query<{ id: string; s3_bucket: string; s3_key: string }>(
    "SELECT id, s3_bucket, s3_key FROM media_items WHERE id = $1",
    [mediaId]
  );
  const item = res.rows[0];
  if (!item) {
    throw new NotFoundError("Media item not found");
  }

  await deleteS3Object({ bucket: item.s3_bucket, key: item.s3_key });
  await query("DELETE FROM media_items WHERE id = $1", [item.id]);
  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'media_deleted', 'media', $2, 'Deleted public media asset from S3 and database', 'success')
    `,
    [user.id, item.id]
  );
}

export async function listDocuments(user: AuthenticatedRequestUser) {
  const query = getQuery();
  if (PRIVILEGED_DOC_VIEW_ROLES.has(user.role)) {
    const res = await query(
      `
        SELECT id, owner_id, application_id, transaction_id, submission_id,
               file_name, size_bytes, mime_type, category, upload_status, created_at
        FROM uploaded_documents
        ORDER BY created_at DESC
        LIMIT 200
      `
    );
    return res.rows;
  }

  const res = await query(
    `
      SELECT id, owner_id, application_id, transaction_id, submission_id,
             file_name, size_bytes, mime_type, category, upload_status, created_at
      FROM uploaded_documents
      WHERE owner_id = $1
      ORDER BY created_at DESC
      LIMIT 200
    `,
    [user.id]
  );
  return res.rows;
}

export async function getPrivateDocumentDownloadUrl(
  user: AuthenticatedRequestUser,
  documentId: string
) {
  const query = getQuery();
  const res = await query<{
    id: string;
    owner_id: string;
    s3_bucket: string;
    s3_key: string;
    file_name: string;
    upload_status: string;
  }>(
    `
      SELECT id, owner_id, s3_bucket, s3_key, file_name, upload_status
      FROM uploaded_documents
      WHERE id = $1
    `,
    [documentId]
  );

  const doc = res.rows[0];
  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const isOwner = doc.owner_id === user.id;
  const isPrivilegedReviewer = PRIVILEGED_DOC_VIEW_ROLES.has(user.role);
  if (!isOwner && !isPrivilegedReviewer) {
    throw new ForbiddenError(
      "You do not have permission to download this private document"
    );
  }

  const signed = await createPrivateDownloadUrl({
    bucket: doc.s3_bucket,
    key: doc.s3_key,
    fileName: doc.file_name,
  });

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'document_download_presigned', 'media', $2, 'Issued 120s presigned GET URL for private document', 'success')
    `,
    [user.id, doc.id]
  );

  return {
    documentId: doc.id,
    fileName: doc.file_name,
    downloadUrl: signed.downloadUrl,
    expiresInSeconds: signed.expiresInSeconds,
  };
}

export async function deletePrivateDocument(
  user: AuthenticatedRequestUser,
  documentId: string
): Promise<void> {
  const query = getQuery();
  const res = await query<{
    id: string;
    owner_id: string;
    s3_bucket: string;
    s3_key: string;
  }>(
    "SELECT id, owner_id, s3_bucket, s3_key FROM uploaded_documents WHERE id = $1",
    [documentId]
  );
  const doc = res.rows[0];
  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const isOwner = doc.owner_id === user.id;
  const isAdmin = user.role === "admin" || user.role === "super_admin";
  if (!isOwner && !isAdmin) {
    throw new ForbiddenError(
      "You do not have permission to delete this document"
    );
  }

  await deleteS3Object({ bucket: doc.s3_bucket, key: doc.s3_key });
  await query("DELETE FROM uploaded_documents WHERE id = $1", [doc.id]);
  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'document_deleted', 'media', $2, 'Deleted private document from S3 and database', 'success')
    `,
    [user.id, doc.id]
  );
}
