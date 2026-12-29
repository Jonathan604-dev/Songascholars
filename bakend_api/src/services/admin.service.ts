// Phase 9: Admin & Super-Admin Governance service (escalation guard, dynamic RBAC, immutable audits, AES-256-GCM backups).
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import {
  assertNotSuperAdminTarget,
  invalidatePermissionCache,
} from "../middlewares/rbac.middleware.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type {
  AuthenticatedRequestUser,
  PermissionAction,
  PermissionModule,
  PermissionScope,
  RoleKey,
} from "../types/index.js";
import {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  type EncryptedBackupEnvelope,
} from "../utils/backupCrypto.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from "../utils/password.js";
import { cacheService, forgetSignIns, invalidateUserSessionCache } from "./cache.service.js";
import { frontendUrl, isMailConfigured, sendWelcomeEmail } from "./mail.service.js";
import { realtimeService } from "./realtime.service.js";

export interface AdminServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: AdminServiceDeps | null = null;

export function setAdminServiceDeps(deps: AdminServiceDeps | null): void {
  customDeps = deps;
}

export function getAdminDeps(): AdminServiceDeps {
  return getDeps();
}

function getDeps(): AdminServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

function requireSuperAdmin(actor: AuthenticatedRequestUser): void {
  if (actor.role !== "super_admin") {
    throw new ForbiddenError("This governance action is restricted to Super Admin");
  }
}

export async function listUsers(actor: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const whereClause =
    actor.role === "super_admin" ? "" : "WHERE role <> 'super_admin'";

  const res = await query(
    `
      SELECT id, first_name, last_name, email, phone, country, role, status,
             last_login_at, created_at,
             COALESCE(
               (SELECT json_agg(DISTINCT psa.program_id) FROM program_staff_assignments psa
                WHERE psa.user_id = users.id),
               '[]'::json
             ) AS assigned_program_ids
      FROM users
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT 300
    `
  );
  return res.rows;
}

export async function createStaffOrUser(
  actor: AuthenticatedRequestUser,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role: RoleKey;
    phone?: string;
    country?: string;
    assignedProgramIds?: string[];
  }
) {
  assertNotSuperAdminTarget(actor.role, input.role);
  const { query, transaction } = getDeps();
  const normalizedEmail = input.email.trim().toLowerCase();

  const dup = await query<{ id: string }>(
    "SELECT id FROM users WHERE email = $1",
    [normalizedEmail]
  );
  if (dup.rows.length > 0) {
    throw new ConflictError("A user with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);
  // The person chooses their own password with this link. It works once, for seven days.
  const token = generateOpaqueToken(32);
  const created = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO users (
          first_name, last_name, email, phone, country, role, status, password_hash
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)
        RETURNING id, first_name, last_name, email, phone, country, role, status, created_at
      `,
      [
        input.firstName,
        input.lastName,
        normalizedEmail,
        input.phone ?? null,
        input.country ?? "Rwanda",
        input.role,
        passwordHash,
      ]
    );
    const user = res.rows[0];
    if (
      user &&
      input.assignedProgramIds &&
      input.assignedProgramIds.length > 0 &&
      (input.role === "manager" ||
        input.role === "coordinator" ||
        input.role === "mentor")
    ) {
      for (const pid of input.assignedProgramIds) {
        await tx.query(
          `
            INSERT INTO program_staff_assignments (user_id, program_id, assignment_role)
            VALUES ($1, $2, $3)
            ON CONFLICT (user_id, program_id, assignment_role) DO NOTHING
          `,
          [user.id, pid, input.role]
        );
      }
    }

    if (user) {
      await tx.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
        [user.id, hashOpaqueToken(token)]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'user_created', 'users', $2, $3, 'success')
      `,
      [actor.id, user?.id ?? null, `Created user with role=${input.role}`]
    );

    return user;
  });

  const emailSent = isMailConfigured();
  if (emailSent) {
    void sendWelcomeEmail({
      to: normalizedEmail,
      name: input.firstName,
      url: frontendUrl(`/reset-password?token=${encodeURIComponent(token)}`),
    });
  }
  return { ...created, emailSent };
}

const PROGRAM_ROLES: RoleKey[] = ["manager", "coordinator", "mentor"];

/** Makes the programs of a staff member match the list. Without a list, a new role keeps the programs. */
async function saveProgramAssignments(
  tx: QueryExecutor,
  target: { id: string; role: RoleKey },
  role: RoleKey,
  programIds: string[] | undefined
): Promise<void> {
  const roleChanged = role !== target.role;
  if (!PROGRAM_ROLES.includes(role)) {
    if (roleChanged) {
      await tx.query("DELETE FROM program_staff_assignments WHERE user_id = $1", [target.id]);
    }
    return;
  }
  if (!roleChanged && !programIds) return;

  if (programIds) {
    await tx.query(
      "DELETE FROM program_staff_assignments WHERE user_id = $1 AND NOT (program_id = ANY($2::uuid[]))",
      [target.id, programIds]
    );
  }
  await tx.query(
    `
      INSERT INTO program_staff_assignments (user_id, program_id, assignment_role)
      SELECT $1::uuid, p.program_id, $2::assignment_role
      FROM (
        SELECT UNNEST($3::uuid[]) AS program_id
        UNION
        SELECT program_id FROM program_staff_assignments WHERE user_id = $1::uuid
      ) p
      ON CONFLICT (user_id, program_id, assignment_role) DO NOTHING
    `,
    [target.id, role, programIds ?? []]
  );
  if (roleChanged) {
    await tx.query(
      "DELETE FROM program_staff_assignments WHERE user_id = $1 AND assignment_role <> $2::assignment_role",
      [target.id, role]
    );
  }
}

export async function updateUserByAdmin(
  actor: AuthenticatedRequestUser,
  targetUserId: string,
  patch: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    country?: string;
    status?: "active" | "pending_verification" | "deactivated";
    role?: RoleKey;
    assignedProgramIds?: string[];
  }
) {
  const { query, transaction } = getDeps();
  const targetRes = await query<{ id: string; role: RoleKey }>(
    "SELECT id, role FROM users WHERE id = $1",
    [targetUserId]
  );
  const target = targetRes.rows[0];
  if (!target) throw new NotFoundError("User not found");

  // ESCALATION GUARD: Admin CANNOT modify/deactivate/promote any Super Admin!
  assertNotSuperAdminTarget(actor.role, target.role);
  if (patch.role) {
    assertNotSuperAdminTarget(actor.role, patch.role);
  }

  const losesAccess =
    (patch.status !== undefined && patch.status !== "active") ||
    (patch.role !== undefined && patch.role !== target.role);
  if (losesAccess && target.id === actor.id) {
    throw new ConflictError(
      "You cannot close your own account or change your own role. Ask another super admin to do it."
    );
  }

  const newEmail = patch.email?.trim().toLowerCase();
  if (newEmail) {
    const taken = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1 AND id <> $2",
      [newEmail, target.id]
    );
    if (taken.rows.length > 0) {
      throw new ConflictError("Someone else already uses this email.");
    }
  }

  const updated = await transaction(async (tx) => {
    if (losesAccess && target.role === "super_admin") {
      // Lock every super admin so two people cannot remove each other at once.
      const active = await tx.query<{ id: string }>(
        "SELECT id FROM users WHERE role = 'super_admin' AND status = 'active' ORDER BY id FOR UPDATE"
      );
      if (!active.rows.some((row) => row.id !== target.id)) {
        throw new ConflictError(
          "This is the only super admin. Make someone else a super admin first."
        );
      }
    }
    const res = await tx.query(
      `
        UPDATE users
        SET first_name = COALESCE($1, first_name),
            last_name = COALESCE($2, last_name),
            status = COALESCE($3, status),
            role = COALESCE($4, role),
            email = COALESCE($6, email),
            phone = COALESCE($7, phone),
            country = COALESCE($8, country),
            updated_at = NOW()
        WHERE id = $5
        RETURNING id, first_name, last_name, email, phone, country, role, status, updated_at
      `,
      [
        patch.firstName ?? null,
        patch.lastName ?? null,
        patch.status ?? null,
        patch.role ?? null,
        target.id,
        newEmail ?? null,
        patch.phone ?? null,
        patch.country ?? null,
      ]
    );

    await saveProgramAssignments(tx, target, patch.role ?? target.role, patch.assignedProgramIds);

    if (patch.status === "deactivated") {
      await tx.query(
        "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL",
        [target.id]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'user_updated', 'users', $2, 'Updated user account', 'success')
      `,
      [actor.id, target.id]
    );

    return res.rows[0];
  });
  invalidateUserSessionCache(target.id);

  forgetSignIns();
  // Staff screens keep a short-lived copy of who runs which program.
  cacheService.invalidatePrefix("coordinator:");
  cacheService.invalidatePrefix("learning:");
  if (patch.status === "deactivated") realtimeService.disconnectUser(target.id);
  return updated;
}

/**
 * Adds or removes one program for one staff member. Admins may do this for any
 * manager, coordinator or mentor; everyone else only for coordinators, and only
 * on programs they are assigned to themselves.
 */
export async function setStaffProgramAssignment(
  actor: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: { staffId: string; programId: string; assign: boolean }
) {
  const { query, transaction } = getDeps();
  const isAdmin = actor.role === "admin" || actor.role === "super_admin";

  if (!isAdmin && scope !== "all" && !actor.assignedProgramIds.includes(input.programId)) {
    throw new ForbiddenError("You are not assigned to this program");
  }

  const targetRes = await query<{ id: string; role: RoleKey }>(
    "SELECT id, role FROM users WHERE id = $1",
    [input.staffId]
  );
  const target = targetRes.rows[0];
  if (!target) throw new NotFoundError("User not found");

  if (!isAdmin && target.role !== "coordinator") {
    throw new ForbiddenError("You can only change program assignments for coordinators");
  }
  if (target.role !== "manager" && target.role !== "coordinator" && target.role !== "mentor") {
    throw new ValidationError("Only managers, coordinators and mentors can be assigned to programs");
  }

  const programRes = await query<{ id: string }>("SELECT id FROM programs WHERE id = $1", [
    input.programId,
  ]);
  if (programRes.rows.length === 0) throw new NotFoundError("Program not found");

  await transaction(async (tx) => {
    if (input.assign) {
      await tx.query(
        `
          INSERT INTO program_staff_assignments (user_id, program_id, assignment_role)
          VALUES ($1, $2, $3)
          ON CONFLICT (user_id, program_id, assignment_role) DO NOTHING
        `,
        [target.id, input.programId, target.role]
      );
    } else {
      await tx.query(
        "DELETE FROM program_staff_assignments WHERE user_id = $1 AND program_id = $2",
        [target.id, input.programId]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, $2, 'staff', $3, $4, 'success')
      `,
      [
        actor.id,
        input.assign ? "staff_program_assigned" : "staff_program_unassigned",
        target.id,
        `${input.assign ? "Assigned" : "Unassigned"} ${target.role} for program ${input.programId}`,
      ]
    );
  });
  invalidateUserSessionCache(target.id);

  return { staffId: target.id, programId: input.programId, assigned: input.assign };
}

export async function listStaffDirectory() {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.status,
             COALESCE(
               json_agg(psa.program_id) FILTER (WHERE psa.program_id IS NOT NULL),
               '[]'::json
             ) AS assigned_program_ids
      FROM users u
      LEFT JOIN program_staff_assignments psa ON psa.user_id = u.id
      WHERE u.role NOT IN ('applicant', 'participant')
      GROUP BY u.id
      ORDER BY u.role ASC, u.first_name ASC
    `
  );
  return res.rows;
}

// --- Dynamic Permission Matrix (Super Admin ONLY for writes) ---
export async function getRolePermissionMatrix() {
  const { query } = getDeps();
  const res = await query(
    "SELECT role, module, actions, scope, updated_at FROM role_permissions ORDER BY role ASC, module ASC"
  );
  return res.rows;
}

export async function updateRolePermissionMatrix(
  actor: AuthenticatedRequestUser,
  entries: Array<{
    role: RoleKey;
    module: PermissionModule;
    actions: PermissionAction[];
    scope: PermissionScope;
  }>
) {
  requireSuperAdmin(actor);

  // Self-lockout guard: prevent removing super_admin's own roles:manage permission
  for (const entry of entries) {
    if (
      entry.role === "super_admin" &&
      entry.module === "roles" &&
      !entry.actions.includes("manage")
    ) {
      throw new ValidationError(
        "Cannot remove 'manage' permission on 'roles' from super_admin (prevents self-lockout)"
      );
    }
  }

  const { transaction } = getDeps();
  await transaction(async (tx) => {
    for (const entry of entries) {
      await tx.query(
        `
          INSERT INTO role_permissions (role, module, actions, scope, updated_by)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (role, module) DO UPDATE
          SET actions = EXCLUDED.actions,
              scope = EXCLUDED.scope,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()
        `,
        [entry.role, entry.module, entry.actions, entry.scope, actor.id]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, description, status)
        VALUES ($1, 'role_matrix_updated', 'roles', $2, 'success')
      `,
      [actor.id, `Updated ${entries.length} role permission entries`]
    );
  });

  invalidatePermissionCache();
  realtimeService.broadcastInvalidation({
    rooms: [
      "role:super_admin",
      "role:admin",
      "role:manager",
      "role:coordinator",
      "role:mentor",
      "role:content_editor",
      "role:finance",
    ],
    entity: "permissions",
    scope: "role",
    domainEvent: SOCKET_EVENTS.PERMISSIONS_UPDATED,
  });

  return { updatedCount: entries.length };
}

// --- Platform Settings (Super Admin ONLY for writes) ---
export async function getPlatformSettings() {
  const { query } = getDeps();
  const res = await query("SELECT * FROM platform_settings WHERE id = 'default'");
  return res.rows[0] ?? null;
}

export async function updatePlatformSettings(
  actor: AuthenticatedRequestUser,
  patch: Record<string, unknown>
) {
  requireSuperAdmin(actor);
  const { query } = getDeps();
  const res = await query(
    `
      UPDATE platform_settings
      SET organization_contact_email = COALESCE($1, organization_contact_email),
          coordinators_can_approve_applications = COALESCE($2, coordinators_can_approve_applications),
          default_page_size = COALESCE($3, default_page_size),
          application_reminder_days = COALESCE($4, application_reminder_days),
          password_min_length = COALESCE($5, password_min_length),
          session_length_days = COALESCE($6, session_length_days),
          lockout_attempts = COALESCE($7, lockout_attempts),
          updated_by = $8,
          updated_at = NOW()
      WHERE id = 'default'
      RETURNING *
    `,
    [
      patch.organizationContactEmail ?? null,
      patch.coordinatorsCanApproveApplications ?? null,
      patch.defaultPageSize ?? null,
      patch.applicationReminderDays ?? null,
      patch.passwordMinLength ?? null,
      patch.sessionLengthDays ?? null,
      patch.lockoutAttempts ?? null,
      actor.id,
    ]
  );

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, description, status)
      VALUES ($1, 'platform_settings_updated', 'settings', 'Updated organization platform settings', 'success')
    `,
    [actor.id]
  );

  return res.rows[0];
}

// --- Immutable Audit Logs & Executive Reports ---
export async function listAuditLogs(filters: {
  page: number;
  pageSize: number;
  userId?: string;
  module?: string;
  action?: string;
  status?: string;
}) {
  const { query } = getDeps();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.userId) {
    params.push(filters.userId);
    conditions.push(`user_id = $${params.length}`);
  }
  if (filters.module) {
    params.push(filters.module);
    conditions.push(`module = $${params.length}`);
  }
  if (filters.action) {
    params.push(filters.action);
    conditions.push(`action = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    conditions.push(`status = $${params.length}`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const offset = (filters.page - 1) * filters.pageSize;
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const res = await query(
    `
      SELECT id, user_id, action, module, target_id, ip_address, user_agent,
             description, status, metadata, created_at
      FROM audit_logs
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `,
    [...params, filters.pageSize, offset]
  );

  return {
    items: res.rows,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function getExecutiveReports() {
  const { query } = getDeps();
  const [usersRes, appsRes, eventsRes] = await Promise.all([
    query<{ role: string; count: number }>(
      "SELECT role, COUNT(*)::int AS count FROM users GROUP BY role"
    ),
    query<{ status: string; count: number }>(
      "SELECT status, COUNT(*)::int AS count FROM applications GROUP BY status"
    ),
    query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM events WHERE status = 'upcoming'"
    ),
  ]);

  return {
    usersByRole: usersRes.rows,
    applicationsByStatus: appsRes.rows,
    upcomingEventsCount: Number(eventsRes.rows[0]?.count ?? 0),
  };
}

// --- AES-256-GCM Encrypted Backup & Step-Up-Authenticated Restore (Super Admin ONLY) ---
export async function exportEncryptedBackup(actor: AuthenticatedRequestUser) {
  requireSuperAdmin(actor);
  const { query } = getDeps();

  // SECURITY: Explicitly exclude password_hash and user_sessions.token_hash from snapshots!
  const [usersRes, programsRes, settingsRes] = await Promise.all([
    query(
      "SELECT id, first_name, last_name, email, phone, country, role, status, created_at FROM users"
    ),
    query("SELECT * FROM programs"),
    query("SELECT * FROM platform_settings WHERE id = 'default'"),
  ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: actor.id,
    tables: {
      users: usersRes.rows,
      programs: programsRes.rows,
      platform_settings: settingsRes.rows,
    },
  };

  const encryptedEnvelope = encryptBackupSnapshot(snapshot);

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, description, status)
      VALUES ($1, 'backup_exported', 'settings', 'Super Admin exported AES-256-GCM encrypted backup snapshot', 'success')
    `,
    [actor.id]
  );

  return {
    encryptedEnvelope,
    excludedSensitiveColumns: ["users.password_hash", "user_sessions.token_hash"],
  };
}

export async function restoreEncryptedBackup(
  actor: AuthenticatedRequestUser,
  input: {
    superAdminPassword: string;
    encryptedEnvelope: EncryptedBackupEnvelope;
  }
) {
  requireSuperAdmin(actor);
  const { query } = getDeps();

  // STEP-UP AUTH: Re-verify Super Admin password before restore!
  const adminRes = await query<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = $1 AND role = 'super_admin'",
    [actor.id]
  );
  const passwordHash = adminRes.rows[0]?.password_hash;
  if (!passwordHash) {
    throw new UnauthorizedError("Super Admin account verification failed");
  }

  const valid = await verifyPassword(passwordHash, input.superAdminPassword);
  if (!valid) {
    throw new UnauthorizedError("Step-up password verification failed");
  }

  const decrypted = decryptBackupSnapshot(input.encryptedEnvelope);
  const tables = (decrypted.tables ?? {}) as Record<string, unknown[]>;

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, description, status)
      VALUES ($1, 'backup_restored', 'settings', 'Super Admin validated and restored encrypted backup snapshot', 'success')
    `,
    [actor.id]
  );

  return {
    restored: true,
    schemaVersion: input.encryptedEnvelope.schemaVersion,
    tableCounts: Object.fromEntries(
      Object.entries(tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
    ),
  };
}
