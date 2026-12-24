import http from "node:http";
import type { AddressInfo } from "node:net";
import { Writable } from "node:stream";
import pino from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp, type CreateAppOptions } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { SECURITY_CONSTANTS } from "../src/config/security.js";
import { validateRequest } from "../src/middlewares/validate.middleware.js";
import { REDACTED_LOG_FIELDS } from "../src/utils/logger.js";
import { paginationQuerySchema } from "../src/validators/common.validator.js";

async function startTestServer(options: CreateAppOptions = {}) {
  const app = createApp({
    nodeEnv: "test",
    corsAllowedOrigins: "http://localhost:3000",
    cookieSecret: "test-cookie-secret-minimum-32-characters-long",
    enableHttpLogging: false,
    healthChecker: async () => ({ ok: true, latencyMs: 2 }),
    ...options,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe("Phase 2: Security-First Middleware Pipeline & Env Hardening", () => {
  const activeServers: Array<{ close: () => Promise<void> }> = [];
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(async () => {
    process.env.NODE_ENV = originalNodeEnv;
    while (activeServers.length > 0) {
      const srv = activeServers.pop();
      if (srv) await srv.close();
    }
  });

  it("fails fast on boot when required env vars or strong JWT secrets are missing", () => {
    const backup = { ...process.env };
    try {
      delete process.env.JWT_ACCESS_SECRET;
      delete process.env.DATABASE_URL;
      expect(() => loadEnv()).toThrow(/Invalid backend environment configuration/);
    } finally {
      process.env = backup;
    }
  });

  it("parses COOKIE_SECURE=false as false", () => {
    const backup = { ...process.env };
    try {
      const secret = "x".repeat(32);
      Object.assign(process.env, {
        CORS_ALLOWED_ORIGINS: "http://localhost:3000",
        FRONTEND_URL: "http://localhost:3000",
        DATABASE_URL: "test",
        DIRECT_URL: "test",
        S3_ENDPOINT: "http://localhost",
        S3_REGION: "test",
        S3_ACCESS_KEY_ID: "test",
        S3_SECRET_ACCESS_KEY: "test",
        S3_PUBLIC_BUCKET: "test",
        S3_PRIVATE_BUCKET: "test",
        S3_PUBLIC_BASE_URL: "http://localhost",
        JWT_ACCESS_SECRET: secret,
        JWT_REFRESH_SECRET: secret,
        COOKIE_SECRET: secret,
        COOKIE_SECURE: "false",
      });
      expect(loadEnv().COOKIE_SECURE).toBe(false);
      process.env.COOKIE_SECURE = "true";
      expect(loadEnv().COOKIE_SECURE).toBe(true);
    } finally {
      process.env = backup;
    }
  });

  it("sets strict Helmet security headers, hides X-Powered-By, and attaches x-request-id", async () => {
    const srv = await startTestServer();
    activeServers.push(srv);

    const res = await fetch(`${srv.baseUrl}/health`, {
      headers: { "x-request-id": "req-phase2-trace-001" },
    });
    const body = (await res.json()) as { status: string; service: string };

    expect(res.status).toBe(200);
    expect(body).toEqual({ status: "ok", service: "songa-scholars-api" });
    expect(res.headers.get("x-powered-by")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(res.headers.get("content-security-policy")).toContain(
      "default-src 'self'"
    );
    expect(res.headers.get("x-request-id")).toBe("req-phase2-trace-001");
  });

  it("reports database readiness on /health/ready without leaking credentials", async () => {
    const okSrv = await startTestServer({
      healthChecker: async () => ({ ok: true, latencyMs: 5 }),
    });
    activeServers.push(okSrv);

    const okRes = await fetch(`${okSrv.baseUrl}/health/ready`);
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      status: "ready",
      service: "songa-scholars-api",
      database: "ok",
      latencyMs: 5,
    });

    const failSrv = await startTestServer({
      healthChecker: async () => {
        throw new Error("postgresql://secret_user:secret_pass@neon.tech/db");
      },
    });
    activeServers.push(failSrv);

    const failRes = await fetch(`${failSrv.baseUrl}/health/ready`);
    const failText = await failRes.text();
    expect(failRes.status).toBe(503);
    expect(failText).not.toContain("secret_pass");
    expect(failText).toContain("unavailable");
  });

  it("allows configured CORS origins with credentials and blocks unauthorized origins", async () => {
    const srv = await startTestServer({
      corsAllowedOrigins: "http://localhost:3000,https://songascholars.org",
    });
    activeServers.push(srv);

    const allowed = await fetch(`${srv.baseUrl}/health`, {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:3000"
    );
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");

    const blocked = await fetch(`${srv.baseUrl}/health`, {
      headers: { Origin: "https://evil.example.com" },
    });
    expect(blocked.status).toBe(403);
    const blockedJson = (await blocked.json()) as { code: string };
    expect(blockedJson.code).toBe("FORBIDDEN");
  });

  it("enforces Origin and CSRF header checks on cookie-authenticated mutations", async () => {
    const srv = await startTestServer({
      configureRoutes: (app) => {
        app.post("/test-mutate", (_req, res) => {
          res.json({ ok: true });
        });
      },
    });
    activeServers.push(srv);

    // 1. Missing CSRF header when auth cookie is present -> 403
    const missingCsrf = await fetch(`${srv.baseUrl}/test-mutate`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=fake-jwt; ${SECURITY_CONSTANTS.csrfCookieName}=csrf123`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ hello: "world" }),
    });
    expect(missingCsrf.status).toBe(403);

    // 2. Mismatched CSRF token -> 403
    const wrongCsrf = await fetch(`${srv.baseUrl}/test-mutate`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=fake-jwt; ${SECURITY_CONSTANTS.csrfCookieName}=csrf123`,
        [SECURITY_CONSTANTS.csrfHeaderName]: "wrong-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ hello: "world" }),
    });
    expect(wrongCsrf.status).toBe(403);

    // 3. Valid Origin + matching CSRF header -> 200
    const validCsrf = await fetch(`${srv.baseUrl}/test-mutate`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=fake-jwt; ${SECURITY_CONSTANTS.csrfCookieName}=csrf123`,
        [SECURITY_CONSTANTS.csrfHeaderName]: "csrf123",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ hello: "world" }),
    });
    expect(validCsrf.status).toBe(200);
    expect(await validCsrf.json()).toEqual({ ok: true });
  });

  it("rejects unknown fields via strict Zod validation (anti-mass-assignment) and handles malformed JSON", async () => {
    const bodySchema = z.object({
      firstName: z.string().min(2),
    });

    const srv = await startTestServer({
      configureRoutes: (app) => {
        app.post(
          "/test-validate",
          validateRequest({ body: bodySchema, query: paginationQuerySchema }),
          (req, res) => {
            res.json({ body: req.body });
          }
        );
      },
    });
    activeServers.push(srv);

    // Mass-assignment attempt injecting role: "super_admin" -> 422
    const massAssign = await fetch(`${srv.baseUrl}/test-validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Aline", role: "super_admin" }),
    });
    expect(massAssign.status).toBe(422);
    const massAssignJson = (await massAssign.json()) as { code: string };
    expect(massAssignJson.code).toBe("VALIDATION_ERROR");

    // Valid body -> 200
    const valid = await fetch(`${srv.baseUrl}/test-validate?page=2&pageSize=15`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Aline" }),
    });
    expect(valid.status).toBe(200);

    // Malformed JSON -> 400
    const malformed = await fetch(`${srv.baseUrl}/test-validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"firstName": "Aline"',
    });
    expect(malformed.status).toBe(400);
    const malformedJson = (await malformed.json()) as { code: string };
    expect(malformedJson.code).toBe("MALFORMED_JSON");
  });

  it("maps PostgreSQL errors safely and redacts internal error details in production", async () => {
    process.env.NODE_ENV = "production";

    const srv = await startTestServer({
      nodeEnv: "production",
      configureRoutes: (app) => {
        app.get("/test-pg-conflict", (_req, _res, next) => {
          const err = new Error('duplicate key value violates unique constraint "users_email_key"') as Error & {
            code: string;
          };
          err.code = "23505";
          next(err);
        });
        app.get("/test-pg-check", (_req, _res, next) => {
          const err = new Error('new row for relation "testimonials" violates check constraint "chk_testimonials_safeguarding"') as Error & {
            code: string;
          };
          err.code = "23514";
          next(err);
        });
        app.get("/test-unhandled", (_req, _res, next) => {
          next(new Error("SELECT * FROM users WHERE password_hash = 'secret'"));
        });
      },
    });
    activeServers.push(srv);

    const conflict = await fetch(`${srv.baseUrl}/test-pg-conflict`);
    expect(conflict.status).toBe(409);
    const conflictBody = (await conflict.json()) as { code: string; error: string };
    expect(conflictBody.code).toBe("CONFLICT");
    expect(conflictBody.error).not.toContain("users_email_key");

    const checkErr = await fetch(`${srv.baseUrl}/test-pg-check`);
    expect(checkErr.status).toBe(422);
    const checkBody = (await checkErr.json()) as { code: string; error: string };
    expect(checkBody.code).toBe("CONSTRAINT_VIOLATION");
    expect(checkBody.error).not.toContain("chk_testimonials_safeguarding");

    const unhandled = await fetch(`${srv.baseUrl}/test-unhandled`);
    expect(unhandled.status).toBe(500);
    const unhandledText = await unhandled.text();
    expect(unhandledText).toContain("Internal server error");
    expect(unhandledText).not.toContain("password_hash");
    expect(unhandledText).not.toContain("SELECT * FROM users");
  });

  it("enforces tiered rate limiting on /api/v1 endpoints", async () => {
    const srv = await startTestServer({
      rateLimitWindowMs: 60_000,
      rateLimitMaxRequests: 2,
    });
    activeServers.push(srv);

    const r1 = await fetch(`${srv.baseUrl}/api/v1/does-not-exist`);
    const r2 = await fetch(`${srv.baseUrl}/api/v1/does-not-exist`);
    const r3 = await fetch(`${srv.baseUrl}/api/v1/does-not-exist`);

    expect(r1.status).toBe(404);
    expect(r2.status).toBe(404);
    expect(r3.status).toBe(429);
    const r3Body = (await r3.json()) as { code: string };
    expect(r3Body.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("redacts sensitive fields (password, tokens, cookies, s3_secret) in Pino JSON logs", () => {
    const lines: string[] = [];
    const captureStream = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });

    const testLogger = pino(
      {
        level: "info",
        redact: {
          paths: [...REDACTED_LOG_FIELDS],
          censor: "[REDACTED]",
        },
      },
      captureStream
    );

    testLogger.info(
      {
        password: "SuperSecretPassword123!",
        refreshToken: "raw-refresh-token-value",
        authorization: "Bearer raw-jwt-token",
        cookie: "songa_access_token=secret",
        s3_secret: "neon-s3-secret-key",
        safeField: "visible-value",
      },
      "security redaction test"
    );

    const output = lines.join("");
    expect(output).toContain("visible-value");
    expect(output).toContain("[REDACTED]");
    expect(output).not.toContain("SuperSecretPassword123!");
    expect(output).not.toContain("raw-refresh-token-value");
    expect(output).not.toContain("raw-jwt-token");
    expect(output).not.toContain("songa_access_token=secret");
    expect(output).not.toContain("neon-s3-secret-key");
  });
});
