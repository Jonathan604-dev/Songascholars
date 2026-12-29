// Phase 4: Media library & private document service (Neon S3 bucket isolation + ownership/RBAC guards).
import { getPool, type QueryExecutor } from "../config/database.js";
import crypto from "node:crypto";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  getPrivateDocumentsBucket,
  getPublicMediaBucket,
  maxPublicMediaBytes,
  UPLOAD_LIMITS,
} from "../config/s3.js";
import { getEffectivePermissionsForRole } from "../middlewares/rbac.middleware.js";
import type { AuthenticatedRequestUser, RoleKey } from "../types/index.js";
import {
  ConflictError,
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
  createPublicMediaViewUrl,
  deleteS3Object,
  generateSafeObjectKey,
  verifyUploadedS3Object,
} from "./s3.service.js";
import { cohortCourseMetaSql, isAccessExpired } from "./course-rules.js";
import { getLockedLessonIds } from "./learning.service.js";
import { realtimeService } from "./realtime.service.js";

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

/** Staff who only see the files of the programs they are assigned to. */
const PROGRAM_STAFF_ROLES = new Set<RoleKey>(["coordinator", "manager"]);

/** The program of the application or the assignment a file `d` was sent for, or null. */
const DOCUMENT_PROGRAM_SQL = `COALESCE(
  (SELECT a.program_id FROM applications a WHERE a.id = d.application_id),
  (SELECT pa.program_id
     FROM submissions s
     JOIN assignments asg ON asg.id = s.assignment_id
     JOIN cohorts c ON c.id = asg.cohort_id
     JOIN program_activities pa ON pa.id = c.activity_id
    WHERE s.id = d.submission_id)
)`;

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

    const maxBytes = maxPublicMediaBytes(mime);
    if (input.sizeBytes > maxBytes) {
      const kind = mime.startsWith("video/")
        ? "Videos"
        : mime.startsWith("image/")
          ? "Images"
          : "Files";
      throw new ValidationError(
        `${kind} must be at most ${Math.round(maxBytes / (1024 * 1024))} MB`
      );
    }

    // Alt text: images must be described by the uploader (accessibility); for
    // videos and documents a readable form of the file name is used instead.
    if (mime.startsWith("image/") && (input.alt ?? "").trim().length < 3) {
      throw new ValidationError("Images need alt text (at least 3 characters) describing them");
    }
    const fallbackAlt = input.fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    const trimmedAlt = ((input.alt ?? "").trim() || fallbackAlt || "Uploaded file").padEnd(3, ".");

    const bucket = getPublicMediaBucket();
    const s3Key = generateSafeObjectKey("public_media", mime);
    // The bucket is not world-readable: files are served through the API, which
    // redirects to a short-lived signed link.
    const mediaId = crypto.randomUUID();
    const publicUrl = publicMediaFileUrl(mediaId);

    const inserted = await query<{ id: string }>(
      `
        INSERT INTO media_items (
          id, file_name, s3_bucket, s3_key, url, alt, category, size_bytes, mime_type,
          source, attribution, uploaded_by
        )
        VALUES ($12, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
        mediaId,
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
      expectedMaxBytes: maxPublicMediaBytes(item.mime_type),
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
  tellOwnerDocumentsChanged(doc.owner_id);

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

/** Shows a new or deleted file at once on the owner's other open pages. */
function tellOwnerDocumentsChanged(ownerId: string): void {
  realtimeService.broadcastInvalidation({
    rooms: [`user:${ownerId}`],
    entity: "documents",
    scope: "user",
  });
}

/** Files that belong to sent work, a sent application or a finance record stay: staff still need them. */
const DOCUMENT_IN_USE_SQL = `(
  d.submission_id IS NOT NULL
  OR d.transaction_id IS NOT NULL
  OR EXISTS (
    SELECT 1 FROM applications a WHERE a.id = d.application_id AND a.status <> 'draft'
  )
)`;

export async function listDocuments(user: AuthenticatedRequestUser) {
  const query = getQuery();
  if (PROGRAM_STAFF_ROLES.has(user.role)) {
    const res = await query(
      `
        SELECT d.id, d.owner_id, d.application_id, d.transaction_id, d.submission_id,
               d.file_name, d.size_bytes, d.mime_type, d.category, d.upload_status, d.created_at
        FROM uploaded_documents d
        WHERE d.owner_id = $1 OR ${DOCUMENT_PROGRAM_SQL} = ANY($2::uuid[])
        ORDER BY d.created_at DESC
        LIMIT 200
      `,
      [user.id, user.assignedProgramIds]
    );
    return res.rows;
  }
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
      SELECT d.id, d.owner_id, d.application_id, d.transaction_id, d.submission_id,
             d.file_name, d.size_bytes, d.mime_type, d.category, d.upload_status, d.created_at,
             ${DOCUMENT_IN_USE_SQL} AS in_use,
             COALESCE(
               (SELECT asg.title FROM submissions s
                JOIN assignments asg ON asg.id = s.assignment_id WHERE s.id = d.submission_id),
               (SELECT o.title FROM applications a
                JOIN opportunities o ON o.id = a.opportunity_id WHERE a.id = d.application_id)
             ) AS used_in
      FROM uploaded_documents d
      -- A file whose upload stopped half way cannot be opened, so it is not shown.
      WHERE d.owner_id = $1 AND d.upload_status = 'uploaded'
      ORDER BY d.created_at DESC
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
    transaction_id: string | null;
    program_id: string | null;
  }>(
    `
      SELECT d.id, d.owner_id, d.s3_bucket, d.s3_key, d.file_name, d.upload_status,
             d.transaction_id, ${DOCUMENT_PROGRAM_SQL} AS program_id
      FROM uploaded_documents d
      WHERE d.id = $1
    `,
    [documentId]
  );

  const doc = res.rows[0];
  if (!doc) {
    throw new NotFoundError("Document not found");
  }

  const isOwner = doc.owner_id === user.id;
  // Coordinators and managers never open receipts or files sent to another program.
  const isOtherProgram =
    PROGRAM_STAFF_ROLES.has(user.role) &&
    (Boolean(doc.transaction_id) ||
      (Boolean(doc.program_id) && !user.assignedProgramIds.includes(String(doc.program_id))));
  const isPrivilegedReviewer = PRIVILEGED_DOC_VIEW_ROLES.has(user.role) && !isOtherProgram;
  if (
    !isOwner &&
    !isPrivilegedReviewer &&
    !(await isHandedInToMentor(user, doc.id)) &&
    !(await isCourseFileForLearner(user, doc.id))
  ) {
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
    in_use: boolean;
  }>(
    `SELECT d.id, d.owner_id, d.s3_bucket, d.s3_key, ${DOCUMENT_IN_USE_SQL} AS in_use
     FROM uploaded_documents d WHERE d.id = $1`,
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
  if (doc.in_use && !isAdmin) {
    throw new ConflictError(
      "This file is part of an application, an assignment or a finance record, so it cannot be deleted."
    );
  }

  await deleteS3Object({ bucket: doc.s3_bucket, key: doc.s3_key });
  await query("DELETE FROM uploaded_documents WHERE id = $1", [doc.id]);
  tellOwnerDocumentsChanged(doc.owner_id);
  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'document_deleted', 'media', $2, 'Deleted private document from S3 and database', 'success')
    `,
    [user.id, doc.id]
  );
}

/** API URL that serves a public media item (see getPublicMediaFileTarget). */
export function publicMediaFileUrl(mediaId: string): string {
  const base = (process.env.BACKEND_PUBLIC_URL || `http://localhost:${process.env.PORT || 4000}`).replace(/\/+$/, "");
  return `${base}/api/v1/public/media/${mediaId}/file`;
}

/**
 * Where to send a browser asking for a public media item: inline data for
 * data: URLs, otherwise a short-lived signed S3 link (the bucket is private).
 */
export async function getPublicMediaFileTarget(mediaId: string): Promise<
  | { kind: "data"; mimeType: string; body: Buffer }
  | { kind: "redirect"; url: string; maxAgeSeconds: number }
  | null
> {
  const query = getQuery();
  const res = await query<{
    url: string | null;
    mime_type: string | null;
    s3_bucket: string | null;
    s3_key: string | null;
    file_name: string | null;
  }>(
    "SELECT url, mime_type, s3_bucket, s3_key, file_name FROM media_items WHERE id = $1 LIMIT 1",
    [mediaId]
  );
  const row = res.rows[0];
  if (!row) return null;

  if (row.url?.startsWith("data:")) {
    const match = /^data:([^;]+);base64,(.+)$/s.exec(row.url);
    if (match?.[2]) {
      return { kind: "data", mimeType: match[1] || row.mime_type || "application/octet-stream", body: Buffer.from(match[2], "base64") };
    }
  }
  if (row.s3_bucket && row.s3_key && !row.s3_key.startsWith("courses/")) {
    const signed = await createPublicMediaViewUrl({
      bucket: row.s3_bucket,
      key: row.s3_key,
      fileName: row.file_name || "file",
    });
    // Let browsers reuse the redirect well within the signed link's lifetime
    return { kind: "redirect", url: signed.url, maxAgeSeconds: 30 * 60 };
  }
  if (row.url && /^https?:\/\//.test(row.url) && !row.url.includes("/public/media/")) {
    return { kind: "redirect", url: row.url, maxAgeSeconds: 3600 };
  }
  return null;
}

/**
 * Learners may download private course files: lesson resources and assignment
 * starter files of cohorts they are enrolled in, and feedback on their own submissions.
 */
/** A mentor may open the files that learners handed in within the mentor's own cohorts. */
async function isHandedInToMentor(
  user: AuthenticatedRequestUser,
  documentId: string
): Promise<boolean> {
  if (user.role !== "mentor") return false;
  const res = await getQuery()<{ ok: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1
        FROM uploaded_documents d
        JOIN submissions s ON s.id = d.submission_id
        JOIN assignments a ON a.id = s.assignment_id
        JOIN cohort_mentors cm ON cm.cohort_id = a.cohort_id
        WHERE d.id = $1 AND cm.mentor_id = $2
      ) AS ok
    `,
    [documentId, user.id]
  );
  return res.rows[0]?.ok === true;
}

async function isCourseFileForLearner(
  user: AuthenticatedRequestUser,
  documentId: string
): Promise<boolean> {
  const query = getQuery();
  const res = await query<{ ok: boolean }>(
    `
      SELECT (
        EXISTS (
          SELECT 1 FROM assignments a
          JOIN enrollments e ON e.cohort_id = a.cohort_id
          WHERE e.participant_id = $2 AND e.status <> 'withdrawn'
            AND COALESCE(a.starter_files_json, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('documentId', $1::uuid::text))
        )
        OR EXISTS (
          SELECT 1 FROM submissions s
          WHERE s.feedback_document_id = $1 AND s.participant_id = $2
        )
      ) AS ok
    `,
    [documentId, user.id]
  );
  if (res.rows[0]?.ok) return true;

  // Lesson files also follow the download setting, access period and lesson order.
  const lessonFiles = await query<{
    lesson_id: string;
    cohort_id: string;
    enrolled_at: string | Date;
    course_meta_json: Record<string, unknown> | null;
  }>(
    `
      SELECT lm.id AS lesson_id, lm.cohort_id, e.created_at AS enrolled_at,
             ${cohortCourseMetaSql("c")} AS course_meta_json
      FROM lesson_resources lr
      JOIN learning_materials lm ON lm.id = lr.lesson_id
      JOIN cohorts c ON c.id = lm.cohort_id
      JOIN enrollments e ON e.cohort_id = lm.cohort_id
      WHERE lr.document_id = $1 AND e.participant_id = $2 AND e.status <> 'withdrawn'
        AND COALESCE(lr.allow_download, TRUE)
    `,
    [documentId, user.id]
  );
  for (const file of lessonFiles.rows) {
    if (file.course_meta_json?.allowDownloads === false) continue;
    if (isAccessExpired(file.enrolled_at, file.course_meta_json)) continue;
    const locked = await getLockedLessonIds(query, user.id, file.cohort_id);
    if (!locked.has(file.lesson_id)) return true;
  }
  return false;
}
