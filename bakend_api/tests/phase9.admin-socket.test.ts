import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { setRbacDeps } from "../src/middlewares/rbac.middleware.js";
import { setAdminServiceDeps } from "../src/services/admin.service.js";
import {
  setRealtimeObserver,
  setSocketServer,
  type RealtimeEmittedEvent,
} from "../src/services/realtime.service.js";
import { SOCKET_EVENTS } from "../src/sockets/events.js";
import { attachSocketServer, setSocketAuthDeps } from "../src/sockets/index.js";
import type { RoleKey } from "../src/types/index.js";
import {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  type EncryptedBackupEnvelope,
} from "../src/utils/backupCrypto.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { hashPassword } from "../src/utils/password.js";

// Argon2 hashing is deliberately slow; allow extra time when suites run in parallel.
vi.setConfig({ testTimeout: 20_000 });

describe("Phase 9: Admin & Super-Admin Governance, Encrypted Backups & Authenticated Socket.IO", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  const originalBackupKey = process.env.BACKUP_ENCRYPTION_KEY;
  let server: http.Server | null = null;
  let baseUrl = "";

  const users = new Map<
    string,
    {
      id: string;
      email: string;
      role: RoleKey;
      status: string;
      sessionId: string;
      password_hash: string;
      first_name: string;
      last_name: string;
    }
  >();
  const emittedEvents: RealtimeEmittedEvent[] = [];
  let assignments: Array<{ user_id: string; program_id: string; role: string }> = [];

  async function createUser(email: string, role: RoleKey, plainPassword = "AdminPassword123!") {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const password_hash = await hashPassword(plainPassword);
    users.set(id, {
      id,
      email,
      role,
      status: "active",
      sessionId,
      password_hash,
      first_name: role,
      last_name: "User",
    });
    const token = signAccessToken({ sub: id, role, sid: sessionId });
    return { id, email, role, token, plainPassword };
  }

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase9-test-jwt-access-secret-minimum-32-chars";
    process.env.BACKUP_ENCRYPTION_KEY = "phase9-aes-256-gcm-super-secret-backup-key";
    users.clear();
    emittedEvents.length = 0;
    assignments = [];

    setRealtimeObserver((evt) => emittedEvents.push(evt));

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
            status: u.status,
            revoked_at: null,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT program_id FROM program_staff_assignments")) {
        return ok(
          assignments.filter((a) => a.user_id === params[0]).map((a) => ({ program_id: a.program_id }))
        ) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT id FROM programs WHERE id = $1")) {
        return ok([{ id: params[0] }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("AND NOT (program_id = ANY($2::uuid[]))")) {
        const kept = params[1] as string[];
        assignments = assignments.filter(
          (a) => a.user_id !== params[0] || kept.includes(a.program_id)
        );
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("DELETE FROM program_staff_assignments WHERE user_id = $1")) {
        const onlyProgram = sql.includes("AND program_id = $2") ? params[1] : null;
        assignments = assignments.filter(
          (a) => a.user_id !== params[0] || (onlyProgram !== null && a.program_id !== onlyProgram)
        );
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO program_staff_assignments") && sql.includes("UNNEST($3::uuid[])")) {
        const userId = String(params[0]);
        const role = String(params[1]);
        for (const programId of params[2] as string[]) {
          if (!assignments.some((a) => a.user_id === userId && a.program_id === programId && a.role === role)) {
            assignments.push({ user_id: userId, program_id: programId, role });
          }
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO program_staff_assignments")) {
        assignments.push({
          user_id: String(params[0]),
          program_id: String(params[1]),
          role: String(params[2]),
        });
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT id, first_name, last_name, email, phone, country, role, status")) {
        const excludeSuper = sql.includes("WHERE role <> 'super_admin'");
        const rows = Array.from(users.values())
          .filter((u) => !excludeSuper || u.role !== "super_admin")
          .map((u) => ({
            id: u.id,
            first_name: u.first_name,
            last_name: u.last_name,
            email: u.email,
            role: u.role,
            status: u.status,
          }));
        return ok(rows) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT id, role FROM users WHERE id = $1")) {
        const u = users.get(String(params[0]));
        return ok(u ? [{ id: u.id, role: u.role }] : []) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT password_hash FROM users WHERE id = $1 AND role = 'super_admin'")) {
        const u = users.get(String(params[0]));
        return ok(u && u.role === "super_admin" ? [{ password_hash: u.password_hash }] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT id, user_id, action, module")) {
        return ok([
          {
            id: crypto.randomUUID(),
            action: "user_created",
            module: "users",
            status: "success",
          },
        ]) as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const executor: QueryExecutor = { query };
    setAuthMiddlewareDeps({ query });
    setRbacDeps({ query });
    setSocketAuthDeps({ query });
    setAdminServiceDeps({
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    });

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase9-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
    });

    server = http.createServer(app);
    attachSocketServer(server, { corsAllowedOrigins: "http://localhost:3000" });

    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setAuthMiddlewareDeps(null);
    setRbacDeps(null);
    setAdminServiceDeps(null);
    setSocketAuthDeps(null);
    setRealtimeObserver(null);
    setSocketServer(null);
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_ACCESS_SECRET;
    } else {
      process.env.JWT_ACCESS_SECRET = originalJwtSecret;
    }
    if (originalBackupKey === undefined) {
      delete process.env.BACKUP_ENCRYPTION_KEY;
    } else {
      process.env.BACKUP_ENCRYPTION_KEY = originalBackupKey;
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      server = null;
    }
  });

  it("saves program assignments when an admin edits a staff member", async () => {
    const admin = await createUser("admin@songa.org", "admin");
    const coordinator = await createUser("coord@songa.org", "coordinator");
    const programA = crypto.randomUUID();
    const programB = crypto.randomUUID();
    const patchUser = async (body: Record<string, unknown>) => {
      const res = await fetch(`${baseUrl}/api/v1/admin/users/${coordinator.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${admin.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(200);
      return assignments.map((a) => `${a.program_id}:${a.role}`);
    };

    expect(await patchUser({ assignedProgramIds: [programA, programB] })).toEqual([
      `${programA}:coordinator`,
      `${programB}:coordinator`,
    ]);
    // Omitting the list leaves assignments alone; sending one replaces it
    expect(await patchUser({ firstName: "Updated" })).toHaveLength(2);
    expect(await patchUser({ assignedProgramIds: [programB] })).toEqual([`${programB}:coordinator`]);
    expect(await patchUser({ assignedProgramIds: [] })).toEqual([]);
  });

  it("lets managers assign coordinators to their own programs only", async () => {
    const manager = await createUser("manager@songa.org", "manager");
    const coordinator = await createUser("coord@songa.org", "coordinator");
    const mentor = await createUser("mentor@songa.org", "mentor");
    const admin = await createUser("admin@songa.org", "admin");
    const ownProgram = crypto.randomUUID();
    const otherProgram = crypto.randomUUID();
    assignments.push(
      { user_id: manager.id, program_id: ownProgram, role: "manager" },
      { user_id: coordinator.id, program_id: otherProgram, role: "coordinator" }
    );
    const call = async (
      actor: { token: string },
      method: "PUT" | "DELETE",
      staffId: string,
      programId: string
    ) =>
      (
        await fetch(`${baseUrl}/api/v1/admin/staff/${staffId}/programs/${programId}`, {
          method,
          headers: { Authorization: `Bearer ${actor.token}` },
        })
      ).status;
    const programsOf = (id: string) =>
      assignments.filter((a) => a.user_id === id).map((a) => a.program_id);

    expect(await call(manager, "PUT", coordinator.id, ownProgram)).toBe(200);
    expect(programsOf(coordinator.id)).toEqual([otherProgram, ownProgram]);
    // Removing one program keeps the coordinator's others
    expect(await call(manager, "DELETE", coordinator.id, ownProgram)).toBe(200);
    expect(programsOf(coordinator.id)).toEqual([otherProgram]);

    // Not their program, not a coordinator, not themselves
    expect(await call(manager, "DELETE", coordinator.id, otherProgram)).toBe(403);
    expect(await call(manager, "PUT", mentor.id, ownProgram)).toBe(403);
    expect(await call(manager, "PUT", manager.id, otherProgram)).toBe(403);
    // Coordinators cannot assign anyone
    expect(await call(coordinator, "PUT", coordinator.id, ownProgram)).toBe(403);
    // Managers still cannot edit users
    const editUser = await fetch(`${baseUrl}/api/v1/admin/users/${coordinator.id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${manager.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "manager" }),
    });
    expect(editUser.status).toBe(403);
    expect(programsOf(coordinator.id)).toEqual([otherProgram]);

    // Admins are not limited to their own programs
    expect(await call(admin, "PUT", mentor.id, otherProgram)).toBe(200);
    expect(programsOf(mentor.id)).toEqual([otherProgram]);
  });

  it("blocks Admin from viewing, creating, modifying, or deactivating Super Admin accounts (403)", async () => {
    const admin = await createUser("admin@songa.org", "admin");
    const superAdmin = await createUser("super@songa.org", "super_admin");

    // 1. Admin GET /users excludes super_admin rows
    const listRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { items: Array<{ role: string }> };
    expect(listJson.items.some((u) => u.role === "super_admin")).toBe(false);

    // 2. Admin CANNOT deactivate Super Admin -> 403
    const patchSuper = await fetch(`${baseUrl}/api/v1/admin/users/${superAdmin.id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${admin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "deactivated" }),
    });
    expect(patchSuper.status).toBe(403);

    // 3. Admin CANNOT create a Super Admin -> 403
    const createSuper = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${admin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        firstName: "Rogue",
        lastName: "Super",
        email: "rogue@songa.org",
        password: "StrongPassword123!",
        role: "super_admin",
      }),
    });
    expect(createSuper.status).toBe(403);
  });

  it("restricts role matrix writes to Super Admin, prevents self-lockout, and keeps audit logs strictly read-only", async () => {
    const admin = await createUser("admin@songa.org", "admin");
    const superAdmin = await createUser("super@songa.org", "super_admin");

    // Admin cannot edit permission matrix -> 403
    const adminMatrix = await fetch(`${baseUrl}/api/v1/admin/roles/matrix`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${admin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        entries: [{ role: "coordinator", module: "applications", actions: ["view"], scope: "assigned" }],
      }),
    });
    expect(adminMatrix.status).toBe(403);

    // Super Admin cannot remove own roles:manage (self-lockout guard -> 422)
    const selfLockout = await fetch(`${baseUrl}/api/v1/admin/roles/matrix`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${superAdmin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        entries: [{ role: "super_admin", module: "roles", actions: ["view"], scope: "all" }],
      }),
    });
    expect(selfLockout.status).toBe(422);

    // Valid matrix update by Super Admin -> 200 + broadcasts permissions:updated
    const okMatrix = await fetch(`${baseUrl}/api/v1/admin/roles/matrix`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${superAdmin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        entries: [
          {
            role: "coordinator",
            module: "applications",
            actions: ["view", "edit"],
            scope: "assigned",
          },
        ],
      }),
    });
    expect(okMatrix.status).toBe(200);
    expect(
      emittedEvents.some((e) => e.event === SOCKET_EVENTS.PERMISSIONS_UPDATED)
    ).toBe(true);

    // Audit logs are strictly read-only (no DELETE endpoint -> 404)
    const readAudit = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${superAdmin.token}` },
    });
    expect(readAudit.status).toBe(200);

    const deleteAudit = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${superAdmin.token}` },
    });
    expect(deleteAudit.status).toBe(404);
  });

  it("encrypts backups with AES-256-GCM (excluding secrets) and requires Super Admin step-up password on restore", async () => {
    const admin = await createUser("admin@songa.org", "admin");
    const superAdmin = await createUser("super@songa.org", "super_admin", "SuperSecret#2026!");

    // Admin cannot export backups -> 403
    const adminExport = await fetch(`${baseUrl}/api/v1/admin/backup/export`, {
      method: "POST",
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    expect(adminExport.status).toBe(403);

    // Super Admin exports encrypted backup -> 200
    const exportRes = await fetch(`${baseUrl}/api/v1/admin/backup/export`, {
      method: "POST",
      headers: { Authorization: `Bearer ${superAdmin.token}` },
    });
    expect(exportRes.status).toBe(200);
    const exportJson = (await exportRes.json()) as {
      encryptedEnvelope: EncryptedBackupEnvelope;
      excludedSensitiveColumns: string[];
    };
    expect(exportJson.encryptedEnvelope.algorithm).toBe("aes-256-gcm");
    expect(exportJson.excludedSensitiveColumns).toContain("users.password_hash");

    // Verify decryption round-trip & tamper detection
    const decrypted = decryptBackupSnapshot(exportJson.encryptedEnvelope);
    expect(decrypted.exportedBy).toBe(superAdmin.id);
    expect(JSON.stringify(decrypted)).not.toContain("$argon2id$");

    const tampered: EncryptedBackupEnvelope = {
      ...exportJson.encryptedEnvelope,
      ciphertext: Buffer.from("tampered-data").toString("base64"),
    };
    expect(() => decryptBackupSnapshot(tampered)).toThrow(/tampered|invalid/i);

    // Step-up restore with WRONG password -> 401
    const wrongPassRestore = await fetch(`${baseUrl}/api/v1/admin/backup/restore`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${superAdmin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        superAdminPassword: "WrongPassword123!",
        encryptedEnvelope: exportJson.encryptedEnvelope,
      }),
    });
    expect(wrongPassRestore.status).toBe(401);

    // Step-up restore with CORRECT password -> 200
    const okRestore = await fetch(`${baseUrl}/api/v1/admin/backup/restore`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${superAdmin.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        superAdminPassword: superAdmin.plainPassword,
        encryptedEnvelope: exportJson.encryptedEnvelope,
      }),
    });
    expect(okRestore.status).toBe(200);
    const restoreJson = (await okRestore.json()) as { restored: boolean };
    expect(restoreJson.restored).toBe(true);

    // Direct crypto helper check
    const env2 = encryptBackupSnapshot({ ok: true }, "custom-key-for-unit-test-1234");
    expect(decryptBackupSnapshot(env2, "custom-key-for-unit-test-1234")).toEqual({ ok: true });
  });
});
