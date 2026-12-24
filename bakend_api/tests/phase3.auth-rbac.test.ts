import { invalidateUserSessionCache } from "../src/services/cache.service.js";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { SECURITY_CONSTANTS } from "../src/config/security.js";
import {
  authenticate,
  setAuthMiddlewareDeps,
} from "../src/middlewares/auth.middleware.js";
import {
  assertNotSuperAdminTarget,
  assertOwnershipOrScope,
  assertProgramScope,
  authorize,
  type AuthorizedRequest,
  setRbacDeps,
} from "../src/middlewares/rbac.middleware.js";
import { setAuthServiceDeps } from "../src/services/auth.service.js";
import type { RoleKey } from "../src/types/index.js";

interface MemUser {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  country: string;
  date_of_birth: string | null;
  role: RoleKey;
  status: "active" | "pending_verification" | "deactivated";
  password_hash: string;
  education_level: string | null;
  school_or_institution: string | null;
  bio: string | null;
  failed_login_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
}

interface MemSession {
  id: string;
  user_id: string;
  token_hash: string;
  family_id: string;
  remember_me: boolean;
  expires_at: string;
  revoked_at: string | null;
}

interface MemToken {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
}

function createInMemoryAuthDb() {
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, MemSession>();
  const verifyTokens = new Map<string, MemToken>();
  const resetTokens = new Map<string, MemToken>();
  const guardianConsents: Array<{ user_id: string; guardian_name: string }> = [];
  const staffAssignments: Array<{ user_id: string; program_id: string }> = [];
  const auditLogs: Array<{ user_id: string | null; action: string; status: string }> = [];

  const query = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = []
  ): Promise<QueryResult<T>> => {
    const normalized = text.replace(/\s+/g, " ").trim();
    const ok = <R extends QueryResultRow>(rows: R[] = []): QueryResult<R> => ({
      rows,
      command: "SELECT",
      rowCount: rows.length,
      oid: 0,
      fields: [],
    });

    if (normalized.startsWith("SELECT id FROM users WHERE email = $1")) {
      const found = Array.from(users.values()).find((u) => u.email === params[0]);
      return ok(found ? [{ id: found.id }] : []) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("SELECT * FROM users WHERE email = $1")) {
      const found = Array.from(users.values()).find((u) => u.email === params[0]);
      return ok(found ? [found] : []) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("SELECT id, status FROM users WHERE email = $1")) {
      const found = Array.from(users.values()).find((u) => u.email === params[0]);
      return ok(
        found ? [{ id: found.id, status: found.status }] : []
      ) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("SELECT * FROM users WHERE id = $1")) {
      const found = users.get(String(params[0]));
      return ok(found ? [found] : []) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO users")) {
      const user: MemUser = {
        id: crypto.randomUUID(),
        first_name: String(params[0]),
        last_name: String(params[1]),
        email: String(params[2]),
        phone: (params[3] as string | null) ?? null,
        country: String(params[4]),
        date_of_birth: String(params[5]),
        role: "applicant",
        status: "pending_verification",
        password_hash: String(params[6]),
        education_level: null,
        school_or_institution: null,
        bio: null,
        failed_login_attempts: 0,
        locked_until: null,
        last_login_at: null,
        created_at: new Date().toISOString(),
      };
      users.set(user.id, user);
      return ok([user]) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO guardian_consents")) {
      guardianConsents.push({
        user_id: String(params[0]),
        guardian_name: String(params[1]),
      });
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO email_verification_tokens")) {
      const token: MemToken = {
        id: crypto.randomUUID(),
        user_id: String(params[0]),
        token_hash: String(params[1]),
        expires_at: String(params[2]),
        used_at: null,
      };
      verifyTokens.set(token.token_hash, token);
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("FROM email_verification_tokens WHERE token_hash = $1")) {
      const token = verifyTokens.get(String(params[0]));
      return ok(token ? [token] : []) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("UPDATE email_verification_tokens SET used_at = NOW()")) {
      for (const token of verifyTokens.values()) {
        if (token.id === params[0]) token.used_at = new Date().toISOString();
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("SET status = 'active'") && normalized.startsWith("UPDATE users")) {
      const user = users.get(String(params[0]));
      if (user && user.status === "pending_verification") {
        user.status = "active";
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("SET failed_login_attempts = $1") && normalized.startsWith("UPDATE users")) {
      const user = users.get(String(params[2]));
      if (user) {
        user.failed_login_attempts = Number(params[0]);
        user.locked_until = (params[1] as string | null) ?? null;
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW()")) {
      const user = users.get(String(params[0]));
      if (user) {
        user.failed_login_attempts = 0;
        user.locked_until = null;
        user.last_login_at = new Date().toISOString();
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("SET password_hash = $1, failed_login_attempts = 0")) {
      const user = users.get(String(params[1]));
      if (user) {
        user.password_hash = String(params[0]);
        user.failed_login_attempts = 0;
        user.locked_until = null;
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("SET password_hash = $1, updated_at = NOW()")) {
      const user = users.get(String(params[1]));
      if (user) {
        user.password_hash = String(params[0]);
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO user_sessions")) {
      const session: MemSession = {
        id: crypto.randomUUID(),
        user_id: String(params[0]),
        token_hash: String(params[1]),
        family_id: String(params[2]),
        remember_me: Boolean(params[5]),
        expires_at: String(params[6]),
        revoked_at: null,
      };
      sessions.set(session.id, session);
      return ok([{ id: session.id }]) as unknown as QueryResult<T>;
    }

    if (normalized.includes("FROM user_sessions s INNER JOIN users u")) {
      const session = sessions.get(String(params[0]));
      const user = session ? users.get(session.user_id) : undefined;
      if (!session || !user || user.id !== params[1]) {
        return ok() as unknown as QueryResult<T>;
      }
      return ok([
        {
          session_id: session.id,
          user_id: user.id,
          email: user.email,
          role: user.role,
          status: user.status,
          revoked_at: session.revoked_at,
          expires_at: session.expires_at,
        },
      ]) as unknown as QueryResult<T>;
    }

    if (normalized.includes("FROM user_sessions WHERE token_hash = $1")) {
      const session = Array.from(sessions.values()).find(
        (s) => s.token_hash === params[0]
      );
      return ok(session ? [session] : []) as unknown as QueryResult<T>;
    }

    if (normalized.includes("UPDATE user_sessions SET revoked_at = NOW() WHERE family_id = $1")) {
      for (const s of sessions.values()) {
        if (s.family_id === params[0] && s.revoked_at === null) {
          s.revoked_at = new Date().toISOString();
        }
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1")) {
      for (const s of sessions.values()) {
        if (s.user_id === params[0] && s.revoked_at === null) {
          s.revoked_at = new Date().toISOString();
        }
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1")) {
      const s = sessions.get(String(params[0]));
      if (s && s.revoked_at === null) s.revoked_at = new Date().toISOString();
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO password_reset_tokens")) {
      const token: MemToken = {
        id: crypto.randomUUID(),
        user_id: String(params[0]),
        token_hash: String(params[1]),
        expires_at: String(params[2]),
        used_at: null,
      };
      resetTokens.set(token.token_hash, token);
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.includes("FROM password_reset_tokens WHERE token_hash = $1")) {
      const token = resetTokens.get(String(params[0]));
      return ok(token ? [token] : []) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("UPDATE password_reset_tokens SET used_at = NOW()")) {
      for (const token of resetTokens.values()) {
        if (token.id === params[0]) token.used_at = new Date().toISOString();
      }
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("SELECT program_id FROM program_staff_assignments")) {
      const rows = staffAssignments
        .filter((a) => a.user_id === params[0])
        .map((a) => ({ program_id: a.program_id }));
      return ok(rows) as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
      return ok() as unknown as QueryResult<T>;
    }

    if (normalized.startsWith("INSERT INTO audit_logs")) {
      const actionMatch = normalized.match(/'([a-z_]+)'/);
      auditLogs.push({
        user_id: (params[0] as string | null) ?? null,
        action: actionMatch?.[1] ?? "audit",
        status: normalized.includes("'failed'") ? "failed" : "success",
      });
      return ok() as unknown as QueryResult<T>;
    }

    return ok() as unknown as QueryResult<T>;
  };

  const executor: QueryExecutor = { query };

  return {
    users,
    sessions,
    guardianConsents,
    staffAssignments,
    auditLogs,
    deps: {
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    },
  };
}

function extractCookies(res: Response): Record<string, string> {
  const setCookieHeader = res.headers.getSetCookie?.() ?? [];
  const result: Record<string, string> = {};
  for (const raw of setCookieHeader) {
    const pair = raw.split(";")[0];
    if (!pair) continue;
    const eqIndex = pair.indexOf("=");
    if (eqIndex > 0) {
      const name = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      result[name] = decodeURIComponent(value);
    }
  }
  return result;
}

// Argon2 hashing is deliberately slow; allow extra time when suites run in parallel.
vi.setConfig({ testTimeout: 20_000 });

describe("Phase 3: Auth, Session Rotation, Lockout, Safeguarding & Default-Deny RBAC", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  let server: http.Server | null = null;
  let baseUrl = "";
  let db: ReturnType<typeof createInMemoryAuthDb>;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase3-test-jwt-access-secret-minimum-32-chars";
    db = createInMemoryAuthDb();
    setAuthServiceDeps(db.deps);
    setAuthMiddlewareDeps({ query: db.deps.query });
    setRbacDeps({ query: db.deps.query });

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase3-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
      authRateLimitMaxRequests: 1000,
      configureRoutes: (expressApp) => {
        expressApp.get(
          "/test-rbac/finance",
          authenticate,
          authorize("finance", "view"),
          (req, res) => {
            res.json({ scope: (req as AuthorizedRequest).permissionScope });
          }
        );
        expressApp.get(
          "/test-rbac/applications-edit",
          authenticate,
          authorize("applications", "edit"),
          (req, res) => {
            res.json({ scope: (req as AuthorizedRequest).permissionScope });
          }
        );
      },
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setAuthServiceDeps(null);
    setAuthMiddlewareDeps(null);
    setRbacDeps(null);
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

  it("enforces default-deny 401 on all protected API route groups when unauthenticated", async () => {
    const protectedPaths = [
      "/api/v1/auth/me",
      "/api/v1/applications",
      "/api/v1/programs",
      "/api/v1/learning",
      "/api/v1/cms",
      "/api/v1/finance",
      "/api/v1/admin",
      "/api/v1/media",
    ];

    for (const p of protectedPaths) {
      const res = await fetch(`${baseUrl}${p}`);
      expect(res.status, `Expected 401 for unauthenticated GET ${p}`).toBe(401);
    }
  });

  it("enforces minor (15-17) guardian consent, age 15-35 bounds, and blocks role escalation on /auth/register", async () => {
    // 1. Role injection attempt -> 422
    const escalation = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Aline",
        lastName: "Uwase",
        email: "aline@example.com",
        password: "StrongPassword123!",
        dateOfBirth: "2004-05-10",
        role: "super_admin",
      }),
    });
    expect(escalation.status).toBe(422);

    // 2. Underage (< 15) -> 422
    const underage = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Young",
        lastName: "Applicant",
        email: "young@example.com",
        password: "StrongPassword123!",
        dateOfBirth: "2016-01-01",
      }),
    });
    expect(underage.status).toBe(422);

    // 3. Minor (aged 16) without guardian consent -> 422
    const minorNoConsent = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Claudine",
        lastName: "Ishimwe",
        email: "claudine@example.com",
        password: "StrongPassword123!",
        dateOfBirth: "2010-03-15",
      }),
    });
    expect(minorNoConsent.status).toBe(422);

    // 4. Minor (aged 16) WITH guardian consent -> 201 + applicant role + guardian_consents saved
    const minorValid = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Claudine",
        lastName: "Ishimwe",
        email: "claudine@example.com",
        password: "StrongPassword123!",
        dateOfBirth: "2010-03-15",
        guardian: {
          guardianName: "Marie Mukamana",
          relationship: "Mother",
          guardianPhone: "+250788123456",
          consentGiven: true,
        },
      }),
    });
    expect(minorValid.status).toBe(201);
    const body = (await minorValid.json()) as {
      user: { role: string; status: string; password_hash?: string };
      verificationToken: string;
    };
    expect(body.user.role).toBe("applicant");
    expect(body.user.status).toBe("pending_verification");
    expect(body.user.password_hash).toBeUndefined();
    expect(body.verificationToken).toBeTruthy();
    expect(db.guardianConsents).toHaveLength(1);
  });

  it("supports email verification, login, /auth/me, lockout after 5 failures, and refresh token replay revocation", async () => {
    // Register & verify
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Eric",
        lastName: "Niyonzima",
        email: "eric@example.com",
        password: "CorrectPassword123!",
        dateOfBirth: "2002-06-20",
      }),
    });
    const regJson = (await reg.json()) as { verificationToken: string };

    // Cannot log in before verifying email
    const unverifiedLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "eric@example.com",
        password: "CorrectPassword123!",
      }),
    });
    expect(unverifiedLogin.status).toBe(401);

    // Verify email (single-use)
    const verify1 = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: regJson.verificationToken }),
    });
    expect(verify1.status).toBe(200);

    const verifyReplay = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: regJson.verificationToken }),
    });
    expect(verifyReplay.status).toBe(401);

    // Trigger lockout after 5 failed attempts
    for (let i = 0; i < 5; i++) {
      const bad = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "eric@example.com",
          password: "WrongPassword123!",
        }),
      });
      expect(bad.status).toBe(401);
    }

    expect(db.auditLogs.some((l) => l.action === "account_locked")).toBe(true);

    // Even correct password is rejected during active lockout with generic error
    const lockedAttempt = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "eric@example.com",
        password: "CorrectPassword123!",
      }),
    });
    expect(lockedAttempt.status).toBe(401);
    const lockedBody = (await lockedAttempt.json()) as { error: string };
    expect(lockedBody.error).toBe("Email or password is incorrect");

    // Once a lockout expires, a single mistake must not lock the account again
    for (const u of db.users.values()) {
      u.locked_until = new Date(Date.now() - 1000).toISOString();
    }
    const afterExpiry = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "eric@example.com", password: "WrongPassword123!" }),
    });
    expect(afterExpiry.status).toBe(401);
    for (const u of db.users.values()) {
      expect(u.failed_login_attempts).toBe(1);
      expect(u.locked_until).toBeNull();
    }

    // Clear lockout for rotation test
    for (const u of db.users.values()) {
      u.locked_until = null;
      u.failed_login_attempts = 0;
    }

    // Valid login sets HTTP-only cookies
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "eric@example.com",
        password: "CorrectPassword123!",
        rememberMe: true,
      }),
    });
    expect(loginRes.status).toBe(200);
    const cookies1 = extractCookies(loginRes);
    expect(cookies1[SECURITY_CONSTANTS.accessCookieName]).toBeTruthy();
    expect(cookies1[SECURITY_CONSTANTS.refreshCookieName]).toBeTruthy();
    expect(cookies1[SECURITY_CONSTANTS.csrfCookieName]).toBeTruthy();

    // /auth/me returns profile + permissions without password_hash
    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: {
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=${cookies1[SECURITY_CONSTANTS.accessCookieName]}`,
      },
    });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as {
      user: { email: string; password_hash?: string };
      permissions: Record<string, unknown>;
    };
    expect(meBody.user.email).toBe("eric@example.com");
    expect(meBody.user.password_hash).toBeUndefined();
    expect(meBody.permissions.applications).toBeDefined();

    // Rotate refresh token
    const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Cookie: `${SECURITY_CONSTANTS.refreshCookieName}=${cookies1[SECURITY_CONSTANTS.refreshCookieName]}; ${SECURITY_CONSTANTS.csrfCookieName}=${cookies1[SECURITY_CONSTANTS.csrfCookieName]}`,
        [SECURITY_CONSTANTS.csrfHeaderName]: cookies1[SECURITY_CONSTANTS.csrfCookieName]!,
      },
    });
    expect(refreshRes.status).toBe(200);
    const cookies2 = extractCookies(refreshRes);
    expect(cookies2[SECURITY_CONSTANTS.refreshCookieName]).not.toBe(
      cookies1[SECURITY_CONSTANTS.refreshCookieName]
    );

    // Replay ALREADY-REVOKED refresh token -> 401 + entire session family revoked!
    const replayRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        Cookie: `${SECURITY_CONSTANTS.refreshCookieName}=${cookies1[SECURITY_CONSTANTS.refreshCookieName]}; ${SECURITY_CONSTANTS.csrfCookieName}=${cookies1[SECURITY_CONSTANTS.csrfCookieName]}`,
        [SECURITY_CONSTANTS.csrfHeaderName]: cookies1[SECURITY_CONSTANTS.csrfCookieName]!,
      },
    });
    expect(replayRes.status).toBe(401);
    expect(
      db.auditLogs.some((l) => l.action === "refresh_token_reuse_detected")
    ).toBe(true);

    // Session 2 (in the same family) MUST now be revoked -> 401 on /auth/me!
    const meAfterReplay = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: {
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=${cookies2[SECURITY_CONSTANTS.accessCookieName]}`,
      },
    });
    expect(meAfterReplay.status).toBe(401);
  });

  it("enforces 9-role RBAC permissions and object/program/super-admin anti-IDOR guards", async () => {
    // Register, verify, and log in as applicant
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Grace",
        lastName: "Mukamana",
        email: "grace@example.com",
        password: "GracePassword123!",
        dateOfBirth: "2001-08-12",
      }),
    });
    const regJson = (await reg.json()) as {
      user: { id: string };
      verificationToken: string;
    };

    await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: regJson.verificationToken }),
    });

    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "grace@example.com",
        password: "GracePassword123!",
      }),
    });
    const cookies = extractCookies(loginRes);

    // Applicant cannot access finance -> 403 Forbidden
    const financeBlocked = await fetch(`${baseUrl}/test-rbac/finance`, {
      headers: {
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=${cookies[SECURITY_CONSTANTS.accessCookieName]}`,
      },
    });
    expect(financeBlocked.status).toBe(403);

    // Promote user to coordinator assigned to program A
    const user = db.users.get(regJson.user.id)!;
    user.role = "coordinator";
    db.staffAssignments.push({ user_id: user.id, program_id: "prog-A" });
    invalidateUserSessionCache(user.id); // services do this whenever they change a role

    const coordAllowed = await fetch(`${baseUrl}/test-rbac/applications-edit`, {
      headers: {
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=${cookies[SECURITY_CONSTANTS.accessCookieName]}`,
      },
    });
    expect(coordAllowed.status).toBe(200);
    expect(await coordAllowed.json()).toEqual({ scope: "assigned" });

    // Permission lookups fail closed when the database is unavailable
    setRbacDeps({
      query: async () => {
        throw new Error("database unavailable");
      },
    });
    const dbDown = await fetch(`${baseUrl}/test-rbac/applications-edit`, {
      headers: {
        Cookie: `${SECURITY_CONSTANTS.accessCookieName}=${cookies[SECURITY_CONSTANTS.accessCookieName]}`,
      },
    });
    expect(dbDown.status).toBe(500);
    setRbacDeps({ query: db.deps.query });

    // Logout takes effect immediately, even though the session was just cached
    const bearer = { Authorization: `Bearer ${cookies[SECURITY_CONSTANTS.accessCookieName]}` };
    const logout = await fetch(`${baseUrl}/api/v1/auth/logout`, { method: "POST", headers: bearer });
    expect(logout.status).toBe(200);
    const afterLogout = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: bearer });
    expect(afterLogout.status).toBe(401);

    // Object-level & program-level IDOR helpers
    const mockOwnReq = {
      user: { id: "u1", role: "applicant", email: "a@b.c", assignedProgramIds: [], sessionId: "s1" },
      permissionScope: "own",
    } as unknown as AuthorizedRequest;

    expect(() => assertOwnershipOrScope(mockOwnReq, "u1")).not.toThrow();
    expect(() => assertOwnershipOrScope(mockOwnReq, "u2")).toThrow(/own records/i);

    const mockCoordReq = {
      user: { id: "u1", role: "coordinator", email: "c@b.c", assignedProgramIds: ["prog-A"], sessionId: "s1" },
      permissionScope: "assigned",
    } as unknown as AuthorizedRequest;

    expect(() => assertProgramScope(mockCoordReq, "prog-A")).not.toThrow();
    expect(() => assertProgramScope(mockCoordReq, "prog-B")).toThrow(/not assigned/i);

    // Admin cannot touch Super Admin
    expect(() => assertNotSuperAdminTarget("admin", "super_admin")).toThrow(/Super Admin/i);
    expect(() => assertNotSuperAdminTarget("super_admin", "super_admin")).not.toThrow();
  });
});
