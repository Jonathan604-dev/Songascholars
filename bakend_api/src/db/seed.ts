// Phase 1: Idempotent Neon PostgreSQL seed script (pure parameterized `pg` SQL).
import "dotenv/config";
import argon2 from "argon2";
import {
  disconnectDatabase,
  getPool,
  type QueryExecutor,
} from "../config/database.js";
import {
  CANONICAL_ACTIVITIES,
  CANONICAL_PROGRAMS,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PUBLIC_SITE_CONTENT,
  flattenPermissionMatrix,
} from "./seed-data.js";

export interface SeedSummary {
  superAdminEmail: string;
  programsUpserted: number;
  activitiesUpserted: number;
  rolePermissionsUpserted: number;
}

export async function runSeed(
  executor?: QueryExecutor
): Promise<SeedSummary> {
  const superAdminEmail = (
    process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL ?? "superadmin@songascholars.org"
  )
    .trim()
    .toLowerCase();

  const superAdminPassword = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  if (!superAdminPassword || superAdminPassword.length < 10) {
    throw new Error(
      "BOOTSTRAP_SUPER_ADMIN_PASSWORD must be set (minimum 10 characters) before running db:seed."
    );
  }

  const db = executor ?? getPool();

  const passwordHash = await argon2.hash(superAdminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  // 1. Bootstrap Super Admin (idempotent by unique lowercase email)
  const adminRes = await db.query<{ id: string; email: string }>(
    `
      INSERT INTO users (first_name, last_name, email, country, role, status, password_hash)
      VALUES ($1, $2, $3, $4, 'super_admin', 'active', $5)
      ON CONFLICT (email) DO UPDATE
      SET role = 'super_admin',
          status = 'active',
          updated_at = NOW()
      RETURNING id, email
    `,
    ["Songa", "Super Admin", superAdminEmail, "Rwanda", passwordHash]
  );

  const superAdmin = adminRes.rows[0];
  if (!superAdmin) {
    throw new Error("Failed to upsert bootstrap Super Admin user.");
  }

  // 2. Canonical Songa Programs (2 programs)
  const programIdBySlug = new Map<string, string>();
  for (const programDef of CANONICAL_PROGRAMS) {
    const programRes = await db.query<{ id: string; slug: string }>(
      `
        INSERT INTO programs (slug, name, short_name, audience, description, mission, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (slug) DO UPDATE
        SET name = EXCLUDED.name,
            short_name = EXCLUDED.short_name,
            audience = EXCLUDED.audience,
            description = EXCLUDED.description,
            mission = EXCLUDED.mission,
            status = EXCLUDED.status,
            updated_at = NOW()
        RETURNING id, slug
      `,
      [
        programDef.slug,
        programDef.name,
        programDef.shortName,
        programDef.audience,
        programDef.description,
        programDef.mission,
        programDef.status,
      ]
    );

    const row = programRes.rows[0];
    if (!row) {
      throw new Error(`Failed to upsert program: ${programDef.slug}`);
    }
    programIdBySlug.set(row.slug, row.id);
  }

  // 3. Canonical Activities (6 activities; 2027 courses strictly planned)
  let activitiesUpserted = 0;
  for (const activityDef of CANONICAL_ACTIVITIES) {
    const programId = programIdBySlug.get(activityDef.programSlug);
    if (!programId) {
      throw new Error(`Missing program for slug: ${activityDef.programSlug}`);
    }

    await db.query(
      `
        INSERT INTO program_activities (program_id, name, description, status, planned_year, type)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (program_id, name) DO UPDATE
        SET description = EXCLUDED.description,
            status = EXCLUDED.status,
            planned_year = EXCLUDED.planned_year,
            type = EXCLUDED.type,
            updated_at = NOW()
      `,
      [
        programId,
        activityDef.name,
        activityDef.description,
        activityDef.status,
        activityDef.plannedYear,
        activityDef.type,
      ]
    );
    activitiesUpserted += 1;
  }

  // 4. 9-Role Permission Matrix (chunked concurrent upserts respecting pool size)
  const permissionRows = flattenPermissionMatrix();
  const CHUNK_SIZE = 8;
  for (let i = 0; i < permissionRows.length; i += CHUNK_SIZE) {
    const chunk = permissionRows.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map((row) =>
        db.query(
          `
            INSERT INTO role_permissions (role, module, actions, scope, updated_by)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (role, module) DO UPDATE
            SET actions = EXCLUDED.actions,
                scope = EXCLUDED.scope,
                updated_by = EXCLUDED.updated_by,
                updated_at = NOW()
          `,
          [row.role, row.module, row.actions, row.scope, superAdmin.id]
        )
      )
    );
  }

  // 5. Default Public Site Content (singleton 'default')
  await db.query(
    `
      INSERT INTO public_site_content (id, content_json, last_edited_by)
      VALUES ('default', $1::jsonb, $2)
      ON CONFLICT (id) DO UPDATE
      SET content_json = EXCLUDED.content_json,
          last_edited_by = EXCLUDED.last_edited_by,
          updated_at = NOW()
    `,
    [JSON.stringify(DEFAULT_PUBLIC_SITE_CONTENT), superAdmin.id]
  );

  // 6. Default Platform Settings (singleton 'default')
  await db.query(
    `
      INSERT INTO platform_settings (
        id,
        organization_contact_email,
        coordinators_can_approve_applications,
        default_page_size,
        application_reminder_days,
        password_min_length,
        session_length_days,
        lockout_attempts,
        updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO UPDATE
      SET organization_contact_email = EXCLUDED.organization_contact_email,
          coordinators_can_approve_applications = EXCLUDED.coordinators_can_approve_applications,
          default_page_size = EXCLUDED.default_page_size,
          application_reminder_days = EXCLUDED.application_reminder_days,
          password_min_length = EXCLUDED.password_min_length,
          session_length_days = EXCLUDED.session_length_days,
          lockout_attempts = EXCLUDED.lockout_attempts,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
    `,
    [
      DEFAULT_PLATFORM_SETTINGS.id,
      DEFAULT_PLATFORM_SETTINGS.organizationContactEmail,
      DEFAULT_PLATFORM_SETTINGS.coordinatorsCanApproveApplications,
      DEFAULT_PLATFORM_SETTINGS.defaultPageSize,
      DEFAULT_PLATFORM_SETTINGS.applicationReminderDays,
      DEFAULT_PLATFORM_SETTINGS.passwordMinLength,
      DEFAULT_PLATFORM_SETTINGS.sessionLengthDays,
      DEFAULT_PLATFORM_SETTINGS.lockoutAttempts,
      superAdmin.id,
    ]
  );

  return {
    superAdminEmail: superAdmin.email,
    programsUpserted: programIdBySlug.size,
    activitiesUpserted,
    rolePermissionsUpserted: permissionRows.length,
  };
}

const isDirectExecution =
  typeof require !== "undefined" && require.main === module;

if (isDirectExecution) {
  runSeed()
    .then((summary) => {
      console.info("Songa Scholars Phase 1 seed completed:", summary);
    })
    .catch((error) => {
      console.error("Songa Scholars Phase 1 seed failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDatabase();
    });
}
