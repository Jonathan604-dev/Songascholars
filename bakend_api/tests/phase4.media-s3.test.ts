import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { SECURITY_CONSTANTS } from "../src/config/security.js";
import { setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { setRbacDeps } from "../src/middlewares/rbac.middleware.js";
import { setMediaServiceDeps } from "../src/services/media.service.js";
import {
  setS3Adapter,
  verifyMagicBytes,
  type S3Adapter,
} from "../src/services/s3.service.js";
import type { RoleKey } from "../src/types/index.js";
import { signAccessToken } from "../src/utils/jwt.js";

interface MemMedia {
  id: string;
  file_name: string;
  s3_bucket: string;
  s3_key: string;
  url: string;
  alt: string;
  category: string;
  size_bytes: number;
  mime_type: string;
  source: string;
  attribution: string | null;
  uploaded_by: string;
  uploaded_at: string;
}

interface MemDoc {
  program_id?: string;
  id: string;
  owner_id: string;
  s3_bucket: string;
  s3_key: string;
  file_name: string;
  size_bytes: number;
  mime_type: string;
  category: string;
  upload_status: string;
  created_at: string;
}

const VALID_PDF_MAGIC = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const VALID_PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SPOOFED_HTML_BYTES = new TextEncoder().encode("<html><script>alert(1)</script>");

describe("Phase 4: Neon S3 Bucket Isolation, Presigned Uploads & Private Document Security", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  let server: http.Server | null = null;
  let baseUrl = "";

  const users = new Map<string, { id: string; email: string; role: RoleKey; sessionId: string }>();
  const mediaItems = new Map<string, MemMedia>();
  const documents = new Map<string, MemDoc>();
  const s3Objects = new Map<string, { bytes: Uint8Array; contentType: string; size: number }>();
  const deletedKeys: string[] = [];

  function registerTestUser(email: string, role: RoleKey) {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    users.set(id, { id, email, role, sessionId });
    const token = signAccessToken({ sub: id, role, sid: sessionId });
    return { id, email, role, sessionId, token };
  }

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase4-test-jwt-access-secret-minimum-32-chars";
    users.clear();
    mediaItems.clear();
    documents.clear();
    s3Objects.clear();
    deletedKeys.length = 0;

    const query = async <T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: readonly unknown[] = []
    ): Promise<QueryResult<T>> => {
      const sql = text.replace(/\s+/g, " ").trim();
      const ok = <R extends QueryResultRow>(rows: R[] = []): QueryResult<R> => ({
        rows,
        command: "SELECT",
        rowCount: rows.length,
        oid: 0,
        fields: [],
      });

      if (sql.includes("FROM user_sessions s INNER JOIN users u")) {
        const u = users.get(String(params[1]));
        if (!u || u.sessionId !== params[0]) return ok() as unknown as QueryResult<T>;
        return ok([
          {
            session_id: u.sessionId,
            user_id: u.id,
            email: u.email,
            role: u.role,
            status: "active",
            revoked_at: null,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT program_id FROM program_staff_assignments")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO media_items")) {
        const item: MemMedia = {
          id: crypto.randomUUID(),
          file_name: String(params[0]),
          s3_bucket: String(params[1]),
          s3_key: String(params[2]),
          url: String(params[3]),
          alt: String(params[4]),
          category: String(params[5]),
          size_bytes: Number(params[6]),
          mime_type: String(params[7]),
          source: String(params[8]),
          attribution: (params[9] as string | null) ?? null,
          uploaded_by: String(params[10]),
          uploaded_at: new Date().toISOString(),
        };
        mediaItems.set(item.id, item);
        return ok([{ id: item.id }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT") && sql.includes("FROM media_items WHERE id = $1")) {
        const item = mediaItems.get(String(params[0]));
        return ok(item ? [item] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE media_items SET size_bytes = $1")) {
        const item = mediaItems.get(String(params[1]));
        if (item) item.size_bytes = Number(params[0]);
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("DELETE FROM media_items WHERE id = $1")) {
        mediaItems.delete(String(params[0]));
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO uploaded_documents")) {
        const doc: MemDoc = {
          id: crypto.randomUUID(),
          owner_id: String(params[0]),
          s3_bucket: String(params[1]),
          s3_key: String(params[2]),
          file_name: String(params[3]),
          size_bytes: Number(params[4]),
          mime_type: String(params[5]),
          category: String(params[6]),
          upload_status: "pending",
          created_at: new Date().toISOString(),
        };
        documents.set(doc.id, doc);
        return ok([{ id: doc.id }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT") && (sql.includes("FROM uploaded_documents WHERE id = $1") || sql.includes("FROM uploaded_documents d WHERE d.id = $1"))) {
        const doc = documents.get(String(params[0]));
        return ok(doc ? [doc] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE uploaded_documents SET upload_status = 'uploaded'")) {
        const doc = documents.get(String(params[1]));
        if (doc) {
          doc.upload_status = "uploaded";
          doc.size_bytes = Number(params[0]);
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("DELETE FROM uploaded_documents WHERE id = $1")) {
        documents.delete(String(params[0]));
        return ok() as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const mockS3: S3Adapter = {
      presignPut: vi.fn(async ({ bucket, key }) => `https://s3.neon.test/${bucket}/${key}?sig=put`),
      headObject: vi.fn(async ({ bucket, key }) => {
        const obj = s3Objects.get(`${bucket}/${key}`);
        if (!obj) throw new Error("NotFound");
        return { contentLength: obj.size, contentType: obj.contentType };
      }),
      readMagicBytes: vi.fn(async ({ bucket, key }) => {
        const obj = s3Objects.get(`${bucket}/${key}`);
        return obj?.bytes ?? new Uint8Array(0);
      }),
      presignGet: vi.fn(
        async ({ bucket, key, expiresInSeconds }) =>
          `https://s3.neon.test/${bucket}/${key}?sig=get&ttl=${expiresInSeconds}`
      ),
      deleteObject: vi.fn(async ({ bucket, key }) => {
        deletedKeys.push(`${bucket}/${key}`);
        s3Objects.delete(`${bucket}/${key}`);
      }),
    };

    setAuthMiddlewareDeps({ query });
    setRbacDeps({ query });
    setMediaServiceDeps({ query });
    setS3Adapter(mockS3);

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase4-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setAuthMiddlewareDeps(null);
    setRbacDeps(null);
    setMediaServiceDeps(null);
    setS3Adapter(null);
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_ACCESS_SECRET;
    } else {
      process.env.JWT_ACCESS_SECRET = originalJwtSecret;
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      server = null;
    }
  });

  it("validates magic bytes accurately and blocks spoofed HTML/SVG files", () => {
    expect(verifyMagicBytes(VALID_PDF_MAGIC, "application/pdf")).toBe(true);
    expect(verifyMagicBytes(VALID_PNG_MAGIC, "image/png")).toBe(true);
    expect(verifyMagicBytes(SPOOFED_HTML_BYTES, "image/png")).toBe(false);
    expect(verifyMagicBytes(SPOOFED_HTML_BYTES, "application/pdf")).toBe(false);
  });

  it("blocks SVG/HTML MIME types, enforces mandatory alt text, and isolates public vs private uploads", async () => {
    const editor = registerTestUser("editor@songascholars.org", "content_editor");
    const applicant = registerTestUser("applicant@example.com", "applicant");

    // 1. SVG strictly blocked -> 422
    const svgRes = await fetch(`${baseUrl}/api/v1/media/presign-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        fileName: "xss.svg",
        mimeType: "image/svg+xml",
        sizeBytes: 2048,
        category: "Flyer",
        alt: "Malicious SVG",
      }),
    });
    expect(svgRes.status).toBe(422);

    // 2. Missing alt text on public media -> 422
    const noAltRes = await fetch(`${baseUrl}/api/v1/media/presign-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        fileName: "flyer.png",
        mimeType: "image/png",
        sizeBytes: 10_000,
        category: "Flyer",
      }),
    });
    expect(noAltRes.status).toBe(422);

    // 3. Applicant cannot upload to public media bucket -> 403
    const applicantMedia = await fetch(`${baseUrl}/api/v1/media/presign-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicant.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        fileName: "flyer.png",
        mimeType: "image/png",
        sizeBytes: 10_000,
        category: "Flyer",
        alt: "Leadership flyer",
      }),
    });
    expect(applicantMedia.status).toBe(403);

    // 4. Editor uploads valid PNG with path-traversal filename -> safe random UUID key
    const validMedia = await fetch(`${baseUrl}/api/v1/media/presign-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        fileName: "../../etc/passwd.png",
        mimeType: "image/png",
        sizeBytes: 12_345,
        category: "Flyer",
        alt: "Songa Leadership Bootcamp Kigali flyer",
      }),
    });
    expect(validMedia.status).toBe(201);
    const mediaJson = (await validMedia.json()) as {
      recordId: string;
      bucket: string;
      s3Key: string;
      publicUrl: string;
      uploadUrl: string;
    };
    expect(mediaJson.s3Key).toMatch(/^public_media\/\d{4}\/\d{2}\/[0-9a-f-]+\.png$/);
    expect(mediaJson.s3Key).not.toContain("..");

    // 5. Spoofed bytes fail confirm-upload -> 422
    s3Objects.set(`${mediaJson.bucket}/${mediaJson.s3Key}`, {
      bytes: SPOOFED_HTML_BYTES,
      contentType: "image/png",
      size: 12_345,
    });
    const spoofedConfirm = await fetch(`${baseUrl}/api/v1/media/confirm-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        recordId: mediaJson.recordId,
      }),
    });
    expect(spoofedConfirm.status).toBe(422);

    // 6. Valid PNG magic bytes pass confirm-upload -> 200
    s3Objects.set(`${mediaJson.bucket}/${mediaJson.s3Key}`, {
      bytes: VALID_PNG_MAGIC,
      contentType: "image/png",
      size: 12_345,
    });
    const okConfirm = await fetch(`${baseUrl}/api/v1/media/confirm-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${editor.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "public_media",
        recordId: mediaJson.recordId,
      }),
    });
    expect(okConfirm.status).toBe(200);
  });

  it("blocks cross-user private document downloads (403), issues 120s presigned GET to owner/reviewer, and deletes S3 objects", async () => {
    const applicantA = registerTestUser("applicantA@example.com", "applicant");
    const applicantB = registerTestUser("applicantB@example.com", "applicant");
    const coordinator = registerTestUser("coord@songascholars.org", "coordinator");

    // Applicant A presigns & confirms a private transcript PDF
    const presignRes = await fetch(`${baseUrl}/api/v1/media/presign-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "document",
        fileName: "transcript.pdf",
        mimeType: "application/pdf",
        sizeBytes: 50_000,
        category: "Academic Transcript",
      }),
    });
    expect(presignRes.status).toBe(201);
    const docJson = (await presignRes.json()) as {
      recordId: string;
      bucket: string;
      s3Key: string;
      publicUrl?: string;
    };
    // Private docs NEVER return a permanent publicUrl
    expect(docJson.publicUrl).toBeUndefined();

    s3Objects.set(`${docJson.bucket}/${docJson.s3Key}`, {
      bytes: VALID_PDF_MAGIC,
      contentType: "application/pdf",
      size: 50_000,
    });

    const confirmRes = await fetch(`${baseUrl}/api/v1/media/confirm-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "document",
        recordId: docJson.recordId,
      }),
    });
    expect(confirmRes.status).toBe(200);

    // Applicant B attempting to download Applicant A's private transcript -> 403 Forbidden!
    const crossUserDownload = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}/download-url`,
      {
        headers: { Authorization: `Bearer ${applicantB.token}` },
      }
    );
    expect(crossUserDownload.status).toBe(403);

    // Owner (Applicant A) gets 120s presigned GET URL -> 200
    const ownerDownload = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}/download-url`,
      {
        headers: { Authorization: `Bearer ${applicantA.token}` },
      }
    );
    expect(ownerDownload.status).toBe(200);
    const ownerDownloadJson = (await ownerDownload.json()) as {
      downloadUrl: string;
      expiresInSeconds: number;
    };
    expect(ownerDownloadJson.expiresInSeconds).toBe(120);
    expect(ownerDownloadJson.downloadUrl).toContain("ttl=120");

    // Coordinator reviewer can also download -> 200
    const coordDownload = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}/download-url`,
      {
        headers: { Authorization: `Bearer ${coordinator.token}` },
      }
    );
    expect(coordDownload.status).toBe(200);

    // A file sent to a program the coordinator is not assigned to -> 403
    documents.get(docJson.recordId)!.program_id = crypto.randomUUID();
    const otherProgramDownload = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}/download-url`,
      { headers: { Authorization: `Bearer ${coordinator.token}` } }
    );
    expect(otherProgramDownload.status).toBe(403);

    // Applicant B cannot delete Applicant A's document -> 403
    const crossDelete = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${applicantB.token}`,
          [SECURITY_CONSTANTS.csrfHeaderName]: "ok",
        },
      }
    );
    expect(crossDelete.status).toBe(403);

    // Owner deletes document -> removes S3 object + DB row
    const ownerDelete = await fetch(
      `${baseUrl}/api/v1/media/documents/${docJson.recordId}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${applicantA.token}` },
      }
    );
    expect(ownerDelete.status).toBe(200);
    expect(deletedKeys).toContain(`${docJson.bucket}/${docJson.s3Key}`);
    expect(documents.has(docJson.recordId)).toBe(false);
  });
});
