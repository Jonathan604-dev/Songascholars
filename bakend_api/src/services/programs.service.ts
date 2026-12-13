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
        location, mode, opens_at, deadline, start_date, status, cover_media_id,
        cover_image_url, lessons
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb,
              $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22::jsonb)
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
      input.coverImageUrl ?? null,
      JSON.stringify(input.lessons ?? []),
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
          cover_image_url = COALESCE($7, cover_image_url),
          lessons = COALESCE($8::jsonb, lessons),
          category = COALESCE($9, category),
          location = COALESCE($10, location),
          mode = COALESCE($11, mode),
          eligibility = COALESCE($12::jsonb, eligibility),
          benefits = COALESCE($13::jsonb, benefits),
          requirements = COALESCE($14::jsonb, requirements),
          updated_at = NOW()
      WHERE id = $15
      RETURNING *
    `,
    [
      patch.title ?? null,
      patch.summary ?? null,
      patch.description ?? null,
      patch.status ?? null,
      patch.deadline ?? null,
      patch.coverMediaId ?? null,
      patch.coverImageUrl ?? null,
      patch.lessons !== undefined ? JSON.stringify(patch.lessons) : null,
      patch.category ?? null,
      patch.location ?? null,
      patch.mode ?? null,
      patch.eligibility !== undefined ? JSON.stringify(patch.eligibility) : null,
      patch.benefits !== undefined ? JSON.stringify(patch.benefits) : null,
      patch.requirements !== undefined ? JSON.stringify(patch.requirements) : null,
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

export async function deleteOpportunity(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  opportunityId: string
) {
  const { query } = getDeps();
  const existing = await query<{ id: string; program_id: string; title: string }>(
    "SELECT id, program_id, title FROM opportunities WHERE id = $1",
    [opportunityId]
  );
  const opp = existing.rows[0];
  if (!opp) throw new NotFoundError("Opportunity not found");
  assertProgramAccess(user, scope, opp.program_id);

  await query("DELETE FROM opportunities WHERE id = $1", [opp.id]);

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'opportunity_deleted', 'opportunities', $2, $3, 'success')
    `,
    [user.id, opp.id, `Deleted course/opportunity: ${opp.title}`]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", `program:${opp.program_id}`, "role:admin"],
    entity: "opportunities",
    scope: "public",
    ids: [opp.id],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });

  return { deleted: true, id: opp.id };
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

export async function getCoordinatorDashboard(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const { query } = getDeps();

  // 1. Resolve assigned programs (or all programs for admin/super_admin/all scope)
  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  const programsRes = isAllScope
    ? await query(
        `SELECT id, slug, name, short_name AS "shortName", audience, description, mission, status, created_at AS "createdAt"
         FROM programs ORDER BY name ASC`
      )
    : user.assignedProgramIds.length > 0
      ? await query(
          `SELECT id, slug, name, short_name AS "shortName", audience, description, mission, status, created_at AS "createdAt"
           FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC`,
          [user.assignedProgramIds]
        )
      : { rows: [] };

  const programs = programsRes.rows as Array<{
    id: string;
    slug: string;
    name: string;
    shortName: string;
    audience: string;
    description: string;
    mission: string;
    status: string;
    createdAt: string;
  }>;

  const programIds = programs.map((p) => p.id);

  if (programIds.length === 0) {
    return {
      programs: [],
      activities: [],
      cohorts: [],
      opportunities: [],
      applications: [],
      pendingQueue: [],
      statusBreakdown: [],
      upcomingSessions: [],
      mentors: [],
      events: [],
      announcements: [],
      recentActivity: [],
      stats: {
        totalPrograms: 0,
        totalActivities: 0,
        totalCohorts: 0,
        activeCohorts: 0,
        totalCourses: 0,
        openCourses: 0,
        totalApplications: 0,
        pendingReviews: 0,
        shortlistedCount: 0,
        acceptedCount: 0,
        enrolledCount: 0,
        totalParticipants: 0,
        avgProgressPct: 0,
        upcomingSessionsCount: 0,
        totalSessionsCount: 0,
        attendanceRatePct: 0,
        assignedMentorsCount: 0,
        upcomingEventsCount: 0,
        totalEventRsvps: 0,
        announcementsCount: 0,
      },
    };
  }

  // Batch 1 (5 parallel queries — safe for Neon pool)
  const [activitiesRes, cohortsRes, opportunitiesRes, applicationsRes, eventsRes] =
    await Promise.all([
      query(
        `SELECT id, program_id AS "programId", name, description, status, planned_year AS "plannedYear", type
         FROM program_activities
         WHERE program_id = ANY($1::uuid[])
         ORDER BY name ASC`,
        [programIds]
      ),
      query(
        `SELECT c.id, c.activity_id AS "activityId", pa.program_id AS "programId",
                pa.name AS "activityName", c.name, c.start_date AS "startDate",
                c.end_date AS "endDate", c.location, c.capacity, c.status,
                COUNT(DISTINCT e.id)::int AS "enrolledCount",
                COUNT(DISTINCT cm.mentor_id)::int AS "mentorCount"
         FROM cohorts c
         JOIN program_activities pa ON pa.id = c.activity_id
         LEFT JOIN enrollments e ON e.cohort_id = c.id
         LEFT JOIN cohort_mentors cm ON cm.cohort_id = c.id
         WHERE pa.program_id = ANY($1::uuid[])
         GROUP BY c.id, pa.program_id, pa.name
         ORDER BY c.start_date DESC`,
        [programIds]
      ),
      query(
        `SELECT o.id, o.slug, o.title, o.program_id AS "programId", o.activity_id AS "activityId",
                p.name AS "programName", p.short_name AS "programShortName", p.slug AS "programSlug",
                pa.name AS "activityName", o.category, o.summary, o.description,
                o.eligibility, o.benefits, o.requirements,
                o.age_min AS "ageMin", o.age_max AS "ageMax", o.gender_focus AS "genderFocus",
                o.location, o.mode, o.opens_at AS "opensAt", o.deadline, o.start_date AS "startDate",
                o.status, o.cover_media_id AS "coverMediaId",
                o.cover_image_url AS "coverImageUrl", o.lessons, o.created_at AS "createdAt",
                COUNT(a.id)::int AS "applicationCount"
         FROM opportunities o
         JOIN programs p ON p.id = o.program_id
         LEFT JOIN program_activities pa ON pa.id = o.activity_id
         LEFT JOIN applications a ON a.opportunity_id = o.id
         WHERE o.program_id = ANY($1::uuid[])
         GROUP BY o.id, p.name, p.short_name, p.slug, pa.name
         ORDER BY o.created_at DESC`,
        [programIds]
      ),
      query(
        `SELECT a.id, a.reference, a.applicant_id AS "applicantId",
                u.first_name || ' ' || u.last_name AS "applicantName",
                u.email AS "applicantEmail",
                a.opportunity_id AS "opportunityId", o.title AS "opportunityTitle",
                a.program_id AS "programId", p.short_name AS "programShortName",
                a.status, a.submitted_at AS "submittedAt", a.created_at AS "createdAt"
         FROM applications a
         JOIN users u ON u.id = a.applicant_id
         JOIN opportunities o ON o.id = a.opportunity_id
         JOIN programs p ON p.id = a.program_id
         WHERE a.program_id = ANY($1::uuid[])
         ORDER BY COALESCE(a.submitted_at, a.created_at) DESC
         LIMIT 200`,
        [programIds]
      ),
      query(
        `SELECT e.id, e.slug, e.title, e.category, e.date, e.start_time AS "startTime",
                e.end_time AS "endTime", e.location, e.mode, e.capacity, e.status,
                e.program_id AS "programId",
                COUNT(er.id)::int AS "rsvpCount"
         FROM events e
         LEFT JOIN event_registrations er ON er.event_id = e.id
         WHERE e.program_id IS NULL OR e.program_id = ANY($1::uuid[])
         GROUP BY e.id
         ORDER BY e.date ASC
         LIMIT 50`,
        [programIds]
      ),
    ]);

  const cohorts = cohortsRes.rows as Array<{
    id: string;
    status: string;
    enrolledCount: number;
    capacity: number;
  }>;
  const cohortIds = cohorts.map((c) => c.id);

  // Batch 2 (5 parallel queries — enrollments/attendance/sessions/mentors/announcements & audit)
  const [enrollmentStatsRes, sessionsRes, attendanceRes, mentorsRes, announcementsAuditRes] =
    await Promise.all([
      cohortIds.length > 0
        ? query<{ total: number; avgProgress: number | null }>(
            `SELECT COUNT(DISTINCT participant_id)::int AS total,
                    COALESCE(ROUND(AVG(progress_percent))::int, 0) AS "avgProgress"
             FROM enrollments
             WHERE cohort_id = ANY($1::uuid[])`,
            [cohortIds]
          )
        : Promise.resolve({ rows: [{ total: 0, avgProgress: 0 }] }),
      cohortIds.length > 0
        ? query(
            `SELECT ts.id, ts.cohort_id AS "cohortId", c.name AS "cohortName",
                    ts.title, ts.date, ts.start_time AS "startTime", ts.end_time AS "endTime",
                    ts.location, ts.meeting_link AS "meetingLink", ts.status,
                    u.first_name || ' ' || u.last_name AS "trainerName"
             FROM training_sessions ts
             JOIN cohorts c ON c.id = ts.cohort_id
             LEFT JOIN users u ON u.id = ts.trainer_id
             WHERE ts.cohort_id = ANY($1::uuid[])
             ORDER BY ts.date ASC, ts.start_time ASC
             LIMIT 100`,
            [cohortIds]
          )
        : Promise.resolve({ rows: [] }),
      cohortIds.length > 0
        ? query<{ total: number; present: number }>(
            `SELECT COUNT(ar.id)::int AS total,
                    COUNT(ar.id) FILTER (WHERE ar.status IN ('present', 'late'))::int AS present
             FROM attendance_records ar
             JOIN training_sessions ts ON ts.id = ar.session_id
             WHERE ts.cohort_id = ANY($1::uuid[])`,
            [cohortIds]
          )
        : Promise.resolve({ rows: [{ total: 0, present: 0 }] }),
      cohortIds.length > 0
        ? query(
            `SELECT DISTINCT u.id, u.first_name AS "firstName", u.last_name AS "lastName",
                    u.email, u.status
             FROM cohort_mentors cm
             JOIN users u ON u.id = cm.mentor_id
             WHERE cm.cohort_id = ANY($1::uuid[])
             ORDER BY u.first_name ASC`,
            [cohortIds]
          )
        : Promise.resolve({ rows: [] }),
      Promise.all([
        query(
          `SELECT a.id, a.title, a.body, a.audience, a.published_at AS "publishedAt",
                  u.first_name || ' ' || u.last_name AS "authorName"
           FROM announcements a
           LEFT JOIN users u ON u.id = a.author_id
           WHERE a.program_id = ANY($1::uuid[])
              OR a.audience = 'all_participants'
           ORDER BY a.published_at DESC
           LIMIT 20`,
          [programIds]
        ),
        query(
          `SELECT id, action, module, description, status, created_at AS "timestamp"
           FROM audit_logs
           WHERE user_id = $1 OR module IN ('programs', 'opportunities', 'applications', 'learning', 'events')
           ORDER BY created_at DESC
           LIMIT 15`,
          [user.id]
        ),
      ]),
    ]);

  const applications = applicationsRes.rows as Array<{
    id: string;
    reference: string;
    applicantId: string;
    applicantName: string;
    applicantEmail: string;
    opportunityId: string;
    opportunityTitle: string;
    programId: string;
    programShortName: string;
    status: string;
    submittedAt: string | null;
    createdAt: string;
  }>;

  const opportunities = opportunitiesRes.rows as Array<{
    id: string;
    status: string;
    [key: string]: unknown;
  }>;

  const sessions = sessionsRes.rows as Array<{
    id: string;
    status: string;
    date: string;
    [key: string]: unknown;
  }>;

  const events = eventsRes.rows as Array<{
    id: string;
    status: string;
    rsvpCount: number;
    [key: string]: unknown;
  }>;

  const [announcementsRes, auditRes] = announcementsAuditRes;

  const statusOrder = [
    { key: "submitted", label: "Submitted" },
    { key: "under_review", label: "Under Review" },
    { key: "shortlisted", label: "Shortlisted" },
    { key: "interview_scheduled", label: "Interview" },
    { key: "accepted", label: "Accepted" },
    { key: "enrolled", label: "Enrolled" },
    { key: "waitlisted", label: "Waitlisted" },
    { key: "rejected", label: "Rejected" },
  ];

  const statusBreakdown = statusOrder.map(({ key, label }) => ({
    key,
    status: label,
    count: applications.filter((a) => a.status === key).length,
  }));

  const pendingQueue = applications.filter(
    (a) => a.status === "submitted" || a.status === "under_review"
  );

  const upcomingSessions = sessions.filter((s) => s.status === "scheduled");
  const attRow = attendanceRes.rows[0] ?? { total: 0, present: 0 };
  const attendanceRatePct =
    attRow.total > 0 ? Math.round((attRow.present / attRow.total) * 100) : 0;

  const enrRow = enrollmentStatsRes.rows[0] ?? { total: 0, avgProgress: 0 };

  return {
    programs,
    activities: activitiesRes.rows,
    cohorts,
    opportunities,
    applications,
    pendingQueue,
    statusBreakdown,
    upcomingSessions: upcomingSessions.slice(0, 10),
    mentors: mentorsRes.rows,
    events,
    announcements: announcementsRes.rows,
    recentActivity: auditRes.rows,
    stats: {
      totalPrograms: programs.length,
      totalActivities: activitiesRes.rows.length,
      totalCohorts: cohorts.length,
      activeCohorts: cohorts.filter((c) => c.status !== "completed").length,
      totalCourses: opportunities.length,
      openCourses: opportunities.filter(
        (o) => o.status === "open" || o.status === "closing_soon"
      ).length,
      totalApplications: applications.length,
      pendingReviews: pendingQueue.length,
      shortlistedCount: applications.filter((a) => a.status === "shortlisted").length,
      acceptedCount: applications.filter((a) => a.status === "accepted").length,
      enrolledCount: applications.filter((a) => a.status === "enrolled").length,
      totalParticipants: Number(enrRow.total ?? 0),
      avgProgressPct: Number(enrRow.avgProgress ?? 0),
      upcomingSessionsCount: upcomingSessions.length,
      totalSessionsCount: sessions.length,
      attendanceRatePct,
      assignedMentorsCount: mentorsRes.rows.length,
      upcomingEventsCount: events.filter((e) => e.status === "upcoming").length,
      totalEventRsvps: events.reduce((acc, e) => acc + Number(e.rsvpCount ?? 0), 0),
      announcementsCount: announcementsRes.rows.length,
    },
  };
}
