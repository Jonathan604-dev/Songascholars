// Phase 8: Program Operations service (programs, 2027 launch integrity, cohorts, opportunities, evaluations, KPIs).
import { backendPublicUrl } from "../utils/public-url.js";
import {
  getPool,
  toExecutor,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type {
  AuthenticatedRequestUser,
  PermissionScope,
} from "../types/index.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { hashPassword } from "../utils/password.js";
import { cacheService, invalidateUserSessionCache } from "./cache.service.js";
import {
  buildCourseReview,
  notifyCourseReview,
  writeCourseAudit,
} from "./course-review.service.js";
import { notifyCourseOpened, notifyUsers } from "./notifications.service.js";
import { assertNoRequirementLoop } from "./required-courses.js";
import {
  COURSE_COHORT_ORDER_SQL,
  keepClassCourses,
  QUIZ_IN_PROGRESS,
  canPublishCourses,
  cohortCourseIdSql,
  decideCourseTransition,
  publishStatusForStatusChange,
  publishStatusSql,
  assignmentGuide,
  readCourseReview,
  type CoursePublishStatus,
  type CourseReview,
  type CourseReviewEvent,
} from "./course-rules.js";
import { realtimeService } from "./realtime.service.js";
import { toIsoText } from "../utils/dates.js";

export interface ProgramsServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: ProgramsServiceDeps | null = null;

export function setProgramsServiceDeps(deps: ProgramsServiceDeps | null): void {
  customDeps = deps;
}

export function getDeps(): ProgramsServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(toExecutor(client))),
  };
}

export function assertProgramAccess(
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

/** Managers publish only in programs they are assigned to, whatever their edit scope. */
function assertCanPublishInProgram(user: AuthenticatedRequestUser, programId: string): void {
  if (user.role === "manager" && !user.assignedProgramIds.includes(programId)) {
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
  const { transaction } = getDeps();
  // A manager only sees programs they are assigned to, so the one they create
  // must be theirs from the start.
  const ownedByCreator = user.role === "manager";
  const program = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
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
        ownedByCreator ? user.id : (input.managerId ?? null),
      ]
    );
    const created = res.rows[0];

    if (created && ownedByCreator) {
      await tx.query(
        `
          INSERT INTO program_staff_assignments (user_id, program_id, assignment_role)
          VALUES ($1, $2, 'manager')
          ON CONFLICT (user_id, program_id, assignment_role) DO NOTHING
        `,
        [user.id, created.id]
      );
    }

    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'program_created', 'programs', $2, 'Created program', 'success')
      `,
      [user.id, created?.id ?? null]
    );
    return created;
  });

  if (ownedByCreator) invalidateUserSessionCache(user.id);
  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  return program;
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
  cacheService.invalidatePrefix("coordinator:");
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
  cacheService.invalidatePrefix("coordinator:");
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

export async function createActivity(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: {
    programId: string;
    name: string;
    description: string;
    type: string;
    status?: string;
    plannedYear?: number | null;
  }
) {
  assertProgramAccess(user, scope, input.programId);

  const { transaction } = getDeps();
  const created = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO program_activities (program_id, name, description, type, status, planned_year)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (program_id, name) DO NOTHING
        RETURNING *
      `,
      [
        input.programId,
        input.name,
        input.description,
        input.type,
        input.status ?? "planned",
        input.plannedYear ?? null,
      ]
    );
    const activity = res.rows[0];
    if (!activity) {
      throw new ConflictError(
        "This program already has an activity with that name"
      );
    }
    await tx.query(
      `
        INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
        VALUES ($1, 'activity_created', 'programs', $2, 'Created program activity', 'success')
      `,
      [user.id, activity.id]
    );
    return activity;
  });

  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  return created;
}

export async function createCohort(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: {
    activityId: string;
    name: string;
    startDate: string;
    endDate: string;
    location: string;
    capacity: number;
    status?: string;
    mentorIds?: string[];
    opportunityId?: string;
  }
) {
  if (new Date(input.endDate) <= new Date(input.startDate)) {
    throw new ValidationError("The end date must be after the start date");
  }
  const { query, transaction } = getDeps();
  const activityRes = await query<{ program_id: string }>(
    "SELECT id, program_id FROM program_activities WHERE id = $1",
    [input.activityId]
  );
  const activity = activityRes.rows[0];
  if (!activity) throw new NotFoundError("Activity not found");
  assertProgramAccess(user, scope, activity.program_id);

  const created = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO cohorts (activity_id, name, start_date, end_date, location, capacity, status, opportunity_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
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
        input.opportunityId ?? null,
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

  cacheService.invalidatePrefix("coordinator:");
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
  if (user.role === "applicant" || user.role === "participant" || user.role === "mentor") {
    // Drafts, courses in review and reviewer comments are for staff only.
    const res = await query<Record<string, unknown>>(
      `SELECT * FROM opportunities o
       WHERE ${publishStatusSql("o")} = 'published' AND o.status <> 'draft'
       ORDER BY o.created_at DESC LIMIT 200`
    );
    return res.rows.map((row) => {
      const meta = { ...((row.course_meta_json as Record<string, unknown> | null) ?? {}) };
      delete meta.review;
      return { ...row, course_meta_json: meta };
    });
  }
  const res = await query(
    "SELECT * FROM opportunities ORDER BY created_at DESC LIMIT 200"
  );
  return res.rows;
}

async function resolveCourseCoverMediaId(
  query: QueryExecutor["query"],
  userId: string,
  title: string,
  coverMediaId: unknown,
  coverImageUrl: unknown,
  currentCoverMediaId?: string | null
): Promise<string | null> {
  if (typeof coverMediaId === "string" && coverMediaId.trim()) {
    return coverMediaId.trim();
  }
  if (typeof coverImageUrl === "string" && coverImageUrl.trim()) {
    const url = coverImageUrl.trim();
    // A link to one of our own media items (uploaded file or large inline
    // image): point at that item instead of copying it.
    const own = /\/api\/v1\/public\/media\/([0-9a-f-]{36})\/(?:image|file)(?:[?#].*)?$/i.exec(url);
    if (own?.[1]) {
      const found = await query<{ id: string }>("SELECT id FROM media_items WHERE id = $1", [own[1]]);
      if (found.rows[0]) return found.rows[0].id;
    }
    // Unchanged cover on edit: keep the current media item (no duplicate rows)
    if (currentCoverMediaId) {
      const same = await query<{ id: string }>(
        "SELECT id FROM media_items WHERE id = $1 AND url = $2",
        [currentCoverMediaId, url]
      );
      if (same.rows[0]) return same.rows[0].id;
    }
    const mimeMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(url);
    const mimeType = mimeMatch?.[1] ?? "image/jpeg";
    const key = `courses/cover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const mediaRes = await query<{ id: string }>(
      `
        INSERT INTO media_items (
          file_name, s3_bucket, s3_key, url, alt, category, size_bytes, mime_type,
          source, uploaded_by
        )
        VALUES ($1, $2, $3, $4, $5, 'courses', $6, $7, 'songa', $8)
        RETURNING id
      `,
      [
        `${title.slice(0, 80) || "course-cover"}.jpg`,
        "inline-media",
        key,
        url,
        title.trim() || "Course cover image",
        url.length,
        mimeType,
        userId,
      ]
    );
    return mediaRes.rows[0]?.id ?? null;
  }
  return null;
}

function buildCourseMetaPatch(input: Record<string, unknown>): Record<string, unknown> {
  const keys = [
    "subtitle",
    "level",
    "language",
    "durationLabel",
    "estimatedHours",
    "instructorName",
    "tags",
    "learningObjectives",
    "skills",
    "prerequisites",
    "requiredCourseIds",
    "targetAudience",
    "isFree",
    "enrolmentMode",
    "priceAmount",
    "maxLearners",
    "endDate",
    "accessDurationDays",
    "certificateEnabled",
    "certificateSignatoryName",
    "certificateSignatoryTitle",
    "allowDownloads",
    "allowQuizRetakes",
    "completionRules",
  ] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (input[k] !== undefined) out[k] = input[k];
  }
  return out;
}

export async function createOpportunity(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  input: Record<string, unknown>
) {
  assertProgramAccess(user, scope, String(input.programId));
  if (typeof input.publishStatus === "string" && input.publishStatus !== "draft") {
    throw new ValidationError(
      "Save the course as a draft first, then add its lessons and submit or publish it."
    );
  }
  const { query } = getDeps();
  const coverMediaId = await resolveCourseCoverMediaId(
    query,
    user.id,
    String(input.title ?? "Course cover"),
    input.coverMediaId,
    input.coverImageUrl
  );
  // A new course has no class or lessons yet, so it can be announced but not opened.
  const publishStatus: CoursePublishStatus =
    input.publishStatus !== "draft" &&
    input.status === "coming_soon" &&
    canPublishCourses(user.role)
      ? "published"
      : "draft";
  if (publishStatus === "published") {
    assertCanPublishInProgram(user, String(input.programId));
  }
  const effectiveStatus = publishStatus === "published" ? "coming_soon" : "draft";
  const courseMeta = buildCourseMetaPatch(input);

  if (input.activityId) await keepClassCourses(query, String(input.activityId));
  const res = await query<{ id: string }>(
    `
      INSERT INTO opportunities (
        slug, title, program_id, activity_id, category, summary, description,
        eligibility, benefits, requirements, age_min, age_max, gender_focus,
        location, mode, opens_at, deadline, start_date, status, cover_media_id,
        publish_status, course_meta_json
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
      effectiveStatus,
      coverMediaId,
      publishStatus,
      JSON.stringify(courseMeta),
    ]
  );

  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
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

  const existing = await query<{
    id: string;
    program_id: string;
    title: string;
    course_meta_json: Record<string, unknown> | null;
    cover_media_id: string | null;
    status: string;
    publish_status: CoursePublishStatus;
  }>(
    `SELECT o.id, o.program_id, o.title, o.course_meta_json, o.cover_media_id, o.status::text AS status,
            ${publishStatusSql("o")} AS publish_status
     FROM opportunities o WHERE o.id = $1`,
    [opportunityId]
  );
  const opp = existing.rows[0];
  if (!opp) throw new NotFoundError("Opportunity not found");
  assertProgramAccess(user, scope, opp.program_id);

  const currentPublish = opp.publish_status;
  if (typeof patch.publishStatus === "string" && patch.publishStatus !== currentPublish) {
    throw new ValidationError(
      "Use the course's publish, submit for review or archive action to change its status."
    );
  }

  const coverMediaId = await resolveCourseCoverMediaId(
    query,
    user.id,
    String(patch.title ?? opp.title ?? "Course cover"),
    patch.coverMediaId,
    patch.coverImageUrl,
    opp.cover_media_id
  );
  if (Array.isArray(patch.requiredCourseIds)) {
    await assertNoRequirementLoop(query, opp.id, patch.requiredCourseIds.map(String));
  }
  const metaPatch = buildCourseMetaPatch(patch);
  // Editing details never changes who can see the course; only a new status can.
  let nextStatus = typeof patch.status === "string" ? patch.status : null;
  let nextPublish: CoursePublishStatus = currentPublish;
  let event: CourseReviewEvent | null = null;
  if (nextStatus) {
    nextPublish = publishStatusForStatusChange(user.role, currentPublish, nextStatus);
    const opens =
      (nextStatus === "open" || nextStatus === "closing_soon") &&
      opp.status !== "open" &&
      opp.status !== "closing_soon";
    if (opens || (nextPublish === "under_review" && nextPublish !== currentPublish)) {
      const { validation } = await getCourseStructurePreview(user, scope, opp.id);
      const failed = validation.checks.filter((c) => !c.passed && patch[c.key] === undefined);
      if (failed.length > 0) {
        throw new ValidationError(
          `This course cannot open yet: ${failed.map((c) => c.detail).join(" ")}`
        );
      }
    }
    if (nextPublish === "under_review") nextStatus = "draft";
    if (nextPublish !== currentPublish) {
      if (nextPublish === "published") {
        assertCanPublishInProgram(user, opp.program_id);
        event = "approved";
      } else if (nextPublish === "under_review") event = "submitted";
    }
  }
  const review: CourseReview | null = event
    ? await buildCourseReview(query, user, event, readCourseReview(opp.course_meta_json), "")
    : null;
  if (review) metaPatch.review = review;

  const updated = await query(
    `
      UPDATE opportunities
      SET title = COALESCE($1, title),
          category = COALESCE($2, category),
          summary = COALESCE($3, summary),
          description = COALESCE($4, description),
          location = COALESCE($5, location),
          mode = COALESCE($6, mode),
          status = COALESCE($7, status),
          deadline = COALESCE($8, deadline),
          start_date = COALESCE($9, start_date),
          age_min = COALESCE($10, age_min),
          age_max = COALESCE($11, age_max),
          requirements = COALESCE($12::jsonb, requirements),
          cover_media_id = COALESCE($13, cover_media_id),
          publish_status = COALESCE($14, publish_status),
          course_meta_json = COALESCE(course_meta_json, '{}'::jsonb) || $15::jsonb,
          eligibility = COALESCE($17::jsonb, eligibility),
          benefits = COALESCE($18::jsonb, benefits),
          gender_focus = COALESCE($19, gender_focus),
          updated_at = NOW()
      WHERE id = $16
      RETURNING *
    `,
    [
      patch.title ?? null,
      patch.category ?? null,
      patch.summary ?? null,
      patch.description ?? null,
      patch.location ?? null,
      patch.mode ?? null,
      nextStatus,
      patch.deadline ?? null,
      patch.startDate ?? null,
      patch.ageMin ?? null,
      patch.ageMax ?? null,
      patch.requirements !== undefined ? JSON.stringify(patch.requirements) : null,
      coverMediaId,
      nextPublish === currentPublish ? null : nextPublish,
      JSON.stringify(metaPatch),
      opp.id,
      patch.eligibility !== undefined ? JSON.stringify(patch.eligibility) : null,
      patch.benefits !== undefined ? JSON.stringify(patch.benefits) : null,
      patch.genderFocus ?? null,
    ]
  );
  // A class that still has the course's old name (such as "… (Copy)") follows the new name.
  if (patch.title && patch.title !== opp.title) {
    await query(
      `UPDATE cohorts SET name = LEFT($1::text, 200)
       WHERE opportunity_id = $2 AND name = LEFT($3::text, 200)`,
      [patch.title, opp.id, opp.title]
    );
  }

  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", `program:${opp.program_id}`, "role:admin"],
    entity: "opportunities",
    scope: "public",
    ids: [opp.id],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });
  if (event && review) {
    await writeCourseAudit(query, user.id, `course_${event}`, opp.id, `Course ${event}: "${opp.title}"`);
    await notifyCourseReview(
      query,
      user,
      event,
      { id: opp.id, title: String(patch.title ?? opp.title), programId: opp.program_id },
      review
    );
  }
  if (nextStatus) await notifyCourseOpened(query, opp.id);
  return updated.rows[0];
}

/** Managers and coordinators only get the reviews of their own programs. */
export async function listEvaluations(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const ownOnly = user.role === "manager" || user.role === "coordinator";
  const res = await query(
    `SELECT * FROM program_evaluations WHERE (NOT $1::boolean OR program_id = ANY($2::uuid[]))
     ORDER BY updated_at DESC LIMIT 100`,
    [ownOnly, user.assignedProgramIds]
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

export async function updateEvaluation(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  evaluationId: string,
  input: Record<string, unknown>
) {
  const { query } = getDeps();
  const existing = await query<{ program_id: string }>(
    "SELECT program_id FROM program_evaluations WHERE id = $1",
    [evaluationId]
  );
  if (existing.rows.length === 0) throw new NotFoundError("Evaluation not found");
  assertProgramAccess(user, scope, String(existing.rows[0]?.program_id));
  if (input.programId !== undefined) {
    assertProgramAccess(user, scope, String(input.programId));
  }
  const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  const res = await query(
    `
      UPDATE program_evaluations
      SET program_id = COALESCE($1, program_id),
          activity_id = COALESCE($2, activity_id),
          objectives = COALESCE($3::jsonb, objectives),
          expected_outcomes = COALESCE($4::jsonb, expected_outcomes),
          indicators = COALESCE($5::jsonb, indicators),
          notes = COALESCE($6, notes),
          recommendations = COALESCE($7, recommendations),
          status = COALESCE($8, status),
          updated_by = $9,
          updated_at = NOW()
      WHERE id = $10
      RETURNING *
    `,
    [
      input.programId ?? null,
      input.activityId ?? null,
      json(input.objectives),
      json(input.expectedOutcomes),
      json(input.indicators),
      input.notes ?? null,
      input.recommendations ?? null,
      input.status ?? null,
      user.id,
      evaluationId,
    ]
  );
  return res.rows[0];
}

export async function getCoordinatorCoursesSummary(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  programId?: string
) {
  const cacheKey = `coordinator:courses-summary:${user.id}:${scope ?? "assigned"}:${programId ?? "all"}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();

  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  const programsRes = isAllScope
    ? await query<Record<string, unknown>>(
        "SELECT id, slug, name, short_name, status::text AS status, mission FROM programs ORDER BY name ASC"
      )
    : user.assignedProgramIds.length > 0
      ? await query<Record<string, unknown>>(
          "SELECT id, slug, name, short_name, status::text AS status, mission FROM programs WHERE id = ANY($1::uuid[]) ORDER BY name ASC",
          [user.assignedProgramIds]
        )
      : { rows: [] as Record<string, unknown>[] };
  // Only narrows what this person may already see.
  if (programId) programsRes.rows = programsRes.rows.filter((p) => String(p.id) === programId);

  const programIds = programsRes.rows.map((p) => String(p.id));
  if (programIds.length === 0) {
    return {
      stats: {
        totalCourses: 0,
        publishedCourses: 0,
        draftCourses: 0,
        underReviewCourses: 0,
        archivedCourses: 0,
        totalEnrolledLearners: 0,
        averageCompletionPercent: 0,
        totalAssessments: 0,
      },
      courses: [],
    };
  }

  const [coursesRes, appsCountRes, enrollStatsRes, assessmentsRes] =
    await Promise.all([
      query<Record<string, unknown>>(
        `SELECT o.id, o.slug, o.title, o.program_id, o.activity_id, o.category,
                o.summary, o.description, o.eligibility, o.benefits, o.requirements,
                o.age_min, o.age_max, o.gender_focus::text AS gender_focus,
                o.location, o.mode::text AS mode,
                o.deadline, o.start_date, o.status::text AS status,
                o.publish_status, o.course_meta_json, o.created_at, o.updated_at,
                CASE
                  WHEN m.id IS NULL THEN NULL
                  WHEN m.url LIKE 'data:%' AND length(m.url) > 8192 THEN '${backendPublicUrl()}/api/v1/public/media/' || m.id::text || '/image'
                  ELSE m.url
                END AS cover_image_url,
                p.name AS program_name, pa.name AS activity_name,
                (SELECT c.id FROM cohorts c
                 WHERE ${cohortCourseIdSql("c")} = o.id
                 ORDER BY ${COURSE_COHORT_ORDER_SQL} LIMIT 1) AS cohort_id
         FROM opportunities o
         INNER JOIN programs p ON p.id = o.program_id
         LEFT JOIN program_activities pa ON pa.id = o.activity_id
         LEFT JOIN media_items m ON m.id = o.cover_media_id
         WHERE o.program_id = ANY($1::uuid[])
         ORDER BY o.updated_at DESC`,
        [programIds]
      ),
      query<{ opportunity_id: string; count: number }>(
        `SELECT opportunity_id, COUNT(*)::int AS count
         FROM applications
         WHERE program_id = ANY($1::uuid[])
         GROUP BY opportunity_id`,
        [programIds]
      ),
      query<{
        course_id: string | null;
        enrolled_count: number;
        avg_progress: number | null;
      }>(
        `SELECT ${cohortCourseIdSql("c")} AS course_id,
                COUNT(e.id)::int AS enrolled_count,
                AVG(e.progress_percent)::float AS avg_progress
         FROM cohorts c
         INNER JOIN program_activities pa ON pa.id = c.activity_id
         LEFT JOIN enrollments e ON e.cohort_id = c.id AND e.status <> 'withdrawn'
         WHERE pa.program_id = ANY($1::uuid[])
         GROUP BY 1`,
        [programIds]
      ),
      query<{ assignments_count: number; quizzes_count: number }>(
        `SELECT
           (SELECT COUNT(*)::int FROM assignments a
            INNER JOIN cohorts c ON c.id = a.cohort_id
            INNER JOIN program_activities pa ON pa.id = c.activity_id
            WHERE pa.program_id = ANY($1::uuid[])) AS assignments_count,
           COALESCE((SELECT COUNT(*)::int FROM course_quizzes q
            INNER JOIN cohorts c ON c.id = q.cohort_id
            INNER JOIN program_activities pa ON pa.id = c.activity_id
            WHERE pa.program_id = ANY($1::uuid[])), 0) AS quizzes_count`,
        [programIds]
      ).catch(() => ({ rows: [{ assignments_count: 0, quizzes_count: 0 }] })),
    ]);

  const appsByOpp = new Map(
    appsCountRes.rows.map((r) => [r.opportunity_id, Number(r.count)])
  );
  const enrollByCourse = new Map(
    enrollStatsRes.rows.map((r) => [
      String(r.course_id),
      {
        enrolled: Number(r.enrolled_count ?? 0),
        avgProgress: Math.round(Number(r.avg_progress ?? 0)),
      },
    ])
  );

  const courses = coursesRes.rows.map((o) => {
    const meta = (o.course_meta_json as Record<string, unknown>) ?? {};
    const publishStatus = String(
      o.publish_status || (o.status === "draft" ? "draft" : "published")
    );
    const actStats = enrollByCourse.get(String(o.id)) ?? {
      enrolled: 0,
      avgProgress: 0,
    };
    return {
      id: String(o.id),
      slug: String(o.slug),
      title: String(o.title),
      subtitle: meta.subtitle ? String(meta.subtitle) : "",
      programId: String(o.program_id),
      programName: String(o.program_name ?? ""),
      activityId: String(o.activity_id),
      activityName: String(o.activity_name ?? ""),
      cohortId: o.cohort_id ? String(o.cohort_id) : null,
      category: String(o.category),
      summary: String(o.summary),
      description: String(o.description),
      location: String(o.location ?? ""),
      mode: String(o.mode ?? "in_person"),
      ageMin: Number(o.age_min ?? 15),
      ageMax: Number(o.age_max ?? 35),
      deadline: o.deadline ? String(o.deadline) : "",
      startDate: o.start_date ? toIsoText(o.start_date) : "",
      status: String(o.status),
      publishStatus,
      coverImage: o.cover_image_url ? String(o.cover_image_url) : null,
      requirements: Array.isArray(o.requirements) ? o.requirements : [],
      eligibility: Array.isArray(o.eligibility) ? o.eligibility : [],
      benefits: Array.isArray(o.benefits) ? o.benefits : [],
      genderFocus: String(o.gender_focus ?? "all"),
      courseMeta: meta,
      applicationsCount: appsByOpp.get(String(o.id)) ?? 0,
      enrolledLearners: actStats.enrolled,
      averageCompletionPercent: actStats.avgProgress,
      createdAt: toIsoText(o.created_at),
      updatedAt: toIsoText(o.updated_at),
    };
  });

  const totalEnrolledLearners = enrollStatsRes.rows.reduce(
    (sum, r) => sum + Number(r.enrolled_count ?? 0),
    0
  );
  const progressRows = enrollStatsRes.rows.filter(
    (r) => Number(r.enrolled_count ?? 0) > 0
  );
  const averageCompletionPercent =
    progressRows.length > 0
      ? Math.round(
          progressRows.reduce(
            (s, r) => s + Number(r.avg_progress ?? 0) * Number(r.enrolled_count),
            0
          ) / totalEnrolledLearners
        )
      : 0;

  const assessRow = assessmentsRes.rows[0] ?? {
    assignments_count: 0,
    quizzes_count: 0,
  };

  const summaryResult = {
    stats: {
      totalCourses: courses.length,
      publishedCourses: courses.filter((c) => c.publishStatus === "published").length,
      draftCourses: courses.filter((c) => c.publishStatus === "draft").length,
      underReviewCourses: courses.filter((c) => c.publishStatus === "under_review").length,
      archivedCourses: courses.filter(
        (c) => c.publishStatus === "archived" || c.publishStatus === "unpublished"
      ).length,
      totalEnrolledLearners,
      averageCompletionPercent,
      totalAssessments:
        Number(assessRow.assignments_count ?? 0) +
        Number(assessRow.quizzes_count ?? 0),
    },
    courses,
  };
  cacheService.set(cacheKey, summaryResult, 45);
  return summaryResult;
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
          COALESCE((SELECT COUNT(*)::int FROM enrollments e
             WHERE e.cohort_id = c.id AND e.status <> 'withdrawn'), 0) AS enrolled_count,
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
          AND e.status <> 'withdrawn'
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
             COALESCE((SELECT COUNT(*)::int FROM enrollments e
             WHERE e.cohort_id = c.id AND e.status <> 'withdrawn'), 0) AS enrolled_count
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
    await notifyUsers(query, [mentor.id], {
      title: `Assigned to ${cohort.name}`,
      body: `You have been assigned as a mentor/trainer for ${cohort.name}. Open My Programs to view curriculum and learners.`,
      category: "Training",
      link: "/mentor/programs",
    });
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
  cacheService.invalidatePrefix("learning:");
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
  const settingsRes = await query<{ allowed: boolean }>(
    "SELECT coordinators_can_approve_applications AS allowed FROM platform_settings WHERE id = 'default'"
  );
  const coordinatorsCanApproveApplications = settingsRes.rows[0]?.allowed === true;

  if (programIds.length === 0) {
    return {
      assignedProgramIds: [],
      coordinatorsCanApproveApplications,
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
              location, mode::text AS mode, gender_focus::text AS gender_focus, opens_at, start_date, cover_image_url,
              status::text AS status, created_at, updated_at
       FROM opportunities
       WHERE program_id = ANY($1::uuid[])
       ORDER BY updated_at DESC`,
      [programIds]
    ),
    query<Record<string, unknown>>(
      `SELECT id, reference, applicant_id, opportunity_id, program_id, status::text AS status,
              current_step,
              -- A form that is not filled in yet still shows whose it is.
              (SELECT jsonb_build_object('firstName', u.first_name, 'lastName', u.last_name, 'email', u.email)
                 FROM users u WHERE u.id = applicant_id) || COALESCE(personal_info, '{}'::jsonb) AS personal_info,
              education_info, motivation, experience_info,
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

  // Batch 3 (3 lightweight queries: notifications + audit logs + course chapter lessons)
  const [notifsRes, auditRes, materialsRes] = await Promise.all([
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
    query<Record<string, unknown>>(
      `SELECT lm.id, lm.cohort_id, lm.title, lm.type::text AS type, lm.category,
              lm.url, lm.module_name, lm.lesson_order, lm.description,
              lm.duration_minutes, lm.added_at
       FROM learning_materials lm
       INNER JOIN cohorts c ON c.id = lm.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       WHERE pa.program_id = ANY($1::uuid[])
       ORDER BY lm.module_name ASC, lm.lesson_order ASC, lm.added_at ASC`,
      [programIds]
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
    // Somebody who left the class no longer takes a place in it.
    if (row.status === "withdrawn") continue;
    const cid = String(row.cohort_id);
    const arr = participantsByCohort.get(cid) ?? [];
    arr.push(String(row.participant_id));
    participantsByCohort.set(cid, arr);
  }

  const staffRes = await query<{
    user_id: string;
    program_id: string;
    assignment_role: string;
  }>(
    `SELECT user_id, program_id, assignment_role::text AS assignment_role
     FROM program_staff_assignments
     WHERE program_id = ANY($1::uuid[])`,
    [programIds]
  );
  const staffProgramIds = new Map<string, string[]>();
  const coordinatorsByProgram = new Map<string, string[]>();
  for (const row of staffRes.rows) {
    staffProgramIds.set(row.user_id, [
      ...(staffProgramIds.get(row.user_id) ?? []),
      row.program_id,
    ]);
    if (row.assignment_role === "coordinator") {
      coordinatorsByProgram.set(row.program_id, [
        ...(coordinatorsByProgram.get(row.program_id) ?? []),
        row.user_id,
      ]);
    }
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
      coordinatorIds: coordinatorsByProgram.get(String(p.id)) ?? [],
      activityIds: activitiesRes.rows
        .filter((a) => a.program_id === p.id)
        .map((a) => String(a.id)),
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
      // The edit form saves every field, so it must receive every field.
      location: String(o.location ?? ""),
      mode: String(o.mode ?? "in_person"),
      genderFocus: String(o.gender_focus ?? "all"),
      ...(o.opens_at ? { opensAt: toIsoText(o.opens_at) } : {}),
      ...(o.start_date ? { startDate: toIsoText(o.start_date) } : {}),
      ...(o.cover_image_url ? { coverImage: String(o.cover_image_url) } : {}),
      status: String(o.status),
      featured: false,
      createdAt: toIsoText(o.created_at),
      updatedAt: toIsoText(o.updated_at),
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
      submittedAt: a.submitted_at ? toIsoText(a.submitted_at) : undefined,
      createdAt: toIsoText(a.created_at),
      updatedAt: toIsoText(a.updated_at),
      reviewNotes: [],
      statusHistory: [],
    })),
    enrollments: enrollmentsRes.rows.map((e) => ({
      id: String(e.id),
      participantId: String(e.participant_id),
      cohortId: String(e.cohort_id),
      status: String(e.status),
      progressPercent: Number(e.progress_percent ?? 0),
      enrolledAt: toIsoText(e.created_at),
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
      updatedAt: toIsoText(ar.updated_at),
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
      createdAt: toIsoText(er.created_at),
    })),
    announcements: announcementsRes.rows.map((an) => ({
      id: String(an.id),
      programId: an.program_id ? String(an.program_id) : undefined,
      cohortId: an.cohort_id ? String(an.cohort_id) : undefined,
      title: String(an.title),
      body: String(an.body),
      authorId: String(an.author_id),
      audience: String(an.audience),
      publishedAt: toIsoText(an.published_at),
    })),
    learningMaterials: materialsRes.rows.map((lm) => ({
      id: String(lm.id),
      cohortId: String(lm.cohort_id),
      title: String(lm.title),
      type: String(lm.type),
      category: String(lm.category),
      url: lm.url ? String(lm.url) : undefined,
      moduleName: lm.module_name ? String(lm.module_name) : "Chapter 1",
      lessonOrder: Number(lm.lesson_order ?? 1),
      description: lm.description ? String(lm.description) : "",
      durationMinutes: lm.duration_minutes ? Number(lm.duration_minutes) : undefined,
      addedAt: toIsoText(lm.added_at),
    })),
    coordinatorsCanApproveApplications,
    users: usersAndNotifsRes.rows.map((u) => ({
      id: String(u.id),
      firstName: String(u.first_name),
      lastName: String(u.last_name),
      email: String(u.email),
      phone: u.phone ? String(u.phone) : "",
      country: u.country ? String(u.country) : "Rwanda",
      dateOfBirth: u.date_of_birth ? String(u.date_of_birth) : undefined,
      role: String(u.role),
      status: String(u.status),
      emailVerified: String(u.status) !== "pending_verification",
      assignedProgramIds:
        String(u.id) === user.id ? programIds : staffProgramIds.get(String(u.id)) ?? [],
      createdAt: toIsoText(u.created_at),
    })),
    notifications: notifsRes.rows.map((n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      title: String(n.title),
      body: String(n.body),
      category: String(n.category),
      read: Boolean(n.read_at),
      link: n.link ? String(n.link) : undefined,
      createdAt: toIsoText(n.created_at),
    })),
    auditLogs: auditRes.rows.map((l) => ({
      id: String(l.id),
      userId: l.user_id ? String(l.user_id) : "",
      action: String(l.action),
      module: String(l.module),
      targetId: l.target_id ? String(l.target_id) : undefined,
      description: String(l.description),
      status: String(l.status),
      timestamp: toIsoText(l.created_at),
    })),
  };

  cacheService.set(cacheKey, result, 20);
  return result;
}

// ============================================================================
// PHASE 7: COURSE STRUCTURE PREVIEW, PRE-PUBLISH VALIDATION & PUBLISHING
// ============================================================================

export async function getCourseStructurePreview(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  courseId: string
) {
  const { query } = getDeps();

  const courseRes = await query<Record<string, unknown>>(
    `
      SELECT
        o.id, o.slug, o.title, o.program_id, o.activity_id, o.category,
        o.summary, o.description, o.location, o.mode::text AS mode,
        o.deadline, o.status::text AS status,
        ${publishStatusSql("o")} AS publish_status,
        COALESCE(o.course_meta_json, '{}'::jsonb) AS course_meta_json,
        p.name AS program_name,
        pa.name AS activity_name,
        m.url AS cover_image_url
      FROM opportunities o
      INNER JOIN programs p ON p.id = o.program_id
      LEFT JOIN program_activities pa ON pa.id = o.activity_id
      LEFT JOIN media_items m ON m.id = o.cover_media_id
      WHERE o.id = $1
    `,
    [courseId]
  );
  const course = courseRes.rows[0];
  if (!course) throw new NotFoundError("Course not found");

  const programId = String(course.program_id);
  assertProgramAccess(user, scope, programId);

  // Resolve the cohort that delivers this course (same rule learners get)
  const cohortRes = await query<Record<string, unknown>>(
    `
      SELECT c.id, c.name, c.status::text AS status, c.start_date, c.end_date,
        (SELECT COUNT(*)::int FROM enrollments e
             WHERE e.cohort_id = c.id AND e.status <> 'withdrawn') AS enrolled_count,
        COALESCE(ARRAY(SELECT cm.mentor_id::text FROM cohort_mentors cm WHERE cm.cohort_id = c.id), '{}') AS mentor_ids
      FROM cohorts c
      WHERE ${cohortCourseIdSql("c")} = $1::uuid
      ORDER BY ${COURSE_COHORT_ORDER_SQL}
      LIMIT 1
    `,
    [courseId]
  );
  const cohort = cohortRes.rows[0] ?? null;
  const cohortId = cohort ? String(cohort.id) : null;

  let chapters: Array<Record<string, unknown>> = [];
  let lessons: Array<Record<string, unknown>> = [];
  let lessonResources: Array<Record<string, unknown>> = [];
  let quizzes: Array<Record<string, unknown>> = [];
  let assignments: Array<Record<string, unknown>> = [];

  if (cohortId) {
    const [chRes, lmRes, lrRes, qzRes, asgRes] = await Promise.all([
      query<Record<string, unknown>>(
        `
          SELECT id, title, description, learning_objectives, chapter_order
          FROM course_chapters
          WHERE cohort_id = $1
          ORDER BY chapter_order ASC, created_at ASC
        `,
        [cohortId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      query<Record<string, unknown>>(
        `
          SELECT lm.id, lm.chapter_id, lm.module_name, lm.title, lm.type::text AS type,
                 lm.url, lm.description, lm.content_markdown, lm.video_thumbnail_url,
                 lm.video_transcript, lm.video_captions_url,
                 lm.practical_instructions, lm.lesson_order, lm.duration_minutes,
                 COALESCE(lm.is_locked, FALSE) AS is_locked,
                 (SELECT COUNT(*)::int FROM lesson_resources lr WHERE lr.lesson_id = lm.id) AS resource_count
          FROM learning_materials lm
          WHERE lm.cohort_id = $1
          ORDER BY lm.lesson_order ASC, lm.added_at ASC
        `,
        [cohortId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      query<Record<string, unknown>>(
        `
          SELECT lr.id, lr.lesson_id, lr.file_name, lr.description, lr.file_type,
                 lr.size_bytes, lr.url, lr.allow_download
          FROM lesson_resources lr
          INNER JOIN learning_materials lm ON lm.id = lr.lesson_id
          WHERE lm.cohort_id = $1
          ORDER BY lr.created_at ASC
        `,
        [cohortId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      query<Record<string, unknown>>(
        `
          SELECT id, chapter_id, lesson_id, title, description, passing_score,
                 time_limit_minutes, max_attempts,
                 COALESCE(randomize_questions, FALSE) AS randomize_questions,
                 COALESCE(show_results_immediately, TRUE) AS show_results_immediately,
                 COALESCE(allow_answer_review, TRUE) AS allow_answer_review,
                 COALESCE(total_marks, 0) AS total_marks,
                 COALESCE(questions_json, '[]'::jsonb) AS questions_json,
                 jsonb_array_length(COALESCE(questions_json, '[]'::jsonb))::int AS question_count
          FROM course_quizzes
          WHERE cohort_id = $1
          ORDER BY created_at ASC
        `,
        [cohortId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      query<Record<string, unknown>>(
        `
          SELECT id, chapter_id, lesson_id, title, description,
                 COALESCE(assignment_type, 'written') AS assignment_type,
                 due_date::text AS due_date, max_score,
                 COALESCE(passing_score, 60) AS passing_score,
                 COALESCE(submission_format, 'both') AS submission_format,
                 COALESCE(allowed_file_types, ARRAY['pdf','docx','pptx','zip','png','jpg']::text[]) AS allowed_file_types,
                 COALESCE(max_file_size_mb, 15) AS max_file_size_mb,
                 COALESCE(starter_files_json, '[]'::jsonb) AS starter_files_json,
                 COALESCE(rubric_json, '[]'::jsonb) AS rubric_json
          FROM assignments
          WHERE cohort_id = $1
          ORDER BY due_date ASC
        `,
        [cohortId]
      ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
    ]);
    chapters = chRes.rows;
    lessons = lmRes.rows;
    lessonResources = lrRes.rows;
    quizzes = qzRes.rows;
    assignments = asgRes.rows;
  }

  const resourcesByLesson = new Map<string, Array<Record<string, unknown>>>();
  for (const lr of lessonResources) {
    const lid = String(lr.lesson_id);
    const list = resourcesByLesson.get(lid) ?? [];
    list.push({
      id: String(lr.id),
      fileName: String(lr.file_name ?? "Resource"),
      description: lr.description ? String(lr.description) : "",
      fileType: lr.file_type ? String(lr.file_type) : "",
      sizeBytes: Number(lr.size_bytes ?? 0),
      url: String(lr.url ?? ""),
      allowDownload: lr.allow_download !== false,
    });
    resourcesByLesson.set(lid, list);
  }

  const mapLesson = (l: Record<string, unknown>) => {
    const lid = String(l.id);
    return {
      id: lid,
      chapterId: l.chapter_id ? String(l.chapter_id) : null,
      moduleName: l.module_name ? String(l.module_name) : "",
      title: String(l.title),
      type: String(l.type),
      url: l.url ? String(l.url) : "",
      description: l.description ? String(l.description) : "",
      contentMarkdown: l.content_markdown ? String(l.content_markdown) : "",
      videoThumbnailUrl: l.video_thumbnail_url ? String(l.video_thumbnail_url) : "",
      videoTranscript: l.video_transcript ? String(l.video_transcript) : "",
      videoCaptionsUrl: l.video_captions_url ? String(l.video_captions_url) : "",
      practicalInstructions: l.practical_instructions ? String(l.practical_instructions) : "",
      order: Number(l.lesson_order ?? 1),
      durationMinutes: l.duration_minutes ? Number(l.duration_minutes) : null,
      isLocked: Boolean(l.is_locked ?? false),
      resourceCount: Number(l.resource_count ?? 0),
      resources: resourcesByLesson.get(lid) ?? [],
    };
  };

  const mapQuiz = (q: Record<string, unknown>) => ({
    id: String(q.id),
    chapterId: q.chapter_id ? String(q.chapter_id) : null,
    lessonId: q.lesson_id ? String(q.lesson_id) : null,
    title: String(q.title),
    description: q.description ? String(q.description) : "",
    timeLimitMinutes: q.time_limit_minutes ? Number(q.time_limit_minutes) : null,
    maxAttempts: q.max_attempts ? Number(q.max_attempts) : 3,
    randomizeQuestions: Boolean(q.randomize_questions ?? false),
    showResultsImmediately: q.show_results_immediately !== false,
    allowAnswerReview: q.allow_answer_review !== false,
    questionCount: Number(q.question_count ?? 0),
    totalMarks: Number(q.total_marks ?? 0),
    passingScore: Number(q.passing_score ?? 70),
    questions: Array.isArray(q.questions_json) ? q.questions_json : [],
  });

  const mapAssignment = (a: Record<string, unknown>) => ({
    id: String(a.id),
    chapterId: a.chapter_id ? String(a.chapter_id) : null,
    lessonId: a.lesson_id ? String(a.lesson_id) : null,
    title: String(a.title),
    description: a.description ? String(a.description) : "",
    assignmentType: String(a.assignment_type ?? "written"),
    dueDate: toIsoText(a.due_date),
    maxScore: Number(a.max_score ?? 100),
    passingScore: Number(a.passing_score ?? 60),
    submissionFormat: String(a.submission_format ?? "both"),
    allowedFileTypes: Array.isArray(a.allowed_file_types)
      ? (a.allowed_file_types as unknown[]).map((v) => String(v))
      : ["pdf", "docx", "pptx", "zip", "png", "jpg"],
    maxFileSizeMb: Number(a.max_file_size_mb ?? 15),
    starterFiles: Array.isArray(a.starter_files_json) ? a.starter_files_json : [],
    rubric: assignmentGuide(a.rubric_json, a.max_score),
  });

  const mappedChapters = chapters.map((ch) => {
    const chId = String(ch.id);
    const chTitle = String(ch.title);
    return {
      id: chId,
      title: chTitle,
      description: ch.description ? String(ch.description) : "",
      order: Number(ch.chapter_order ?? 1),
      learningObjectives: Array.isArray(ch.learning_objectives)
        ? (ch.learning_objectives as unknown[]).map((o) => String(o))
        : [],
      lessons: lessons
        .filter(
          (l) =>
            String(l.chapter_id ?? "") === chId ||
            (!l.chapter_id && String(l.module_name ?? "") === chTitle)
        )
        .map(mapLesson),
      quizzes: quizzes
        .filter((q) => String(q.chapter_id ?? "") === chId)
        .map(mapQuiz),
      assignments: assignments
        .filter((a) => String(a.chapter_id ?? "") === chId)
        .map(mapAssignment),
    };
  });

  const chapterIdSet = new Set(mappedChapters.map((c) => c.id));
  const chapterTitleSet = new Set(mappedChapters.map((c) => c.title));

  const generalLessons = lessons
    .filter(
      (l) =>
        (!l.chapter_id || !chapterIdSet.has(String(l.chapter_id))) &&
        !chapterTitleSet.has(String(l.module_name ?? ""))
    )
    .map(mapLesson);

  const generalQuizzes = quizzes
    .filter((q) => !q.chapter_id || !chapterIdSet.has(String(q.chapter_id)))
    .map(mapQuiz);

  const generalAssignments = assignments
    .filter((a) => !a.chapter_id || !chapterIdSet.has(String(a.chapter_id)))
    .map(mapAssignment);

  const titleStr = String(course.title ?? "").trim();
  const descStr = String(course.description ?? course.summary ?? "").trim();

  const usableLessons = lessons.filter(
    (l) =>
      l.url || l.content_markdown || l.practical_instructions || Number(l.resource_count ?? 0) > 0
  ).length;
  // In-person courses may be taught without online lessons.
  const curriculumReady =
    usableLessons > 0 ||
    (course.mode === "in_person" && (chapters.length > 0 || lessons.length > 0));

  const checks = [
    {
      key: "title",
      label: "Course title is complete",
      passed: titleStr.length >= 3,
      detail: titleStr.length >= 3 ? titleStr : "Title must be at least 3 characters.",
    },
    {
      key: "description",
      label: "Course description is complete",
      passed: descStr.length >= 15,
      detail:
        descStr.length >= 15
          ? `${descStr.length} characters`
          : "Add a clear course description (min 15 characters).",
    },
    {
      key: "class",
      label: "The course has a class",
      passed: cohort !== null,
      detail: cohort ? String(cohort.name) : "Add a class for students to join.",
    },
    {
      key: "curriculum",
      label: "At least 1 lesson has content",
      passed: curriculumReady,
      detail: curriculumReady
        ? `${chapters.length} chapters · ${lessons.length} lessons`
        : "Add at least one lesson with a video, notes or a file.",
    },
  ];

  const readyToPublish = checks.every((c) => c.passed);

  return {
    course: {
      id: String(course.id),
      title: titleStr,
      summary: String(course.summary ?? ""),
      description: descStr,
      category: String(course.category ?? ""),
      programId,
      programName: String(course.program_name ?? ""),
      activityName: course.activity_name ? String(course.activity_name) : null,
      coverImage: course.cover_image_url ? String(course.cover_image_url) : null,
      publishStatus: String(course.publish_status ?? "draft"),
      status: String(course.status ?? "draft"),
      courseMeta: (course.course_meta_json as Record<string, unknown>) ?? {},
      review: readCourseReview(course.course_meta_json as Record<string, unknown> | null),
    },
    viewer: { canPublish: canPublishCourses(user.role) },
    cohort: cohort
      ? {
          id: String(cohort.id),
          name: String(cohort.name),
          status: String(cohort.status),
          enrolledCount: Number(cohort.enrolled_count ?? 0),
          mentorIds: Array.isArray(cohort.mentor_ids)
            ? (cohort.mentor_ids as unknown[]).map((m) => String(m))
            : [],
        }
      : null,
    totals: {
      chapters: chapters.length,
      lessons: lessons.length,
      quizzes: quizzes.length,
      assignments: assignments.length,
      enrolledLearners: cohort ? Number(cohort.enrolled_count ?? 0) : 0,
    },
    chapters: mappedChapters,
    generalLessons,
    generalQuizzes,
    generalAssignments,
    validation: {
      readyToPublish,
      checks,
    },
  };
}

export async function updateCoursePublishStatus(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  courseId: string,
  publishStatus: CoursePublishStatus,
  note = ""
) {
  const { query } = getDeps();

  const preview = await getCourseStructurePreview(user, scope, courseId);
  const current = preview.course.publishStatus as CoursePublishStatus;
  const programId = preview.course.programId;
  assertCanPublishInProgram(user, programId);
  if (publishStatus === current) {
    return {
      id: courseId,
      title: preview.course.title,
      publishStatus: current,
      status: preview.course.status,
      preservedEnrollments: preview.totals.enrolledLearners,
    };
  }

  const previousReview = preview.course.review;
  const event = decideCourseTransition({
    role: user.role,
    userId: user.id,
    current,
    next: publishStatus,
    submittedById: previousReview?.submittedById ?? null,
    note,
  });

  if (
    (publishStatus === "published" || publishStatus === "under_review") &&
    !preview.validation.readyToPublish
  ) {
    const failed = preview.validation.checks
      .filter((c) => !c.passed)
      .map((c) => c.detail)
      .join(" ");
    throw new ValidationError(
      `This course is not ready yet. ${failed}`
    );
  }

  const oppStatus =
    publishStatus === "published"
      ? "open"
      : publishStatus === "draft" || publishStatus === "under_review"
        ? "draft"
        : "closed";
  const review = event
    ? await buildCourseReview(query, user, event, previousReview, note)
    : null;

  // Matches only if nobody changed the status since it was read above.
  const updated = await query<{
    id: string;
    title: string;
    publish_status: string;
    status: string;
  }>(
    `
      UPDATE opportunities o
      SET publish_status = $1,
          status = $2::opportunity_status,
          course_meta_json = COALESCE(o.course_meta_json, '{}'::jsonb) || $5::jsonb,
          updated_at = NOW()
      WHERE o.id = $3 AND ${publishStatusSql("o")} = $4
      RETURNING o.id, o.title, o.publish_status, o.status::text AS status
    `,
    [publishStatus, oppStatus, courseId, current, JSON.stringify(review ? { review } : {})]
  );

  const row = updated.rows[0];
  if (!row) {
    throw new ConflictError("Someone else just changed this course. Reload it and try again.");
  }
  await writeCourseAudit(
    query,
    user.id,
    event ? `course_${event}` : "course_status_changed",
    courseId,
    `"${row.title}" moved from ${current} to ${publishStatus}`
  );
  if (publishStatus === "published") await notifyCourseOpened(query, courseId);

  cacheService.invalidatePrefix("programs:");
  cacheService.invalidatePrefix("coordinator:");
  cacheService.invalidatePrefix("public:");

  realtimeService.broadcastInvalidation({
    rooms: [
      "public",
      `program:${programId}`,
      "role:applicant",
      "role:participant",
      "role:manager",
      "role:admin",
      "role:super_admin",
    ],
    entity: "opportunities",
    scope: "public",
    ids: [courseId],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });
  if (event && review) {
    await notifyCourseReview(
      query,
      user,
      event,
      { id: courseId, title: row.title, programId },
      review
    );
  }

  return {
    id: row.id,
    title: row.title,
    publishStatus: row.publish_status,
    status: row.status,
    preservedEnrollments: preview.totals.enrolledLearners,
  };
}

// ============================================================================
// PHASE 11: COURSE-LEVEL ANALYTICS & REPORTING (SCOPED PER COORDINATOR PORTAL)
// ============================================================================

export async function getCoordinatorCourseAnalytics(
  user: AuthenticatedRequestUser,
  scope: PermissionScope | undefined,
  filters: { programId?: string; cohortId?: string; from?: string; to?: string }
) {
  const { query } = getDeps();
  const isAllScope =
    scope === "all" || user.role === "admin" || user.role === "super_admin";

  let programIds: string[];
  if (isAllScope) {
    const pRes = await query<{ id: string }>("SELECT id FROM programs");
    programIds = pRes.rows.map((r) => r.id);
  } else {
    programIds = user.assignedProgramIds;
  }
  // Only narrows what this person may already see.
  if (filters.programId) programIds = programIds.filter((id) => id === filters.programId);

  if (programIds.length === 0) {
    return {
      kpis: {
        totalEnrolled: 0,
        activeLearners: 0,
        completedLearners: 0,
        notStartedLearners: 0,
        averageCompletionPercent: 0,
        averageQuizScorePercent: 0,
        assignmentSubmissionRatePercent: 0,
      },
      cohorts: [],
      filterOptions: [],
    };
  }

  const cohortsRes = await query<Record<string, unknown>>(
    `
      SELECT c.id, c.name, p.name AS program_name, c.start_date, c.end_date,
        (SELECT COUNT(*)::int FROM learning_materials lm WHERE lm.cohort_id = c.id) AS lessons_count,
        (SELECT COUNT(*)::int FROM assignments a WHERE a.cohort_id = c.id) AS assignments_count,
        (SELECT COUNT(*)::int FROM certificates cert WHERE cert.cohort_id = c.id AND cert.status IN ('approved','issued')) AS certs_count
      FROM cohorts c
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      WHERE pa.program_id = ANY($1::uuid[])
      ORDER BY c.start_date DESC
    `,
    [programIds]
  );

  const filterOptions = cohortsRes.rows.map((c) => ({
    id: String(c.id),
    name: String(c.name),
    programName: String(c.program_name),
  }));

  const scopedCohortRows = filters.cohortId
    ? cohortsRes.rows.filter((c) => String(c.id) === filters.cohortId)
    : cohortsRes.rows;
  const scopedCohortIds = scopedCohortRows.map((c) => String(c.id));

  if (scopedCohortIds.length === 0) {
    return {
      kpis: {
        totalEnrolled: 0,
        activeLearners: 0,
        completedLearners: 0,
        notStartedLearners: 0,
        averageCompletionPercent: 0,
        averageQuizScorePercent: 0,
        assignmentSubmissionRatePercent: 0,
      },
      cohorts: [],
      filterOptions,
    };
  }

  const fromDate = filters.from?.trim() || null;
  const toDate = filters.to?.trim() || null;

  const [enrollsRes, quizAttemptsRes, submissionsRes] = await Promise.all([
    query<Record<string, unknown>>(
      `
        SELECT e.cohort_id, e.participant_id, e.status::text AS status,
               COALESCE(e.progress_percent, 0)::int AS progress_percent,
               e.created_at
        FROM enrollments e
        WHERE e.cohort_id = ANY($1::uuid[])
          AND e.status <> 'withdrawn'
          AND ($2::timestamptz IS NULL OR e.created_at >= $2::timestamptz)
          AND ($3::timestamptz IS NULL OR e.created_at <= ($3::timestamptz + INTERVAL '1 day'))
      `,
      [scopedCohortIds, fromDate, toDate]
    ),
    query<Record<string, unknown>>(
      `
        SELECT q.cohort_id,
               CASE WHEN qa.max_score > 0
                 THEN ROUND((qa.score::numeric / qa.max_score::numeric) * 100)::int
                 ELSE 0 END AS pct
        FROM quiz_attempts qa
        INNER JOIN course_quizzes q ON q.id = qa.quiz_id
        WHERE q.cohort_id = ANY($1::uuid[])
          AND qa.grading_status <> '${QUIZ_IN_PROGRESS}'
          AND ($2::timestamptz IS NULL OR qa.submitted_at >= $2::timestamptz)
          AND ($3::timestamptz IS NULL OR qa.submitted_at <= ($3::timestamptz + INTERVAL '1 day'))
      `,
      [scopedCohortIds, fromDate, toDate]
    ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
    query<Record<string, unknown>>(
      `
        SELECT a.cohort_id, s.id, s.status::text AS status
        FROM submissions s
        INNER JOIN assignments a ON a.id = s.assignment_id
        WHERE a.cohort_id = ANY($1::uuid[])
          AND s.status IN ('submitted', 'late', 'graded', 'under_review')
          AND NOT EXISTS (
            SELECT 1 FROM enrollments e
            WHERE e.cohort_id = a.cohort_id
              AND e.participant_id = s.participant_id
              AND e.status = 'withdrawn'
          )
          AND ($2::timestamptz IS NULL OR s.submitted_at >= $2::timestamptz)
          AND ($3::timestamptz IS NULL OR s.submitted_at <= ($3::timestamptz + INTERVAL '1 day'))
      `,
      [scopedCohortIds, fromDate, toDate]
    ).catch(() => ({ rows: [] as Record<string, unknown>[] })),
  ]);

  let totalEnrolled = 0;
  let activeLearners = 0;
  let completedLearners = 0;
  let notStartedLearners = 0;
  let totalProgressSum = 0;
  let totalExpectedSubmissions = 0;
  let totalActualSubmissions = 0;

  const cohortBreakdown = scopedCohortRows.map((c) => {
    const cid = String(c.id);
    const cEnrolls = enrollsRes.rows.filter((e) => String(e.cohort_id) === cid);
    const cQuizzes = quizAttemptsRes.rows.filter((q) => String(q.cohort_id) === cid);
    const cSubs = submissionsRes.rows.filter((s) => String(s.cohort_id) === cid);
    const assignmentsCount = Number(c.assignments_count ?? 0);

    let completed = 0;
    let active = 0;
    let notStarted = 0;
    let progSum = 0;

    for (const e of cEnrolls) {
      const pct = Number(e.progress_percent ?? 0);
      const st = String(e.status);
      progSum += pct;
      if (st === "completed" || pct >= 100) completed += 1;
      else if (pct > 0) active += 1;
      else notStarted += 1;
    }

    const avgCompletion =
      cEnrolls.length > 0 ? Math.round(progSum / cEnrolls.length) : 0;
    const avgQuizScore =
      cQuizzes.length > 0
        ? Math.round(
            cQuizzes.reduce((sum, q) => sum + Number(q.pct ?? 0), 0) /
              cQuizzes.length
          )
        : 0;
    const expectedSubs = cEnrolls.length * assignmentsCount;
    const subRate =
      expectedSubs > 0
        ? Math.min(100, Math.round((cSubs.length / expectedSubs) * 100))
        : 0;

    totalEnrolled += cEnrolls.length;
    activeLearners += active;
    completedLearners += completed;
    notStartedLearners += notStarted;
    totalProgressSum += progSum;
    totalExpectedSubmissions += expectedSubs;
    totalActualSubmissions += cSubs.length;

    return {
      cohortId: cid,
      cohortName: String(c.name),
      programName: String(c.program_name),
      lessonsCount: Number(c.lessons_count ?? 0),
      enrolledCount: cEnrolls.length,
      activeCount: active,
      completedCount: completed,
      notStartedCount: notStarted,
      averageCompletionPercent: avgCompletion,
      averageQuizScorePercent: avgQuizScore,
      assignmentSubmissionRatePercent: subRate,
      certificatesIssued: Number(c.certs_count ?? 0),
    };
  });

  const averageCompletionPercent =
    totalEnrolled > 0 ? Math.round(totalProgressSum / totalEnrolled) : 0;
  const averageQuizScorePercent =
    quizAttemptsRes.rows.length > 0
      ? Math.round(
          quizAttemptsRes.rows.reduce((sum, q) => sum + Number(q.pct ?? 0), 0) /
            quizAttemptsRes.rows.length
        )
      : 0;
  const assignmentSubmissionRatePercent =
    totalExpectedSubmissions > 0
      ? Math.min(
          100,
          Math.round((totalActualSubmissions / totalExpectedSubmissions) * 100)
        )
      : 0;

  return {
    kpis: {
      totalEnrolled,
      activeLearners,
      completedLearners,
      notStartedLearners,
      averageCompletionPercent,
      averageQuizScorePercent,
      assignmentSubmissionRatePercent,
    },
    cohorts: cohortBreakdown,
    filterOptions,
  };
}
