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
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { hashPassword } from "../utils/password.js";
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

export async function getCoordinatorOverview(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const cacheKey = `coordinator:overview:${user.id}:${scope ?? "assigned"}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  // 1. Resolve scoped programs
  const programsRes = isAllScope
    ? await query<{
        id: string;
        slug: string;
        name: string;
        short_name: string;
        audience: string;
        status: string;
      }>(
        "SELECT id, slug, name, short_name, audience, status FROM programs ORDER BY name ASC"
      )
    : user.assignedProgramIds.length > 0
      ? await query<{
          id: string;
          slug: string;
          name: string;
          short_name: string;
          audience: string;
          status: string;
        }>(
          "SELECT id, slug, name, short_name, audience, status FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
          [user.assignedProgramIds]
        )
      : { rows: [] };

  const programIds = programsRes.rows.map((p) => p.id);

  // If a coordinator has no assigned programs yet, return clean zeroed real structure
  if (programIds.length === 0) {
    return {
      coordinator: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      programs: [],
      activities: [],
      stats: {
        assignedProgramsCount: 0,
        activitiesCount: 0,
        activeActivitiesCount: 0,
        totalCohorts: 0,
        activeCohorts: 0,
        upcomingCohorts: 0,
        completedCohorts: 0,
        totalOpportunities: 0,
        openOpportunities: 0,
        totalApplications: 0,
        pendingReviews: 0,
        infoRequiredCount: 0,
        acceptedCount: 0,
        enrolledApplicationsCount: 0,
        waitlistedCount: 0,
        rejectedCount: 0,
        totalParticipants: 0,
        activeParticipants: 0,
        completedParticipants: 0,
        averageProgressPercent: 0,
        assignedMentorsCount: 0,
        totalSessions: 0,
        upcomingSessionsCount: 0,
        completedSessionsCount: 0,
        attendanceTotalRecords: 0,
        attendancePresentCount: 0,
        attendanceRatePercent: 0,
        totalEvents: 0,
        upcomingEventsCount: 0,
        totalEventRsvps: 0,
        announcementsCount: 0,
        unreadNotificationsCount: 0,
      },
      applicationsByStatus: [],
      pendingApplications: [],
      cohorts: [],
      opportunities: [],
      upcomingSessions: [],
      upcomingEvents: [],
      recentActivity: [],
      generatedAt: new Date().toISOString(),
    };
  }

  // Batch 1 (6 parallel queries — safely below Neon WAN pool limit of 8)
  const [
    activitiesRes,
    cohortsRes,
    opportunitiesRes,
    appStatusRes,
    pendingAppsRes,
    enrollmentsRes,
  ] = await Promise.all([
    query<{
      id: string;
      program_id: string;
      name: string;
      status: string;
      planned_year: number | null;
      type: string;
    }>(
      `
        SELECT id, program_id, name, status, planned_year, type
        FROM program_activities
        WHERE program_id = ANY($1::uuid[])
        ORDER BY name ASC
      `,
      [programIds]
    ),
    query<{
      id: string;
      name: string;
      status: string;
      start_date: string;
      end_date: string;
      location: string;
      capacity: number;
      activity_id: string;
      activity_name: string;
      program_id: string;
      program_name: string;
      enrolled_count: number;
      mentor_count: number;
    }>(
      `
        SELECT
          c.id, c.name, c.status, c.start_date, c.end_date, c.location, c.capacity,
          pa.id AS activity_id, pa.name AS activity_name,
          p.id AS program_id, p.name AS program_name,
          COALESCE((SELECT COUNT(*)::int FROM enrollments e WHERE e.cohort_id = c.id), 0) AS enrolled_count,
          COALESCE((SELECT COUNT(*)::int FROM cohort_mentors cm WHERE cm.cohort_id = c.id), 0) AS mentor_count
        FROM cohorts c
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        INNER JOIN programs p ON p.id = pa.program_id
        WHERE pa.program_id = ANY($1::uuid[])
        ORDER BY c.start_date DESC
      `,
      [programIds]
    ),
    query<{
      id: string;
      slug: string;
      title: string;
      category: string;
      status: string;
      deadline: string | null;
      program_id: string;
      program_name: string;
      application_count: number;
    }>(
      `
        SELECT
          o.id, o.slug, o.title, o.category, o.status, o.deadline,
          o.program_id, p.name AS program_name,
          COALESCE((SELECT COUNT(*)::int FROM applications a WHERE a.opportunity_id = o.id), 0) AS application_count
        FROM opportunities o
        INNER JOIN programs p ON p.id = o.program_id
        WHERE o.program_id = ANY($1::uuid[])
        ORDER BY o.updated_at DESC
        LIMIT 20
      `,
      [programIds]
    ),
    query<{ status: string; count: number }>(
      `
        SELECT status::text AS status, COUNT(*)::int AS count
        FROM applications
        WHERE program_id = ANY($1::uuid[])
        GROUP BY status
      `,
      [programIds]
    ),
    query<{
      id: string;
      reference: string;
      status: string;
      recommendation: string | null;
      submitted_at: string | null;
      updated_at: string;
      applicant_name: string;
      applicant_email: string;
      opportunity_title: string;
      program_name: string;
    }>(
      `
        SELECT
          a.id, a.reference, a.status::text AS status, a.recommendation::text AS recommendation,
          a.submitted_at, a.updated_at,
          CONCAT(u.first_name, ' ', u.last_name) AS applicant_name,
          u.email AS applicant_email,
          o.title AS opportunity_title,
          p.name AS program_name
        FROM applications a
        INNER JOIN users u ON u.id = a.applicant_id
        INNER JOIN opportunities o ON o.id = a.opportunity_id
        INNER JOIN programs p ON p.id = a.program_id
        WHERE a.program_id = ANY($1::uuid[])
          AND a.status IN ('submitted', 'under_review', 'information_required')
        ORDER BY a.updated_at DESC
        LIMIT 8
      `,
      [programIds]
    ),
    query<{
      total: number;
      active: number;
      completed: number;
      avg_progress: number | null;
    }>(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE e.status = 'active')::int AS active,
          COUNT(*) FILTER (WHERE e.status = 'completed')::int AS completed,
          COALESCE(ROUND(AVG(e.progress_percent))::int, 0) AS avg_progress
        FROM enrollments e
        INNER JOIN cohorts c ON c.id = e.cohort_id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        WHERE pa.program_id = ANY($1::uuid[])
      `,
      [programIds]
    ),
  ]);

  // Batch 2 (6 parallel queries)
  const [
    mentorsRes,
    sessionsRes,
    attendanceRes,
    eventsRes,
    announcementsAndNotifsRes,
    auditRes,
  ] = await Promise.all([
    query<{ count: number }>(
      `
        SELECT COUNT(DISTINCT cm.mentor_id)::int AS count
        FROM cohort_mentors cm
        INNER JOIN cohorts c ON c.id = cm.cohort_id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        WHERE pa.program_id = ANY($1::uuid[])
      `,
      [programIds]
    ),
    query<{
      id: string;
      title: string;
      date: string;
      start_time: string;
      end_time: string;
      location: string | null;
      status: string;
      cohort_name: string;
      trainer_name: string;
    }>(
      `
        SELECT
          ts.id, ts.title, ts.date::text AS date, ts.start_time, ts.end_time,
          ts.location, ts.status::text AS status,
          c.name AS cohort_name,
          CONCAT(u.first_name, ' ', u.last_name) AS trainer_name
        FROM training_sessions ts
        INNER JOIN cohorts c ON c.id = ts.cohort_id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        INNER JOIN users u ON u.id = ts.trainer_id
        WHERE pa.program_id = ANY($1::uuid[])
        ORDER BY ts.date ASC, ts.start_time ASC
      `,
      [programIds]
    ),
    query<{ total: number; present: number }>(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE ar.status IN ('present', 'late'))::int AS present
        FROM attendance_records ar
        INNER JOIN training_sessions ts ON ts.id = ar.session_id
        INNER JOIN cohorts c ON c.id = ts.cohort_id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        WHERE pa.program_id = ANY($1::uuid[])
      `,
      [programIds]
    ),
    query<{
      id: string;
      slug: string;
      title: string;
      category: string;
      date: string;
      start_time: string;
      end_time: string;
      location: string;
      mode: string;
      capacity: number | null;
      status: string;
      rsvp_count: number;
    }>(
      `
        SELECT
          e.id, e.slug, e.title, e.category, e.date::text AS date,
          e.start_time, e.end_time, e.location, e.mode::text AS mode,
          e.capacity, e.status::text AS status,
          COALESCE((SELECT COUNT(*)::int FROM event_registrations er WHERE er.event_id = e.id), 0) AS rsvp_count
        FROM events e
        WHERE e.program_id = ANY($1::uuid[])
        ORDER BY e.date ASC
        LIMIT 20
      `,
      [programIds]
    ),
    query<{ announcements_count: number; unread_notifications: number }>(
      `
        SELECT
          (SELECT COUNT(*)::int FROM announcements WHERE program_id = ANY($1::uuid[])) AS announcements_count,
          (SELECT COUNT(*)::int FROM notifications WHERE user_id = $2 AND read_at IS NULL) AS unread_notifications
      `,
      [programIds, user.id]
    ),
    query<{
      id: string;
      module: string;
      action: string;
      description: string;
      status: string;
      created_at: string;
    }>(
      `
        SELECT id, module, action, description, status::text AS status, created_at
        FROM audit_logs
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 8
      `,
      [user.id]
    ),
  ]);

  const statusCountMap = new Map<string, number>();
  for (const row of appStatusRes.rows) {
    statusCountMap.set(row.status, Number(row.count));
  }

  const orderedStatuses = [
    "submitted",
    "under_review",
    "information_required",
    "accepted",
    "waitlisted",
    "enrolled",
    "rejected",
  ];
  const applicationsByStatus = orderedStatuses.map((status) => ({
    status: status.replace(/_/g, " "),
    rawStatus: status,
    count: statusCountMap.get(status) ?? 0,
  }));

  const totalApplications = Array.from(statusCountMap.values()).reduce(
    (sum, n) => sum + n,
    0
  );
  const pendingReviews =
    (statusCountMap.get("submitted") ?? 0) +
    (statusCountMap.get("under_review") ?? 0);

  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingSessions = sessionsRes.rows.filter(
    (s) => s.date >= todayIso && s.status !== "cancelled"
  );
  const completedSessionsCount = sessionsRes.rows.filter(
    (s) => s.status === "completed"
  ).length;

  const attendanceTotal = attendanceRes.rows[0]?.total ?? 0;
  const attendancePresent = attendanceRes.rows[0]?.present ?? 0;
  const attendanceRatePercent =
    attendanceTotal > 0
      ? Math.round((attendancePresent / attendanceTotal) * 100)
      : 0;

  const upcomingEvents = eventsRes.rows.filter(
    (e) => e.date >= todayIso && e.status !== "cancelled"
  );
  const totalEventRsvps = eventsRes.rows.reduce(
    (sum, e) => sum + Number(e.rsvp_count ?? 0),
    0
  );

  const enr = enrollmentsRes.rows[0] ?? {
    total: 0,
    active: 0,
    completed: 0,
    avg_progress: 0,
  };

  const result = {
    coordinator: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    programs: programsRes.rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      shortName: p.short_name,
      audience: p.audience,
      status: p.status,
      activitiesCount: activitiesRes.rows.filter((a) => a.program_id === p.id).length,
      cohortsCount: cohortsRes.rows.filter((c) => c.program_id === p.id).length,
      opportunitiesCount: opportunitiesRes.rows.filter((o) => o.program_id === p.id).length,
    })),
    activities: activitiesRes.rows.map((a) => ({
      id: a.id,
      programId: a.program_id,
      name: a.name,
      status: a.status,
      plannedYear: a.planned_year,
      type: a.type,
    })),
    stats: {
      assignedProgramsCount: programsRes.rows.length,
      activitiesCount: activitiesRes.rows.length,
      activeActivitiesCount: activitiesRes.rows.filter((a) => a.status === "active").length,
      totalCohorts: cohortsRes.rows.length,
      activeCohorts: cohortsRes.rows.filter(
        (c) => c.status === "in_progress" || c.status === "active"
      ).length,
      upcomingCohorts: cohortsRes.rows.filter((c) => c.status === "upcoming").length,
      completedCohorts: cohortsRes.rows.filter((c) => c.status === "completed").length,
      totalOpportunities: opportunitiesRes.rows.length,
      openOpportunities: opportunitiesRes.rows.filter((o) => o.status === "open").length,
      totalApplications,
      pendingReviews,
      infoRequiredCount: statusCountMap.get("information_required") ?? 0,
      acceptedCount: statusCountMap.get("accepted") ?? 0,
      enrolledApplicationsCount: statusCountMap.get("enrolled") ?? 0,
      waitlistedCount: statusCountMap.get("waitlisted") ?? 0,
      rejectedCount: statusCountMap.get("rejected") ?? 0,
      totalParticipants: Number(enr.total),
      activeParticipants: Number(enr.active),
      completedParticipants: Number(enr.completed),
      averageProgressPercent: Number(enr.avg_progress ?? 0),
      assignedMentorsCount: Number(mentorsRes.rows[0]?.count ?? 0),
      totalSessions: sessionsRes.rows.length,
      upcomingSessionsCount: upcomingSessions.length,
      completedSessionsCount,
      attendanceTotalRecords: attendanceTotal,
      attendancePresentCount: attendancePresent,
      attendanceRatePercent,
      totalEvents: eventsRes.rows.length,
      upcomingEventsCount: upcomingEvents.length,
      totalEventRsvps,
      announcementsCount: Number(announcementsAndNotifsRes.rows[0]?.announcements_count ?? 0),
      unreadNotificationsCount: Number(announcementsAndNotifsRes.rows[0]?.unread_notifications ?? 0),
    },
    applicationsByStatus,
    pendingApplications: pendingAppsRes.rows.map((a) => ({
      id: a.id,
      reference: a.reference,
      status: a.status,
      recommendation: a.recommendation,
      submittedAt: a.submitted_at,
      updatedAt: a.updated_at,
      applicantName: a.applicant_name,
      applicantEmail: a.applicant_email,
      opportunityTitle: a.opportunity_title,
      programName: a.program_name,
    })),
    cohorts: cohortsRes.rows.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      startDate: c.start_date,
      endDate: c.end_date,
      location: c.location,
      capacity: Number(c.capacity),
      enrolledCount: Number(c.enrolled_count),
      mentorCount: Number(c.mentor_count),
      activityName: c.activity_name,
      programName: c.program_name,
    })),
    opportunities: opportunitiesRes.rows.map((o) => ({
      id: o.id,
      slug: o.slug,
      title: o.title,
      category: o.category,
      status: o.status,
      deadline: o.deadline,
      programName: o.program_name,
      applicationCount: Number(o.application_count),
    })),
    upcomingSessions: upcomingSessions.slice(0, 6).map((s) => ({
      id: s.id,
      title: s.title,
      date: s.date,
      startTime: s.start_time,
      endTime: s.end_time,
      location: s.location,
      status: s.status,
      cohortName: s.cohort_name,
      trainerName: s.trainer_name,
    })),
    upcomingEvents: upcomingEvents.slice(0, 6).map((e) => ({
      id: e.id,
      slug: e.slug,
      title: e.title,
      category: e.category,
      date: e.date,
      startTime: e.start_time,
      endTime: e.end_time,
      location: e.location,
      mode: e.mode,
      capacity: e.capacity,
      status: e.status,
      rsvpCount: Number(e.rsvp_count),
    })),
    recentActivity: auditRes.rows.map((l) => ({
      id: l.id,
      module: l.module,
      action: l.action,
      description: l.description,
      status: l.status,
      timestamp: l.created_at,
    })),
    generatedAt: new Date().toISOString(),
  };

  cacheService.set(cacheKey, result, 20);
  return result;
}

export async function listCoordinatorMentors(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const cacheKey = `coordinator:mentors:${user.id}:${scope ?? "assigned"}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  const programsRes = isAllScope
    ? await query<{ id: string; name: string }>(
        "SELECT id, name FROM programs ORDER BY name ASC"
      )
    : user.assignedProgramIds.length > 0
      ? await query<{ id: string; name: string }>(
          "SELECT id, name FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
          [user.assignedProgramIds]
        )
      : { rows: [] };

  const programIds = programsRes.rows.map((p) => p.id);

  const [mentorsRes, cohortsRes, assignmentsRes, sessionsRes] = await Promise.all([
    query<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string | null;
      country: string | null;
      status: string;
      created_at: string;
    }>(
      programIds.length > 0 && !isAllScope
        ? `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.country, u.status::text AS status, u.created_at
           FROM users u
           WHERE u.role = 'mentor'
             AND (
               EXISTS (
                 SELECT 1 FROM cohort_mentors cm
                 INNER JOIN cohorts c ON c.id = cm.cohort_id
                 INNER JOIN program_activities pa ON pa.id = c.activity_id
                 WHERE cm.mentor_id = u.id AND pa.program_id = ANY($1::uuid[])
               )
               OR NOT EXISTS (
                 SELECT 1 FROM cohort_mentors cm WHERE cm.mentor_id = u.id
               )
             )
           ORDER BY u.first_name ASC, u.last_name ASC`
        : `SELECT id, first_name, last_name, email, phone, country, status::text AS status, created_at
           FROM users
           WHERE role = 'mentor'
           ORDER BY first_name ASC, last_name ASC`,
      programIds.length > 0 && !isAllScope ? [programIds] : undefined
    ),
    programIds.length > 0
      ? query<{
          id: string;
          name: string;
          status: string;
          location: string;
          capacity: number;
          program_id: string;
          program_name: string;
          activity_name: string;
          enrolled_count: number;
        }>(
          `SELECT
             c.id, c.name, c.status::text AS status, c.location, c.capacity,
             p.id AS program_id, p.name AS program_name, pa.name AS activity_name,
             COALESCE((SELECT COUNT(*)::int FROM enrollments e WHERE e.cohort_id = c.id), 0) AS enrolled_count
           FROM cohorts c
           INNER JOIN program_activities pa ON pa.id = c.activity_id
           INNER JOIN programs p ON p.id = pa.program_id
           WHERE pa.program_id = ANY($1::uuid[])
           ORDER BY c.start_date DESC`,
          [programIds]
        )
      : Promise.resolve({ rows: [] }),
    programIds.length > 0
      ? query<{ cohort_id: string; mentor_id: string; assigned_at: string }>(
          `SELECT cm.cohort_id, cm.mentor_id, cm.assigned_at
           FROM cohort_mentors cm
           INNER JOIN cohorts c ON c.id = cm.cohort_id
           INNER JOIN program_activities pa ON pa.id = c.activity_id
           WHERE pa.program_id = ANY($1::uuid[])`,
          [programIds]
        )
      : Promise.resolve({ rows: [] }),
    programIds.length > 0
      ? query<{ trainer_id: string; count: number }>(
          `SELECT ts.trainer_id, COUNT(*)::int AS count
           FROM training_sessions ts
           INNER JOIN cohorts c ON c.id = ts.cohort_id
           INNER JOIN program_activities pa ON pa.id = c.activity_id
           WHERE pa.program_id = ANY($1::uuid[])
           GROUP BY ts.trainer_id`,
          [programIds]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const cohortMap = new Map(cohortsRes.rows.map((c) => [c.id, c]));
  const sessionCountByMentor = new Map(
    sessionsRes.rows.map((r) => [r.trainer_id, Number(r.count)])
  );

  const mentors = mentorsRes.rows.map((m) => {
    const myAssignments = assignmentsRes.rows.filter((a) => a.mentor_id === m.id);
    const assignedCohorts = myAssignments
      .map((a) => cohortMap.get(a.cohort_id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        programName: c.program_name,
        activityName: c.activity_name,
        enrolledCount: Number(c.enrolled_count),
        capacity: Number(c.capacity),
      }));

    const participantLoad = assignedCohorts.reduce(
      (sum, c) => sum + c.enrolledCount,
      0
    );

    return {
      id: m.id,
      firstName: m.first_name,
      lastName: m.last_name,
      email: m.email,
      phone: m.phone ?? "",
      country: m.country ?? "Rwanda",
      status: m.status,
      createdAt: m.created_at,
      assignedCohorts,
      participantLoad,
      sessionsCount: sessionCountByMentor.get(m.id) ?? 0,
    };
  });

  const assignedMentorsCount = mentors.filter(
    (m) => m.assignedCohorts.length > 0
  ).length;
  const totalParticipantsCovered = cohortsRes.rows
    .filter((c) => assignmentsRes.rows.some((a) => a.cohort_id === c.id))
    .reduce((sum, c) => sum + Number(c.enrolled_count), 0);

  const result = {
    programs: programsRes.rows,
    stats: {
      totalMentors: mentors.length,
      assignedMentors: assignedMentorsCount,
      unassignedMentors: mentors.length - assignedMentorsCount,
      totalCohorts: cohortsRes.rows.length,
      totalParticipantsCovered,
    },
    cohorts: cohortsRes.rows.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      location: c.location,
      capacity: Number(c.capacity),
      enrolledCount: Number(c.enrolled_count),
      programName: c.program_name,
      activityName: c.activity_name,
    })),
    mentors,
  };

  cacheService.set(cacheKey, result, 20);
  return result;
}

export async function createCoordinatorMentor(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    country?: string;
    password: string;
    cohortId?: string;
  }
) {
  const { query, transaction } = getDeps();
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await query("SELECT id FROM users WHERE LOWER(email) = $1", [
    normalizedEmail,
  ]);
  if (existing.rows.length > 0) {
    throw new ConflictError("An account with this email already exists");
  }

  let cohortProgramId: string | null = null;
  if (input.cohortId) {
    const cohRes = await query<{ program_id: string }>(
      `SELECT pa.program_id
       FROM cohorts c
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE c.id = $1`,
      [input.cohortId]
    );
    if (!cohRes.rows[0]) throw new NotFoundError("Cohort not found");
    cohortProgramId = cohRes.rows[0].program_id;
    assertProgramAccess(user, scope, cohortProgramId);
  }

  const passwordHash = await hashPassword(input.password);

  const created = await transaction(async (tx) => {
    const uRes = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
    }>(
      `INSERT INTO users (
         first_name, last_name, email, phone, country, role, status, password_hash
       )
       VALUES ($1, $2, $3, $4, $5, 'mentor', 'active', $6)
       RETURNING id, first_name, last_name, email`,
      [
        input.firstName.trim(),
        input.lastName.trim(),
        normalizedEmail,
        input.phone?.trim() || null,
        input.country?.trim() || "Rwanda",
        passwordHash,
      ]
    );
    const mentor = uRes.rows[0];
    if (!mentor) {
      throw new Error("Failed to create mentor record");
    }

    if (input.cohortId) {
      await tx.query(
        `INSERT INTO cohort_mentors (cohort_id, mentor_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [input.cohortId, mentor.id]
      );
    }

    await tx.query(
      `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
       VALUES ($1, 'mentor_created', 'programs', $2, $3, 'success')`,
      [user.id, mentor.id, `Created mentor ${mentor.first_name} ${mentor.last_name} (${mentor.email})`]
    );

    return mentor;
  });

  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: [
      "role:coordinator",
      "role:admin",
      "role:super_admin",
      ...(cohortProgramId ? [`program:${cohortProgramId}`] : []),
    ],
    entity: "learning",
    scope: "role",
    ids: [created.id],
  });

  return created;
}

export async function toggleCohortMentorAssignment(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: { cohortId: string; mentorId: string; assign: boolean }
) {
  const { query } = getDeps();

  const cohRes = await query<{ id: string; name: string; program_id: string }>(
    `SELECT c.id, c.name, pa.program_id
     FROM cohorts c
     INNER JOIN program_activities pa ON pa.id = c.activity_id
     WHERE c.id = $1`,
    [input.cohortId]
  );
  const cohort = cohRes.rows[0];
  if (!cohort) throw new NotFoundError("Cohort not found");
  assertProgramAccess(user, scope, cohort.program_id);

  const mentorRes = await query<{ id: string; first_name: string; last_name: string }>(
    "SELECT id, first_name, last_name FROM users WHERE id = $1 AND role = 'mentor'",
    [input.mentorId]
  );
  const mentor = mentorRes.rows[0];
  if (!mentor) throw new NotFoundError("Mentor not found");

  if (input.assign) {
    await query(
      `INSERT INTO cohort_mentors (cohort_id, mentor_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [cohort.id, mentor.id]
    );
  } else {
    await query(
      "DELETE FROM cohort_mentors WHERE cohort_id = $1 AND mentor_id = $2",
      [cohort.id, mentor.id]
    );
  }

  await query(
    `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
     VALUES ($1, $2, 'programs', $3, $4, 'success')`,
    [
      user.id,
      input.assign ? "mentor_assigned" : "mentor_unassigned",
      cohort.id,
      `${input.assign ? "Assigned" : "Unassigned"} mentor ${mentor.first_name} ${mentor.last_name} ${input.assign ? "to" : "from"} ${cohort.name}`,
    ]
  );

  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: [
      `program:${cohort.program_id}`,
      `cohort:${cohort.id}`,
      `user:${mentor.id}`,
      "role:coordinator",
    ],
    entity: "learning",
    scope: "program",
    ids: [cohort.id, mentor.id],
  });

  return {
    cohortId: cohort.id,
    mentorId: mentor.id,
    assigned: input.assign,
  };
}

export async function updateCoordinatorEnrollment(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  enrollmentId: string,
  patch: {
    status?: "active" | "completed" | "withdrawn" | "deferred";
    progressPercent?: number;
  }
) {
  const { query } = getDeps();
  const enrRes = await query<{
    id: string;
    cohort_id: string;
    participant_id: string;
    program_id: string;
  }>(
    `SELECT e.id, e.cohort_id, e.participant_id, pa.program_id
     FROM enrollments e
     INNER JOIN cohorts c ON c.id = e.cohort_id
     INNER JOIN program_activities pa ON pa.id = c.activity_id
     WHERE e.id = $1`,
    [enrollmentId]
  );
  const enr = enrRes.rows[0];
  if (!enr) throw new NotFoundError("Enrollment not found");
  assertProgramAccess(user, scope, enr.program_id);

  const updated = await query<{
    id: string;
    status: string;
    progress_percent: number;
    updated_at: string;
  }>(
    `UPDATE enrollments
     SET status = COALESCE($1, status),
         progress_percent = COALESCE($2, progress_percent),
         updated_at = NOW()
     WHERE id = $3
     RETURNING id, status::text AS status, progress_percent, updated_at`,
    [patch.status ?? null, patch.progressPercent ?? null, enrollmentId]
  );

  await query(
    `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
     VALUES ($1::uuid, 'enrollment_updated', 'learning', $2, $3, 'success')`,
    [
      user.id,
      enrollmentId,
      `Updated enrollment status=${patch.status ?? "unchanged"}, progress=${patch.progressPercent ?? "unchanged"}%`,
    ]
  );

  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: [
      `program:${enr.program_id}`,
      `cohort:${enr.cohort_id}`,
      `user:${enr.participant_id}`,
      "role:coordinator",
    ],
    entity: "learning",
    scope: "cohort",
    ids: [enrollmentId],
  });

  return updated.rows[0];
}

export async function getCoordinatorWorkspace(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined
) {
  const cacheKey = `coordinator:workspace:${user.id}:${scope ?? "assigned"}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  const programsRes = isAllScope
    ? await query<Record<string, unknown>>(
        "SELECT id, slug, name, short_name, audience, description, mission, status::text AS status, manager_id FROM programs ORDER BY name ASC"
      )
    : user.assignedProgramIds.length > 0
      ? await query<Record<string, unknown>>(
          "SELECT id, slug, name, short_name, audience, description, mission, status::text AS status, manager_id FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
          [user.assignedProgramIds]
        )
      : { rows: [] };

  const programIds = programsRes.rows.map((p) => String(p.id));

  if (programIds.length === 0) {
    return {
      assignedProgramIds: [],
      programs: [],
      activities: [],
      cohorts: [],
      opportunities: [],
      applications: [],
      enrollments: [],
      trainingSessions: [],
      attendanceRecords: [],
      events: [],
      eventRegistrations: [],
      announcements: [],
      users: [],
      notifications: [],
      auditLogs: [],
    };
  }

  // Batch 1 (6 parallel queries)
  const [
    activitiesRes,
    cohortsRes,
    cohortMentorsRes,
    enrollmentsRes,
    opportunitiesRes,
    applicationsRes,
  ] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, program_id, name, description, status::text AS status, planned_year, type::text AS type
       FROM program_activities WHERE program_id = ANY($1::uuid[]) ORDER BY name ASC`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT c.id, c.activity_id, c.name, c.start_date, c.end_date, c.location, c.capacity, c.status::text AS status
       FROM cohorts c
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])
       ORDER BY c.start_date DESC`,
      [programIds]
    ),
    query<{ cohort_id: string; mentor_id: string }>(
      `SELECT cm.cohort_id, cm.mentor_id
       FROM cohort_mentors cm
       INNER JOIN cohorts c ON c.id = cm.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT e.id, e.participant_id, e.cohort_id, e.status::text AS status, e.progress_percent, e.created_at
       FROM enrollments e
       INNER JOIN cohorts c ON c.id = e.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])
       ORDER BY e.created_at DESC`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT id, slug, title, program_id, activity_id, category, summary, description,
              eligibility, benefits, requirements, age_min, age_max, deadline,
              status::text AS status, created_at, updated_at
       FROM opportunities
       WHERE program_id = ANY($1::uuid[])
       ORDER BY updated_at DESC`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT id, reference, applicant_id, opportunity_id, program_id, status::text AS status,
              current_step, personal_info, education_info, motivation, experience_info,
              recommendation::text AS recommendation, declaration_accepted,
              submitted_at, created_at, updated_at
       FROM applications
       WHERE program_id = ANY($1::uuid[])
       ORDER BY updated_at DESC
       LIMIT 200`,
      [programIds]
    ),
  ]);

  // Batch 2 (6 parallel queries)
  const [
    sessionsRes,
    attendanceRes,
    eventsRes,
    eventRegsRes,
    announcementsRes,
    usersAndNotifsRes,
  ] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT ts.id, ts.cohort_id, ts.title, ts.date::text AS date, ts.start_time, ts.end_time,
              ts.location, ts.meeting_link, ts.trainer_id, ts.status::text AS status, ts.reschedule_reason
       FROM training_sessions ts
       INNER JOIN cohorts c ON c.id = ts.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])
       ORDER BY ts.date ASC, ts.start_time ASC`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT ar.id, ar.session_id, ar.participant_id, ar.status::text AS status, ar.note, ar.marked_by, ar.updated_at
       FROM attendance_records ar
       INNER JOIN training_sessions ts ON ts.id = ar.session_id
       INNER JOIN cohorts c ON c.id = ts.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT e.id, e.slug, e.title, e.category, e.description, e.date::text AS date,
              e.start_time, e.end_time, e.location, e.mode::text AS mode, e.capacity,
              e.status::text AS status, e.program_id, m.url AS cover_image_url,
              COUNT(r.id)::int AS registrations_count
       FROM events e
       LEFT JOIN media_items m ON m.id = e.cover_media_id
       LEFT JOIN event_registrations r ON r.event_id = e.id
       WHERE e.program_id = ANY($1::uuid[])
       GROUP BY e.id, m.url
       ORDER BY e.date DESC
       LIMIT 100`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT er.id, er.event_id, er.user_id, er.name, er.email, er.phone, er.created_at
       FROM event_registrations er
       INNER JOIN events e ON e.id = er.event_id
       WHERE e.program_id = ANY($1::uuid[])
       ORDER BY er.created_at DESC
       LIMIT 300`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT id, program_id, cohort_id, title, body, author_id, audience::text AS audience, published_at
       FROM announcements
       WHERE program_id = ANY($1::uuid[])
       ORDER BY published_at DESC
       LIMIT 100`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.country, u.date_of_birth::text AS date_of_birth,
              u.role::text AS role, u.status::text AS status, u.created_at
       FROM users u
       WHERE u.id = $1
          OR u.role = 'mentor'
          OR u.id IN (
            SELECT e.participant_id FROM enrollments e
            INNER JOIN cohorts c ON c.id = e.cohort_id
            INNER JOIN program_activities pa ON pa.id = c.activity_id
            WHERE pa.program_id = ANY($2::uuid[])
          )
          OR u.id IN (
            SELECT a.applicant_id FROM applications a WHERE a.program_id = ANY($2::uuid[])
          )
       ORDER BY u.first_name ASC`,
      [user.id, programIds]
    ),
  ]);

  // Batch 3 (2 lightweight queries: notifications + audit logs for this coordinator)
  const [notifsRes, auditRes] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, user_id, title, body, category, read_at, link, created_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [user.id]
    ),
    query<Record<string, unknown>>(
      `SELECT id, user_id, action, module, target_id, description, status::text AS status, created_at
       FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [user.id]
    ),
  ]);

  const mentorsByCohort = new Map<string, string[]>();
  for (const row of cohortMentorsRes.rows) {
    const arr = mentorsByCohort.get(row.cohort_id) ?? [];
    arr.push(row.mentor_id);
    mentorsByCohort.set(row.cohort_id, arr);
  }

  const participantsByCohort = new Map<string, string[]>();
  for (const row of enrollmentsRes.rows) {
    const cid = String(row.cohort_id);
    const arr = participantsByCohort.get(cid) ?? [];
    arr.push(String(row.participant_id));
    participantsByCohort.set(cid, arr);
  }

  const result = {
    assignedProgramIds: programIds,
    programs: programsRes.rows.map((p) => ({
      id: String(p.id),
      slug: String(p.slug),
      name: String(p.name),
      shortName: String(p.short_name),
      audience: String(p.audience),
      description: String(p.description),
      mission: String(p.mission),
      status: String(p.status),
      managerId: p.manager_id ? String(p.manager_id) : undefined,
    })),
    activities: activitiesRes.rows.map((a) => ({
      id: String(a.id),
      programId: String(a.program_id),
      name: String(a.name),
      description: String(a.description),
      status: String(a.status),
      plannedYear: a.planned_year ? Number(a.planned_year) : undefined,
      type: String(a.type),
    })),
    cohorts: cohortsRes.rows.map((c) => {
      const cid = String(c.id);
      return {
        id: cid,
        activityId: String(c.activity_id),
        name: String(c.name),
        startDate: new Date(String(c.start_date)).toISOString().slice(0, 10),
        endDate: new Date(String(c.end_date)).toISOString().slice(0, 10),
        location: String(c.location),
        capacity: Number(c.capacity),
        status: String(c.status),
        mentorIds: mentorsByCohort.get(cid) ?? [],
        participantIds: participantsByCohort.get(cid) ?? [],
      };
    }),
    opportunities: opportunitiesRes.rows.map((o) => ({
      id: String(o.id),
      slug: String(o.slug),
      title: String(o.title),
      programId: String(o.program_id),
      activityId: String(o.activity_id),
      category: String(o.category),
      summary: String(o.summary),
      description: String(o.description),
      eligibility: Array.isArray(o.eligibility) ? o.eligibility : [],
      benefits: Array.isArray(o.benefits) ? o.benefits : [],
      requirements: Array.isArray(o.requirements) ? o.requirements : [],
      ageMin: Number(o.age_min ?? 15),
      ageMax: Number(o.age_max ?? 35),
      deadline: o.deadline ? String(o.deadline) : "",
      status: String(o.status),
      featured: false,
      createdAt: String(o.created_at),
      updatedAt: String(o.updated_at),
    })),
    applications: applicationsRes.rows.map((a) => ({
      id: String(a.id),
      reference: String(a.reference),
      applicantId: String(a.applicant_id),
      opportunityId: String(a.opportunity_id),
      programId: String(a.program_id),
      status: String(a.status),
      currentStep: Number(a.current_step ?? 1),
      personal: (a.personal_info as Record<string, unknown>) ?? {},
      education: (a.education_info as Record<string, unknown>) ?? {},
      motivation: (a.motivation as Record<string, unknown>) ?? {},
      experience: (a.experience_info as Record<string, unknown>) ?? {},
      recommendation: a.recommendation ? String(a.recommendation) : undefined,
      declarationAccepted: Boolean(a.declaration_accepted),
      submittedAt: a.submitted_at ? String(a.submitted_at) : undefined,
      createdAt: String(a.created_at),
      updatedAt: String(a.updated_at),
      reviewNotes: [],
      statusHistory: [],
    })),
    enrollments: enrollmentsRes.rows.map((e) => ({
      id: String(e.id),
      participantId: String(e.participant_id),
      cohortId: String(e.cohort_id),
      status: String(e.status),
      progressPercent: Number(e.progress_percent ?? 0),
      enrolledAt: String(e.created_at),
    })),
    trainingSessions: sessionsRes.rows.map((s) => ({
      id: String(s.id),
      cohortId: String(s.cohort_id),
      title: String(s.title),
      date: String(s.date),
      startTime: String(s.start_time),
      endTime: String(s.end_time),
      location: s.location ? String(s.location) : "",
      meetingLink: s.meeting_link ? String(s.meeting_link) : undefined,
      trainerId: String(s.trainer_id),
      status: String(s.status),
      rescheduleReason: s.reschedule_reason ? String(s.reschedule_reason) : undefined,
    })),
    attendanceRecords: attendanceRes.rows.map((ar) => ({
      id: String(ar.id),
      sessionId: String(ar.session_id),
      participantId: String(ar.participant_id),
      status: String(ar.status),
      note: ar.note ? String(ar.note) : undefined,
      markedBy: String(ar.marked_by),
      updatedAt: String(ar.updated_at),
    })),
    events: eventsRes.rows.map((ev) => ({
      id: String(ev.id),
      slug: String(ev.slug),
      title: String(ev.title),
      category: String(ev.category),
      description: String(ev.description),
      date: String(ev.date),
      startTime: String(ev.start_time),
      endTime: String(ev.end_time),
      location: String(ev.location),
      mode: String(ev.mode),
      capacity: ev.capacity !== null && ev.capacity !== undefined ? Number(ev.capacity) : undefined,
      registrations: Number(ev.registrations_count ?? 0),
      status: String(ev.status),
      programId: ev.program_id ? String(ev.program_id) : undefined,
      coverImage: ev.cover_image_url ? String(ev.cover_image_url) : undefined,
    })),
    eventRegistrations: eventRegsRes.rows.map((er) => ({
      id: String(er.id),
      eventId: String(er.event_id),
      userId: er.user_id ? String(er.user_id) : undefined,
      name: String(er.name),
      email: String(er.email),
      phone: er.phone ? String(er.phone) : undefined,
      createdAt: String(er.created_at),
    })),
    announcements: announcementsRes.rows.map((an) => ({
      id: String(an.id),
      programId: an.program_id ? String(an.program_id) : undefined,
      cohortId: an.cohort_id ? String(an.cohort_id) : undefined,
      title: String(an.title),
      body: String(an.body),
      authorId: String(an.author_id),
      audience: String(an.audience),
      publishedAt: String(an.published_at),
    })),
    users: usersAndNotifsRes.rows.map((u) => ({
      id: String(u.id),
      firstName: String(u.first_name),
      lastName: String(u.last_name),
      email: String(u.email),
      phone: u.phone ? String(u.phone) : "",
      country: u.country ? String(u.country) : "Rwanda",
      dateOfBirth: u.date_of_birth ? String(u.date_of_birth) : "2000-01-01",
      role: String(u.role),
      status: String(u.status),
      emailVerified: String(u.status) !== "pending_verification",
      assignedProgramIds: String(u.id) === user.id ? programIds : [],
      createdAt: String(u.created_at),
    })),
    notifications: notifsRes.rows.map((n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      title: String(n.title),
      body: String(n.body),
      category: String(n.category),
      read: Boolean(n.read_at),
      link: n.link ? String(n.link) : undefined,
      createdAt: String(n.created_at),
    })),
    auditLogs: auditRes.rows.map((l) => ({
      id: String(l.id),
      userId: l.user_id ? String(l.user_id) : "",
      action: String(l.action),
      module: String(l.module),
      targetId: l.target_id ? String(l.target_id) : undefined,
      description: String(l.description),
      status: String(l.status),
      timestamp: String(l.created_at),
    })),
  };

  cacheService.set(cacheKey, result, 20);
  return result;
}
