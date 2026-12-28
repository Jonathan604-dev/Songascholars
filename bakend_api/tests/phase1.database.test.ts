import fs from "node:fs";
import path from "node:path";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertNeonTlsUrl, type QueryExecutor } from "../src/config/database.js";
import { runMigrations } from "../src/db/migrate.js";
import {
  CANONICAL_ACTIVITIES,
  CANONICAL_PROGRAMS,
  DEFAULT_PERMISSION_MATRIX,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PUBLIC_SITE_CONTENT,
  flattenPermissionMatrix,
} from "../src/db/seed-data.js";
import { runSeed } from "../src/db/seed.js";

const REQUIRED_TABLES = [
  "users",
  "guardian_consents",
  "user_sessions",
  "email_verification_tokens",
  "password_reset_tokens",
  "role_permissions",
  "program_staff_assignments",
  "programs",
  "program_activities",
  "cohorts",
  "cohort_mentors",
  "opportunities",
  "opportunity_waitlist",
  "applications",
  "uploaded_documents",
  "application_review_notes",
  "application_status_history",
  "enrollments",
  "training_sessions",
  "attendance_records",
  "learning_materials",
  "material_completions",
  "assignments",
  "submissions",
  "assessments",
  "certificates",
  "announcements",
  "session_feedback",
  "direct_messages",
  "public_site_content",
  "events",
  "event_registrations",
  "articles",
  "testimonials",
  "media_items",
  "contact_messages",
  "newsletter_subscribers",
  "transactions",
  "budgets",
  "products",
  "sales",
  "program_evaluations",
  "notifications",
  "audit_logs",
  "platform_settings",
];

function emptyResult<T extends QueryResultRow = QueryResultRow>(
  rows: T[] = []
): QueryResult<T> {
  return {
    rows,
    command: "SELECT",
    rowCount: rows.length,
    oid: 0,
    fields: [],
  };
}

describe("Phase 1: Neon PostgreSQL SQL Schema, Constraints, Migrations & Idempotent Seed", () => {
  const originalPassword = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  const originalEmail = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL;

  afterEach(() => {
    if (originalPassword === undefined) {
      delete process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
    } else {
      process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD = originalPassword;
    }

    if (originalEmail === undefined) {
      delete process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL;
    } else {
      process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL = originalEmail;
    }
  });

  it("defines all 45 required tables and safeguarding CHECK constraints in sql/001_init_schema.sql", () => {
    const sqlPath = path.resolve(process.cwd(), "sql", "001_init_schema.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");

    for (const tableName of REQUIRED_TABLES) {
      expect(sql, `Missing CREATE TABLE IF NOT EXISTS ${tableName}`).toContain(
        `CREATE TABLE IF NOT EXISTS ${tableName} (`
      );
    }

    // Safeguarding & integrity CHECK constraints
    expect(sql).toContain("chk_testimonials_safeguarding");
    expect(sql).toContain(
      "CHECK (NOT (status = 'approved' AND (is_minor = true OR consent_recorded = false OR verified = false)))"
    );
    expect(sql).toContain("chk_transactions_positive_amount");
    expect(sql).toContain("CHECK (amount_rwf > 0)");
    expect(sql).toContain("chk_products_positive_price");
    expect(sql).toContain("chk_products_non_negative_stock");
    expect(sql).toContain("chk_media_items_alt_min_length");
    expect(sql).toContain("chk_enrollments_progress_bounds");
    expect(sql).toContain("chk_session_feedback_rating_bounds");

    // Composite indexes
    expect(sql).toContain("idx_notifications_user_read");
    expect(sql).toContain("idx_applications_program_status");
  });

  it("tracks applied SQL migrations idempotently in schema_migrations", async () => {
    const appliedFiles = new Set<string>();
    const executor: QueryExecutor = {
      query: vi.fn(async <T extends QueryResultRow>(text: string, params?: readonly unknown[]) => {
        if (text.includes("SELECT filename FROM schema_migrations")) {
          return emptyResult(
            Array.from(appliedFiles).map((filename) => ({ filename })) as unknown as T[]
          );
        }
        if (text.includes("INSERT INTO schema_migrations")) {
          const filename = String(params?.[0] ?? "");
          appliedFiles.add(filename);
        }
        return emptyResult<T>();
      }),
    };

    const first = await runMigrations(executor);
    const second = await runMigrations(executor);

    const expectedFiles = [
      "001_init_schema.sql",
      "002_user_preferences.sql",
      "003_elearning_lms_schema.sql",
      "004_course_cohorts.sql",
      "005_live_schema_parity.sql",
      "006_student_follow_up.sql",
      "007_learning_guidance.sql",
      "008_live_classes.sql",
      "009_ai_practice.sql",
      "010_questions_and_reviews.sql",
      "011_admin_courses_and_study_tools.sql",
    ];
    expect(first.applied).toEqual(expectedFiles);
    expect(first.skipped).toEqual([]);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(expectedFiles);
  });

  it("defines the e-learning LMS tables in a migration instead of at request time", () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), "sql", "003_elearning_lms_schema.sql"),
      "utf8"
    );
    for (const tableName of [
      "course_chapters",
      "lesson_resources",
      "course_quizzes",
      "quiz_attempts",
      "lesson_bookmarks",
      "lesson_notes",
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${tableName}`);
    }

    const servicesDir = path.resolve(process.cwd(), "src", "services");
    for (const file of fs.readdirSync(servicesDir)) {
      const source = fs.readFileSync(path.join(servicesDir, file), "utf8");
      expect(source, `${file} must not run DDL at request time`).not.toMatch(
        /\b(CREATE TABLE|ALTER TABLE|ALTER TYPE)\b/
      );
    }
  });

  it("enforces TLS sslmode=require on remote Neon PostgreSQL URLs", () => {
    expect(() =>
      assertNeonTlsUrl(
        "postgresql://user:pass@ep-songa-pooler.eu-central-1.aws.neon.tech/songa_scholars?sslmode=require",
        "DATABASE_URL"
      )
    ).not.toThrow();

    expect(() =>
      assertNeonTlsUrl(
        "postgresql://user:pass@ep-songa.eu-central-1.aws.neon.tech/songa_scholars",
        "DIRECT_URL"
      )
    ).toThrow(/sslmode=require/i);

    expect(() =>
      assertNeonTlsUrl("mysql://user:pass@localhost:3306/db", "DATABASE_URL")
    ).toThrow(/postgresql/i);

    expect(() =>
      assertNeonTlsUrl(
        "postgresql://postgres:postgres@localhost:5432/songa_test",
        "DATABASE_URL"
      )
    ).not.toThrow();
  });

  it("enforces canonical Songa programs, 2027 planned activities, permission matrix, and public copy", () => {
    expect(CANONICAL_PROGRAMS).toHaveLength(2);
    expect(CANONICAL_PROGRAMS.map((p) => p.slug)).toEqual([
      "leadership-academy",
      "girls-initiative",
    ]);

    expect(CANONICAL_ACTIVITIES).toHaveLength(6);
    const planned2027 = CANONICAL_ACTIVITIES.filter(
      (a) => a.plannedYear === 2027
    );
    expect(planned2027).toHaveLength(2);
    for (const course of planned2027) {
      expect(course.status).toBe("planned");
      expect(course.type).toBe("course");
    }

    expect(Object.keys(DEFAULT_PERMISSION_MATRIX)).toHaveLength(9);
    expect(DEFAULT_PERMISSION_MATRIX.super_admin.roles?.actions).toContain("manage");
    expect(DEFAULT_PERMISSION_MATRIX.super_admin.audit?.actions).toEqual([
      "view",
      "export",
    ]);

    expect(DEFAULT_PUBLIC_SITE_CONTENT.sixGaps).toHaveLength(6);
    expect(DEFAULT_PUBLIC_SITE_CONTENT.threeOutcomes).toHaveLength(3);
    expect(DEFAULT_PUBLIC_SITE_CONTENT.coreValues).toHaveLength(5);
    expect(DEFAULT_PUBLIC_SITE_CONTENT.faq).toHaveLength(10);
    expect(DEFAULT_PLATFORM_SETTINGS.organizationContactEmail).toBe(
      "songascholars@gmail.com"
    );
    expect(DEFAULT_PLATFORM_SETTINGS.coordinatorsCanApproveApplications).toBe(false);
  });

  it("requires a strong BOOTSTRAP_SUPER_ADMIN_PASSWORD before seeding", async () => {
    delete process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
    const dummyExecutor = { query: vi.fn() } as unknown as QueryExecutor;

    await expect(runSeed(dummyExecutor)).rejects.toThrow(
      /BOOTSTRAP_SUPER_ADMIN_PASSWORD/
    );
  });

  it("hashes bootstrap Super Admin password with Argon2id and is idempotent across repeated runs", async () => {
    process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL = "SuperAdmin@SongaScholars.org";
    process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD = "Songa!Secure#Bootstrap2026";

    const users = new Map<string, { id: string; email: string; passwordHash: string }>();
    const programs = new Map<string, { id: string; slug: string }>();
    const activities = new Map<string, string>();
    const rolePermissions = new Map<string, string>();
    const publicContent = new Map<string, string>();
    const platformSettings = new Map<string, string>();

    const mockExecutor: QueryExecutor = {
      query: vi.fn(async <T extends QueryResultRow>(text: string, params?: readonly unknown[]) => {
        if (text.includes("INSERT INTO users")) {
          const email = String(params?.[2] ?? "");
          const passwordHash = String(params?.[4] ?? "");
          const existing = users.get(email);
          const record = existing ?? {
            id: "00000000-0000-0000-0000-000000000001",
            email,
            passwordHash,
          };
          users.set(email, record);
          return emptyResult([{ id: record.id, email: record.email }] as unknown as T[]);
        }

        if (text.includes("INSERT INTO programs")) {
          const slug = String(params?.[0] ?? "");
          const existing = programs.get(slug);
          const record = existing ?? {
            id: `00000000-0000-0000-0000-00000000001${programs.size + 1}`,
            slug,
          };
          programs.set(slug, record);
          return emptyResult([record] as unknown as T[]);
        }

        if (text.includes("INSERT INTO program_activities")) {
          const key = `${String(params?.[0])}::${String(params?.[1])}`;
          activities.set(key, key);
          return emptyResult<T>();
        }

        if (text.includes("INSERT INTO role_permissions")) {
          const key = `${String(params?.[0])}::${String(params?.[1])}`;
          rolePermissions.set(key, key);
          return emptyResult<T>();
        }

        if (text.includes("INSERT INTO public_site_content")) {
          publicContent.set("default", String(params?.[0] ?? ""));
          return emptyResult<T>();
        }

        if (text.includes("INSERT INTO platform_settings")) {
          platformSettings.set(String(params?.[0] ?? "default"), "ok");
          return emptyResult<T>();
        }

        return emptyResult<T>();
      }),
    };

    const firstRun = await runSeed(mockExecutor);
    const secondRun = await runSeed(mockExecutor);

    expect(firstRun.superAdminEmail).toBe("superadmin@songascholars.org");
    expect(secondRun).toEqual(firstRun);

    expect(users.size).toBe(1);
    expect(programs.size).toBe(2);
    expect(activities.size).toBe(6);
    expect(rolePermissions.size).toBe(flattenPermissionMatrix().length);
    expect(publicContent.size).toBe(1);
    expect(platformSettings.size).toBe(1);

    const storedAdmin = users.get("superadmin@songascholars.org");
    expect(storedAdmin?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(storedAdmin?.passwordHash).not.toContain("Songa!Secure#Bootstrap2026");
  });
});
