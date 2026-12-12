// Phase 8: Program Operations service (programs, 2027 launch integrity, cohorts, opportunities, evaluations, KPIs).
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type {
  AuthenticatedRequestUser,
  PermissionScope,
} from "../types/index.js";
import { ForbiddenError, NotFoundError } from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { realtimeService } from "./realtime.service.js";

export interface ProgramsServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: ProgramsServiceDeps | null = null;

export function setProgramsServiceDeps(deps: ProgramsServiceDeps | null): void {
  customDeps = deps;
}

function getDeps(): ProgramsServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

function assertProgramAccess(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  programId: string
): void {
  if (scope === "all" || user.role === "admin" || user.role === "super_admin") {
    return;
  }
  if (!user.assignedProgramIds.includes(programId)) {
    throw new ForbiddenError("You are not assigned to this program");
  }
}

export async function listPrograms(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const { query } = getDeps();
  if (scope === "assigned") {
    if (user.assignedProgramIds.length === 0) return [];
    const res = await query(
      "SELECT * FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
      [user.assignedProgramIds]
    );
    return res.rows;
  }
  const res = await query("SELECT * FROM programs ORDER BY name ASC");
  return res.rows;
}

export async function createProgram(
  user: AuthenticatedRequestUser,
  input: Record<string, unknown>
) {
  const { query } = getDeps();
  const res = await query(
    `
      INSERT INTO programs (slug, name, short_name, audience, description, mission, status, manager_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `,
    [
      input.slug,
      input.name,
      input.shortName,
      input.audience,
      input.description,
      input.mission,
      input.status ?? "active",
      input.managerId ?? null,
    ]
  );

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'program_created', 'programs', $2, 'Created program', 'success')
    `,
    [user.id, res.rows[0]?.id ?? null]
  );

  cacheService.invalidatePrefix("public:");
  return res.rows[0];
}

export async function updateProgram(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  programId: string,
  patch: Record<string, unknown>
) {
  assertProgramAccess(user, scope, programId);
  const { query } = getDeps();
  const res = await query(
    `
      UPDATE programs
      SET name = COALESCE($1, name),
          short_name = COALESCE($2, short_name),
          audience = COALESCE($3, audience),
          description = COALESCE($4, description),
          mission = COALESCE($5, mission),
          status = COALESCE($6, status),
          manager_id = COALESCE($7, manager_id),
          updated_at = NOW()
      WHERE id = $8
      RETURNING *
    `,
    [
      patch.name ?? null,
      patch.shortName ?? null,
      patch.audience ?? null,
      patch.description ?? null,
      patch.mission ?? null,
      patch.status ?? null,
      patch.managerId ?? null,
      programId,
    ]
  );
  if (res.rows.length === 0) throw new NotFoundError("Program not found");

  cacheService.invalidatePrefix("public:");
  return res.rows[0];
}

/**
 * Enforces 2027 planned launch integrity: transitioning a 2027 planned activity
 * to 'active' requires Manager, Admin, or Super Admin + writes an audit log.
 */
export async function updateActivityStatus(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  activityId: string,
  input: { status: "active" | "planned" | "completed"; plannedYear?: number | null }
) {
  const { query } = getDeps();
  const actRes = await query<{
    id: string;
    program_id: string;
    status: string;
    planned_year: number | null;
  }>(
    "SELECT id, program_id, status, planned_year FROM program_activities WHERE id = $1",
    [activityId]
  );
  const act = actRes.rows[0];
  if (!act) throw new NotFoundError("Program activity not found");
  assertProgramAccess(user, scope, act.program_id);

  if (
    act.status === "planned" &&
    act.planned_year === 2027 &&
    input.status === "active" &&
    !["manager", "admin", "super_admin"].includes(user.role)
  ) {
    throw new ForbiddenError(
      "Activating a 2027 planned course requires Manager, Admin, or Super Admin approval"
    );
  }

  const updated = await query(
    `
      UPDATE program_activities
      SET status = $1,
          planned_year = COALESCE($2, planned_year),
          updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `,
    [input.status, input.plannedYear ?? null, act.id]
  );

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'activity_status_updated', 'programs', $2, $3, 'success')
    `,
    [user.id, act.id, `Activity status ${act.status} -> ${input.status}`]
  );

  cacheService.invalidatePrefix("public:");
  return updated.rows[0];
}

export async function listCohorts() {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT c.*, a.program_id, a.name AS activity_name,
             COUNT(e.id) FILTER (WHERE e.status = 'active')::int AS enrolled_count
      FROM cohorts c
      INNER JOIN program_activities a ON a.id = c.activity_id
      LEFT JOIN enrollments e ON e.cohort_id = c.id
      GROUP BY c.id, a.program_id, a.name
      ORDER BY c.start_date DESC
    `
  );
  return res.rows;
}

export async function createCohort(
  user: AuthenticatedRequestUser,
  input: {
    activityId: string;
    name: string;
    startDate: string;
    endDate: string;
    location: string;
    capacity: number;
    status?: string;
    mentorIds?: string[];
  }
) {
  const { transaction } = getDeps();
  const created = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO cohorts (activity_id, name, start_date, end_date, location, capacity, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `,
      [
        input.activityId,
        input.name,
        input.startDate,
        input.endDate,
        input.location,
        input.capacity,
        input.status ?? "upcoming",
      ]
    );
    const cohort = res.rows[0];
    if (cohort && input.mentorIds && input.mentorIds.length > 0) {
      for (const mentorId of input.mentorIds) {
        await tx.query(
          `
            INSERT INTO cohort_mentors (cohort_id, mentor_id)
            VALUES ($1, $2)
            ON CONFLICT (cohort_id, mentor_id) DO NOTHING
          `,
          [cohort.id, mentorId]
        );
      }
    }
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'cohort_created', 'programs', $2, 'Created cohort', 'success')
      `,
      [user.id, cohort?.id ?? null]
    );
    return cohort;
  });

  return created;
}

export async function listOpportunities(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const { query } = getDeps();
  if (scope === "assigned") {
    if (user.assignedProgramIds.length === 0) return [];
    const res = await query(
      "SELECT * FROM opportunities WHERE program_id = ANY($1::uuid[]) ORDER BY created_at DESC",
      [user.assignedProgramIds]
    );
    return res.rows;
  }
  const res = await query(
    "SELECT * FROM opportunities ORDER BY created_at DESC LIMIT 200"
  );
  return res.rows;
}

export async function createOpportunity(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: Record<string, unknown>
) {
  assertProgramAccess(user, scope, String(input.programId));
  const { query } = getDeps();
  const res = await query<{ id: string }>(
    `
      INSERT INTO opportunities (
        slug, title, program_id, activity_id, category, summary, description,
        eligibility, benefits, requirements, age_min, age_max, gender_focus,
        location, mode, opens_at, deadline, start_date, status, cover_media_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb,
              $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
      RETURNING *
    `,
    [
      input.slug,
      input.title,
      input.programId,
      input.activityId,
      input.category,
      input.summary,
      input.description,
      JSON.stringify(input.eligibility ?? []),
      JSON.stringify(input.benefits ?? []),
      JSON.stringify(input.requirements ?? []),
      input.ageMin ?? 15,
      input.ageMax ?? 35,
      input.genderFocus ?? "all",
      input.location,
      input.mode ?? "in_person",
      input.opensAt,
      input.deadline,
      input.startDate ?? null,
      input.status ?? "draft",
      input.coverMediaId ?? null,
    ]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", `program:${String(input.programId)}`, "role:admin"],
    entity: "opportunities",
    scope: "public",
    ids: res.rows[0]?.id ? [res.rows[0].id] : undefined,
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });

  return res.rows[0];
}

export async function updateOpportunity(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  opportunityId: string,
  patch: Record<string, unknown>
) {
  const { query } = getDeps();
  const existing = await query<{ id: string; program_id: string }>(
    "SELECT id, program_id FROM opportunities WHERE id = $1",
    [opportunityId]
  );
  const opp = existing.rows[0];
  if (!opp) throw new NotFoundError("Opportunity not found");
  assertProgramAccess(user, scope, opp.program_id);

  const updated = await query(
    `
      UPDATE opportunities
      SET title = COALESCE($1, title),
          summary = COALESCE($2, summary),
          description = COALESCE($3, description),
          status = COALESCE($4, status),
          deadline = COALESCE($5, deadline),
          cover_media_id = COALESCE($6, cover_media_id),
          updated_at = NOW()
      WHERE id = $7
      RETURNING *
    `,
    [
      patch.title ?? null,
      patch.summary ?? null,
      patch.description ?? null,
      patch.status ?? null,
      patch.deadline ?? null,
      patch.coverMediaId ?? null,
      opp.id,
    ]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", `program:${opp.program_id}`, "role:admin"],
    entity: "opportunities",
    scope: "public",
    ids: [opp.id],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });

  return updated.rows[0];
}

export async function listEvaluations() {
  const { query } = getDeps();
  const res = await query(
    "SELECT * FROM program_evaluations ORDER BY updated_at DESC LIMIT 100"
  );
  return res.rows;
}

export async function createEvaluation(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: Record<string, unknown>
) {
  assertProgramAccess(user, scope, String(input.programId));
  const { query } = getDeps();
  const res = await query(
    `
      INSERT INTO program_evaluations (
        program_id, activity_id, objectives, expected_outcomes, indicators,
        notes, recommendations, status, updated_by
      )
      VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6, $7, $8, $9)
      RETURNING *
    `,
    [
      input.programId,
      input.activityId ?? null,
      JSON.stringify(input.objectives ?? []),
      JSON.stringify(input.expectedOutcomes ?? []),
      JSON.stringify(input.indicators ?? []),
      input.notes ?? null,
      input.recommendations ?? null,
      input.status ?? "draft",
      user.id,
    ]
  );
  return res.rows[0];
}

export async function getProgramKpiReports() {
  const { query } = getDeps();
  const [appsRes, enrRes] = await Promise.all([
    query<{ status: string; count: number }>(
      "SELECT status, COUNT(*)::int AS count FROM applications GROUP BY status"
    ),
    query<{ status: string; count: number; avg_progress: number | null }>(
      "SELECT status, COUNT(*)::int AS count, AVG(progress_percent)::float AS avg_progress FROM enrollments GROUP BY status"
    ),
  ]);

  return {
    applicationFunnel: appsRes.rows,
    enrollmentSummary: enrRes.rows,
  };
}
