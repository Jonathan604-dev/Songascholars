// Phase 7: Cohort Learning Delivery service (Participant & Mentor portals + strict anti-IDOR guards).
import crypto from "node:crypto";
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { realtimeService } from "./realtime.service.js";

export interface LearningServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: LearningServiceDeps | null = null;

export function setLearningServiceDeps(deps: LearningServiceDeps | null): void {
  customDeps = deps;
}

function getDeps(): LearningServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

/**
 * Strict cohort-level authorization guard (anti-IDOR).
 * - participant: must be enrolled in `enrollments`
 * - mentor: must be assigned in `cohort_mentors`
 * - coordinator / manager: cohort's parent program must be in `assignedProgramIds`
 * - admin / super_admin: allowed across all cohorts
 */
export async function assertCohortAccess(
  user: AuthenticatedRequestUser,
  cohortId: string
): Promise<void> {
  const { query } = getDeps();

  if (user.role === "admin" || user.role === "super_admin") {
    return;
  }

  if (user.role === "participant" || user.role === "applicant") {
    const res = await query<{ id: string }>(
      "SELECT id FROM enrollments WHERE participant_id = $1 AND cohort_id = $2",
      [user.id, cohortId]
    );
    if (res.rows.length === 0) {
      throw new ForbiddenError("You are not enrolled in this cohort");
    }
    return;
  }

  if (user.role === "mentor") {
    const res = await query<{ cohort_id: string }>(
      "SELECT cohort_id FROM cohort_mentors WHERE cohort_id = $1 AND mentor_id = $2",
      [cohortId, user.id]
    );
    if (res.rows.length === 0) {
      throw new ForbiddenError("You are not assigned as a mentor for this cohort");
    }
    return;
  }

  if (user.role === "coordinator" || user.role === "manager") {
    const res = await query<{ program_id: string }>(
      `
        SELECT a.program_id
        FROM cohorts c
        INNER JOIN program_activities a ON a.id = c.activity_id
        WHERE c.id = $1
      `,
      [cohortId]
    );
    const programId = res.rows[0]?.program_id;
    if (!programId || !user.assignedProgramIds.includes(programId)) {
      throw new ForbiddenError("You are not assigned to this cohort's program");
    }
    return;
  }

  throw new ForbiddenError("You do not have access to cohort learning resources");
}

async function recomputeParticipantProgress(
  tx: QueryExecutor,
  participantId: string,
  cohortId: string
): Promise<number> {
  const [attRes, sessionTotalRes, workRes] = await Promise.all([
    tx.query<{ present_count: number; total_count: number }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'excused'))::int AS present_count,
          COUNT(*)::int AS total_count
        FROM attendance_records ar
        INNER JOIN training_sessions ts ON ts.id = ar.session_id
        WHERE ar.participant_id = $1 AND ts.cohort_id = $2 AND ts.status <> 'cancelled'
      `,
      [participantId, cohortId]
    ),
    // Sessions still to come count too, or attending the first of ten would read as 100%
    tx.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM training_sessions WHERE cohort_id = $1 AND status <> 'cancelled'",
      [cohortId]
    ),
    // Course work is lessons finished, quizzes passed and assignments handed in
    tx.query<{ total: number; done: number }>(
      `
        SELECT
          (
            (SELECT COUNT(*) FROM learning_materials WHERE cohort_id = $2)
            + (SELECT COUNT(*) FROM course_quizzes WHERE cohort_id = $2)
            + (SELECT COUNT(*) FROM assignments WHERE cohort_id = $2)
          )::int AS total,
          (
            (
              SELECT COUNT(*)
              FROM material_completions mc
              INNER JOIN learning_materials lm ON lm.id = mc.material_id
              WHERE mc.participant_id = $1 AND lm.cohort_id = $2
            )
            + (
              SELECT COUNT(DISTINCT qa.quiz_id)
              FROM quiz_attempts qa
              INNER JOIN course_quizzes q ON q.id = qa.quiz_id
              WHERE qa.participant_id = $1 AND q.cohort_id = $2 AND qa.passed
            )
            + (
              SELECT COUNT(DISTINCT s.assignment_id)
              FROM submissions s
              INNER JOIN assignments asg ON asg.id = s.assignment_id
              WHERE s.participant_id = $1 AND asg.cohort_id = $2
                AND s.status IN ('submitted', 'late', 'graded', 'under_review')
            )
          )::int AS done
      `,
      [participantId, cohortId]
    ),
  ]);

  const attTotal = Math.max(
    Number(attRes.rows[0]?.total_count ?? 0),
    Number(sessionTotalRes.rows[0]?.count ?? 0)
  );
  const attPresent = Number(attRes.rows[0]?.present_count ?? 0);
  const matTotal = Number(workRes.rows[0]?.total ?? 0);
  const matDone = Number(workRes.rows[0]?.done ?? 0);

  const attPct = attTotal > 0 ? (attPresent / attTotal) * 100 : 0;
  const matPct = matTotal > 0 ? (matDone / matTotal) * 100 : 0;

  let progress = 0;
  if (attTotal > 0 && matTotal > 0) {
    progress = Math.round(attPct * 0.6 + matPct * 0.4);
  } else if (attTotal > 0) {
    progress = Math.round(attPct);
  } else if (matTotal > 0) {
    progress = Math.round(matPct);
  }
  progress = Math.max(0, Math.min(100, progress));

  await tx.query(
    `
      UPDATE enrollments
      SET progress_percent = $1, updated_at = NOW()
      WHERE participant_id = $2 AND cohort_id = $3
    `,
    [progress, participantId, cohortId]
  );

  return progress;
}

export async function getMyCohorts(user: AuthenticatedRequestUser) {
  const { query } = getDeps();

  if (user.role === "participant") {
    const res = await query(
      `
        SELECT c.id, c.name, c.start_date, c.end_date, c.location, c.capacity, c.status,
               e.status AS enrollment_status, e.progress_percent
        FROM enrollments e
        INNER JOIN cohorts c ON c.id = e.cohort_id
        WHERE e.participant_id = $1
        ORDER BY c.start_date DESC
      `,
      [user.id]
    );
    return res.rows;
  }

  if (user.role === "mentor") {
    const res = await query(
      `
        SELECT c.id, c.name, c.start_date, c.end_date, c.location, c.capacity, c.status,
               COUNT(e.id)::int AS enrolled_count
        FROM cohort_mentors cm
        INNER JOIN cohorts c ON c.id = cm.cohort_id
        LEFT JOIN enrollments e ON e.cohort_id = c.id AND e.status = 'active'
        WHERE cm.mentor_id = $1
        GROUP BY c.id
        ORDER BY c.start_date DESC
      `,
      [user.id]
    );
    return res.rows;
  }

  const res = await query(
    `
      SELECT c.id, c.name, c.start_date, c.end_date, c.location, c.capacity, c.status,
             a.program_id
      FROM cohorts c
      INNER JOIN program_activities a ON a.id = c.activity_id
      ORDER BY c.start_date DESC
      LIMIT 100
    `
  );
  return res.rows;
}

export async function getCohortProgress(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();

  const enrRes = await query<{
    status: string;
    progress_percent: number;
  }>(
    "SELECT status, progress_percent FROM enrollments WHERE participant_id = $1 AND cohort_id = $2",
    [user.id, cohortId]
  );

  const [attRes, matRes, subRes] = await Promise.all([
    query<{ present_count: number; total_count: number }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'excused'))::int AS present_count,
          COUNT(*)::int AS total_count
        FROM attendance_records ar
        INNER JOIN training_sessions ts ON ts.id = ar.session_id
        WHERE ar.participant_id = $1 AND ts.cohort_id = $2
      `,
      [user.id, cohortId]
    ),
    query<{ completed: number }>(
      `
        SELECT COUNT(*)::int AS completed
        FROM material_completions mc
        INNER JOIN learning_materials lm ON lm.id = mc.material_id
        WHERE mc.participant_id = $1 AND lm.cohort_id = $2
      `,
      [user.id, cohortId]
    ),
    query<{ graded: number; avg_score: number | null }>(
      `
        SELECT COUNT(*) FILTER (WHERE s.status = 'graded')::int AS graded,
               AVG(s.score)::float AS avg_score
        FROM submissions s
        INNER JOIN assignments a ON a.id = s.assignment_id
        WHERE s.participant_id = $1 AND a.cohort_id = $2
      `,
      [user.id, cohortId]
    ),
  ]);

  const totalAtt = Number(attRes.rows[0]?.total_count ?? 0);
  const presentAtt = Number(attRes.rows[0]?.present_count ?? 0);

  return {
    cohortId,
    enrollmentStatus: enrRes.rows[0]?.status ?? "active",
    progressPercent: Number(enrRes.rows[0]?.progress_percent ?? 0),
    attendancePercent:
      totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 100) : 0,
    completedMaterials: Number(matRes.rows[0]?.completed ?? 0),
    gradedAssignments: Number(subRes.rows[0]?.graded ?? 0),
    averageAssignmentScore: subRes.rows[0]?.avg_score ?? null,
  };
}

// ============================================================================
// TRAINING SESSIONS & ATOMIC BATCH ATTENDANCE
// ============================================================================

export async function listSessions(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();
  const res = await query(
    `
      SELECT id, cohort_id, title, date, start_time, end_time, location,
             meeting_link, trainer_id, status, reschedule_reason, created_at
      FROM training_sessions
      WHERE cohort_id = $1
      ORDER BY date ASC, start_time ASC
    `,
    [cohortId]
  );
  return res.rows;
}

function assertSessionTimes(startTime: string, endTime: string): void {
  const clock = (time: string) => time.padStart(5, "0").slice(0, 5);
  if (clock(endTime) <= clock(startTime)) {
    throw new ValidationError("The end time must be after the start time");
  }
}

/** Tells the learners and mentors of a cohort about a change to a session. */
async function notifyCohortAboutSession(
  tx: QueryExecutor,
  input: { cohortId: string; actorId: string; title: string; body: string }
): Promise<string[]> {
  const res = await tx.query<{ user_id: string }>(
    `
      INSERT INTO notifications (user_id, title, body, category, link)
      SELECT people.user_id, $2::varchar, $3::text, 'Training', people.link
      FROM (
        SELECT participant_id AS user_id, '/applicant/sessions' AS link
        FROM enrollments WHERE cohort_id = $1 AND status = 'active'
        UNION
        SELECT mentor_id, '/mentor/sessions'
        FROM cohort_mentors WHERE cohort_id = $1
      ) people
      WHERE people.user_id <> $4
      RETURNING user_id
    `,
    [input.cohortId, input.title, input.body, input.actorId]
  );
  return res.rows.map((r) => r.user_id);
}

function broadcastNotifications(userIds: string[]): void {
  if (userIds.length === 0) return;
  realtimeService.broadcastInvalidation({
    rooms: userIds.map((id) => `user:${id}`),
    entity: "notifications",
    scope: "user",
    ids: userIds,
  });
}

export async function createSession(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    location?: string;
    meetingLink?: string;
    trainerId?: string;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  assertSessionTimes(input.startTime, input.endTime);
  const { transaction } = getDeps();

  const { res, notified } = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO training_sessions (
          cohort_id, title, date, start_time, end_time, location, meeting_link, trainer_id, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'scheduled')
        RETURNING *
      `,
      [
        input.cohortId,
        input.title,
        input.date,
        input.startTime,
        input.endTime,
        input.location ?? null,
        input.meetingLink ?? null,
        input.trainerId ?? user.id,
      ]
    );
    const notified = await notifyCohortAboutSession(tx, {
      cohortId: input.cohortId,
      actorId: user.id,
      title: `New session: ${input.title}`,
      body: `${input.title} is on ${input.date}, ${input.startTime.slice(0, 5)}–${input.endTime.slice(0, 5)}${input.location ? ` at ${input.location}` : ""}.`,
  });
  return { res, notified };
  });
  broadcastNotifications(notified);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`],
    entity: "learning",
    scope: "cohort",
    ids: res.rows[0]?.id ? [res.rows[0].id] : undefined,
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function updateSession(
  user: AuthenticatedRequestUser,
  sessionId: string,
  patch: {
    title?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    location?: string;
    meetingLink?: string;
    status?: string;
    rescheduleReason?: string;
  }
) {
  const { query, transaction } = getDeps();
  const existingRes = await query<{
    id: string;
    cohort_id: string;
    start_time: string;
    end_time: string;
  }>(
    "SELECT id, cohort_id, start_time, end_time FROM training_sessions WHERE id = $1",
    [sessionId]
  );
  const session = existingRes.rows[0];
  if (!session) throw new NotFoundError("Training session not found");

  await assertCohortAccess(user, session.cohort_id);

  if (patch.status === "rescheduled" && !patch.rescheduleReason?.trim()) {
    throw new ValidationError(
      "A rescheduleReason is required when rescheduling a training session"
    );
  }

  if (patch.startTime || patch.endTime) {
    assertSessionTimes(
      patch.startTime ?? session.start_time,
      patch.endTime ?? session.end_time
    );
  }

  const { updated, notified } = await transaction(async (tx) => {
    const updated = await tx.query<{
      title: string;
      date: string | Date;
      start_time: string;
      end_time: string;
    }>(
      `
        UPDATE training_sessions
        SET title = COALESCE($1, title),
            date = COALESCE($2, date),
            start_time = COALESCE($3, start_time),
            end_time = COALESCE($4, end_time),
            location = COALESCE($5, location),
            meeting_link = COALESCE($6, meeting_link),
            status = COALESCE($7, status),
            reschedule_reason = COALESCE($8, reschedule_reason),
            updated_at = NOW()
        WHERE id = $9
        RETURNING *, date::text AS date
      `,
      [
        patch.title ?? null,
        patch.date ?? null,
        patch.startTime ?? null,
        patch.endTime ?? null,
        patch.location ?? null,
        patch.meetingLink ?? null,
        patch.status ?? null,
        patch.rescheduleReason ?? null,
        session.id,
      ]
    );
    const row = updated.rows[0];
    const reason = patch.rescheduleReason?.trim();
    let notified: string[] = [];
    if (row && (patch.status === "rescheduled" || patch.status === "cancelled")) {
      const cancelled = patch.status === "cancelled";
      notified = await notifyCohortAboutSession(tx, {
        cohortId: session.cohort_id,
        actorId: user.id,
        title: `${cancelled ? "Session cancelled" : "Session moved"}: ${row.title}`,
        body: cancelled
          ? `${row.title} on ${String(row.date)} will not take place.`
          : `${row.title} is now on ${String(row.date)}, ${row.start_time.slice(0, 5)}–${row.end_time.slice(0, 5)}.${reason ? ` Reason: ${reason}` : ""}`,
      });
    }
    return { updated, notified };
  });
  broadcastNotifications(notified);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${session.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    ids: [session.id],
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return updated.rows[0];
}

export async function getSessionAttendance(
  user: AuthenticatedRequestUser,
  sessionId: string
) {
  const { query } = getDeps();
  const sessRes = await query<{ cohort_id: string }>(
    "SELECT cohort_id FROM training_sessions WHERE id = $1",
    [sessionId]
  );
  const sess = sessRes.rows[0];
  if (!sess) throw new NotFoundError("Training session not found");
  await assertCohortAccess(user, sess.cohort_id);

  const res = await query(
    `
      SELECT id, session_id, participant_id, status, note, marked_by, updated_at
      FROM attendance_records
      WHERE session_id = $1
    `,
    [sessionId]
  );
  return res.rows;
}

export async function upsertBatchAttendance(
  user: AuthenticatedRequestUser,
  sessionId: string,
  records: Array<{ participantId: string; status: string; note?: string }>
) {
  const { query, transaction } = getDeps();
  const sessRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM training_sessions WHERE id = $1",
    [sessionId]
  );
  const sess = sessRes.rows[0];
  if (!sess) throw new NotFoundError("Training session not found");
  await assertCohortAccess(user, sess.cohort_id);

  const progressUpdates: Array<{ participantId: string; progressPercent: number }> = [];

  await transaction(async (tx) => {
    for (const rec of records) {
      await tx.query(
        `
          INSERT INTO attendance_records (session_id, participant_id, status, note, marked_by)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (session_id, participant_id) DO UPDATE
          SET status = EXCLUDED.status,
              note = EXCLUDED.note,
              marked_by = EXCLUDED.marked_by,
              updated_at = NOW()
        `,
        [sess.id, rec.participantId, rec.status, rec.note ?? null, user.id]
      );

      const progressPercent = await recomputeParticipantProgress(
        tx,
        rec.participantId,
        sess.cohort_id
      );
      progressUpdates.push({ participantId: rec.participantId, progressPercent });
    }
  });

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${sess.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    ids: [sess.id],
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return {
    sessionId: sess.id,
    updatedCount: records.length,
    progressUpdates,
  };
}

// ============================================================================
// LEARNING MATERIALS
// ============================================================================

export async function listMaterials(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();
  const res = await query(
    `
      SELECT lm.id, lm.cohort_id, lm.chapter_id, lm.title, lm.type, lm.category, lm.url, lm.media_id,
             lm.module_name, lm.lesson_order, lm.description, lm.content_markdown,
             lm.video_thumbnail_url, lm.video_transcript, lm.video_captions_url,
             lm.practical_instructions, lm.learning_objectives, lm.is_locked,
             lm.duration_minutes, lm.added_by, lm.added_at,
             (SELECT COUNT(*)::int FROM lesson_resources lr WHERE lr.lesson_id = lm.id) AS resource_count
      FROM learning_materials lm
      WHERE lm.cohort_id = $1
      ORDER BY lm.lesson_order ASC, lm.added_at ASC
    `,
    [cohortId]
  );
  return res.rows;
}

export async function createMaterial(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    chapterId?: string;
    title: string;
    type: string;
    category?: string;
    url?: string;
    mediaId?: string;
    moduleName?: string;
    lessonOrder?: number;
    description?: string;
    contentMarkdown?: string;
    videoThumbnailUrl?: string;
    videoTranscript?: string;
    videoCaptionsUrl?: string;
    practicalInstructions?: string;
    learningObjectives?: string[];
    isLocked?: boolean;
    durationMinutes?: number;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();

  let resolvedModuleName = input.moduleName?.trim() || "Chapter 1";
  let resolvedChapterId: string | null = null;
  if (input.chapterId) {
    const chapRes = await query<{ id: string; title: string }>(
      "SELECT id, title FROM course_chapters WHERE id = $1 AND cohort_id = $2",
      [input.chapterId, input.cohortId]
    );
    const chapter = chapRes.rows[0];
    if (!chapter) {
      throw new NotFoundError("Chapter not found in this cohort");
    }
    resolvedChapterId = chapter.id;
    resolvedModuleName = chapter.title;
  }

  let resolvedOrder = input.lessonOrder;
  if (!resolvedOrder) {
    const maxRes = await query<{ max_order: number }>(
      resolvedChapterId
        ? "SELECT COALESCE(MAX(lesson_order), 0)::int AS max_order FROM learning_materials WHERE cohort_id = $1 AND chapter_id = $2"
        : "SELECT COALESCE(MAX(lesson_order), 0)::int AS max_order FROM learning_materials WHERE cohort_id = $1",
      resolvedChapterId ? [input.cohortId, resolvedChapterId] : [input.cohortId]
    );
    resolvedOrder = (maxRes.rows[0]?.max_order ?? 0) + 1;
  }

  const res = await query<{ id: string }>(
    `
      INSERT INTO learning_materials (
        cohort_id, chapter_id, title, type, category, url, media_id, added_by,
        module_name, lesson_order, description, content_markdown,
        video_thumbnail_url, video_transcript, video_captions_url,
        practical_instructions, learning_objectives, is_locked, duration_minutes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::text[], $18, $19)
      RETURNING *
    `,
    [
      input.cohortId,
      resolvedChapterId,
      input.title.trim(),
      input.type,
      input.category?.trim() || "Course Lesson",
      input.url ?? null,
      input.mediaId ?? null,
      user.id,
      resolvedModuleName,
      resolvedOrder,
      input.description?.trim() || null,
      input.contentMarkdown ?? null,
      input.videoThumbnailUrl?.trim() || null,
      input.videoTranscript ?? null,
      input.videoCaptionsUrl?.trim() || null,
      input.practicalInstructions ?? null,
      input.learningObjectives ?? [],
      input.isLocked ?? false,
      input.durationMinutes ?? null,
    ]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function updateMaterial(
  user: AuthenticatedRequestUser,
  materialId: string,
  input: {
    chapterId?: string | null;
    title?: string;
    type?: string;
    category?: string;
    url?: string | null;
    mediaId?: string | null;
    moduleName?: string;
    lessonOrder?: number;
    description?: string | null;
    contentMarkdown?: string | null;
    videoThumbnailUrl?: string | null;
    videoTranscript?: string | null;
    videoCaptionsUrl?: string | null;
    practicalInstructions?: string | null;
    learningObjectives?: string[];
    isLocked?: boolean;
    durationMinutes?: number | null;
  }
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [materialId]
  );
  const mat = existing.rows[0];
  if (!mat) throw new NotFoundError("Learning material not found");
  await assertCohortAccess(user, mat.cohort_id);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.chapterId !== undefined) {
    if (input.chapterId === null) {
      params.push(null);
      sets.push(`chapter_id = $${params.length}`);
    } else {
      const chapRes = await query<{ id: string; title: string }>(
        "SELECT id, title FROM course_chapters WHERE id = $1 AND cohort_id = $2",
        [input.chapterId, mat.cohort_id]
      );
      const chap = chapRes.rows[0];
      if (!chap) throw new NotFoundError("Chapter not found in this cohort");
      params.push(chap.id);
      sets.push(`chapter_id = $${params.length}`);
      if (input.moduleName === undefined) {
        params.push(chap.title);
        sets.push(`module_name = $${params.length}`);
      }
    }
  }
  if (input.title !== undefined) {
    params.push(input.title.trim());
    sets.push(`title = $${params.length}`);
  }
  if (input.type !== undefined) {
    params.push(input.type);
    sets.push(`type = $${params.length}`);
  }
  if (input.category !== undefined) {
    params.push(input.category.trim());
    sets.push(`category = $${params.length}`);
  }
  if (input.url !== undefined) {
    params.push(input.url ? input.url.trim() : null);
    sets.push(`url = $${params.length}`);
  }
  if (input.mediaId !== undefined) {
    params.push(input.mediaId ?? null);
    sets.push(`media_id = $${params.length}`);
  }
  if (input.moduleName !== undefined) {
    params.push(input.moduleName.trim());
    sets.push(`module_name = $${params.length}`);
  }
  if (input.lessonOrder !== undefined) {
    params.push(input.lessonOrder);
    sets.push(`lesson_order = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description ? input.description.trim() : null);
    sets.push(`description = $${params.length}`);
  }
  if (input.contentMarkdown !== undefined) {
    params.push(input.contentMarkdown ?? null);
    sets.push(`content_markdown = $${params.length}`);
  }
  if (input.videoThumbnailUrl !== undefined) {
    params.push(input.videoThumbnailUrl ? input.videoThumbnailUrl.trim() : null);
    sets.push(`video_thumbnail_url = $${params.length}`);
  }
  if (input.videoTranscript !== undefined) {
    params.push(input.videoTranscript ?? null);
    sets.push(`video_transcript = $${params.length}`);
  }
  if (input.videoCaptionsUrl !== undefined) {
    params.push(input.videoCaptionsUrl ? input.videoCaptionsUrl.trim() : null);
    sets.push(`video_captions_url = $${params.length}`);
  }
  if (input.practicalInstructions !== undefined) {
    params.push(input.practicalInstructions ?? null);
    sets.push(`practical_instructions = $${params.length}`);
  }
  if (input.learningObjectives !== undefined) {
    params.push(input.learningObjectives);
    sets.push(`learning_objectives = $${params.length}::text[]`);
  }
  if (input.isLocked !== undefined) {
    params.push(input.isLocked);
    sets.push(`is_locked = $${params.length}`);
  }
  if (input.durationMinutes !== undefined) {
    params.push(input.durationMinutes ?? null);
    sets.push(`duration_minutes = $${params.length}`);
  }

  if (sets.length === 0) {
    throw new ValidationError("No lesson fields provided to update");
  }

  params.push(materialId);
  const res = await query(
    `UPDATE learning_materials SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`,
    params
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${mat.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function duplicateMaterial(
  user: AuthenticatedRequestUser,
  materialId: string
) {
  const { query } = getDeps();

  const existing = await query<Record<string, unknown>>(
    "SELECT * FROM learning_materials WHERE id = $1",
    [materialId]
  );
  const src = existing.rows[0];
  if (!src) throw new NotFoundError("Learning material not found");
  const cohortId = String(src.cohort_id);
  await assertCohortAccess(user, cohortId);

  const chapterId = src.chapter_id ? String(src.chapter_id) : null;
  const maxRes = await query<{ max_order: number }>(
    chapterId
      ? "SELECT COALESCE(MAX(lesson_order), 0)::int AS max_order FROM learning_materials WHERE cohort_id = $1 AND chapter_id = $2"
      : "SELECT COALESCE(MAX(lesson_order), 0)::int AS max_order FROM learning_materials WHERE cohort_id = $1",
    chapterId ? [cohortId, chapterId] : [cohortId]
  );
  const nextOrder = (maxRes.rows[0]?.max_order ?? 0) + 1;

  const res = await query(
    `
      INSERT INTO learning_materials (
        cohort_id, chapter_id, title, type, category, url, media_id, added_by,
        module_name, lesson_order, description, content_markdown,
        video_thumbnail_url, video_transcript, video_captions_url,
        practical_instructions, learning_objectives, is_locked, duration_minutes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::text[], $18, $19)
      RETURNING *
    `,
    [
      cohortId,
      chapterId,
      `${String(src.title)} (Copy)`,
      String(src.type),
      String(src.category ?? "Course Lesson"),
      src.url ?? null,
      src.media_id ?? null,
      user.id,
      String(src.module_name ?? "Chapter 1"),
      nextOrder,
      src.description ?? null,
      src.content_markdown ?? null,
      src.video_thumbnail_url ?? null,
      src.video_transcript ?? null,
      src.video_captions_url ?? null,
      src.practical_instructions ?? null,
      Array.isArray(src.learning_objectives) ? src.learning_objectives : [],
      Boolean(src.is_locked ?? false),
      src.duration_minutes ?? null,
    ]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function reorderMaterials(
  user: AuthenticatedRequestUser,
  cohortId: string,
  orderedIds: string[],
  chapterId?: string
) {
  await assertCohortAccess(user, cohortId);
  const { transaction } = getDeps();

  await transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      if (chapterId) {
        await tx.query(
          `
            UPDATE learning_materials
            SET lesson_order = $1, chapter_id = $2
            WHERE id = $3 AND cohort_id = $4
          `,
          [i + 1, chapterId, orderedIds[i], cohortId]
        );
      } else {
        await tx.query(
          `
            UPDATE learning_materials
            SET lesson_order = $1
            WHERE id = $2 AND cohort_id = $3
          `,
          [i + 1, orderedIds[i], cohortId]
        );
      }
    }
  });

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return listMaterials(user, cohortId);
}

export async function deleteMaterial(
  user: AuthenticatedRequestUser,
  materialId: string
) {
  const { query } = getDeps();
  const res = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [materialId]
  );
  const mat = res.rows[0];
  if (!mat) throw new NotFoundError("Learning material not found");
  await assertCohortAccess(user, mat.cohort_id);

  await query("DELETE FROM learning_materials WHERE id = $1", [mat.id]);
  return { deleted: true };
}

/**
 * Chapters a learner cannot open yet because an earlier chapter still has a
 * quiz to pass or an assignment to hand in. Empty unless the course turned on
 * "Require module assessments to unlock next module".
 */
async function getGatedChapterIds(
  queryFn: ReturnType<typeof getDeps>["query"],
  participantId: string,
  cohortId: string
): Promise<Set<string>> {
  const ruleRes = await queryFn<{ gated: boolean | null }>(
    `
      SELECT (
        SELECT (o.course_meta_json->'completionRules'->>'requireModuleGate')::boolean
        FROM opportunities o
        WHERE o.activity_id = c.activity_id OR o.program_id = pa.program_id
        ORDER BY (o.activity_id = c.activity_id) DESC, o.updated_at DESC
        LIMIT 1
      ) AS gated
      FROM cohorts c
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      WHERE c.id = $1
    `,
    [cohortId]
  );
  if (!ruleRes.rows[0]?.gated) return new Set();

  const chapters = await queryFn<{ id: string; unfinished: number }>(
    `
      SELECT ch.id,
        (
          (SELECT COUNT(*) FROM course_quizzes q
           LEFT JOIN learning_materials lm ON lm.id = q.lesson_id
           WHERE COALESCE(q.chapter_id, lm.chapter_id) = ch.id
             AND NOT EXISTS (
               SELECT 1 FROM quiz_attempts qa
               WHERE qa.quiz_id = q.id AND qa.participant_id = $2 AND qa.passed = TRUE
             ))
          +
          (SELECT COUNT(*) FROM assignments a
           LEFT JOIN learning_materials lm ON lm.id = a.lesson_id
           WHERE COALESCE(a.chapter_id, lm.chapter_id) = ch.id
             AND NOT EXISTS (
               SELECT 1 FROM submissions s
               WHERE s.assignment_id = a.id AND s.participant_id = $2
                 AND s.status IN ('submitted', 'late', 'graded', 'under_review')
             ))
        )::int AS unfinished
      FROM course_chapters ch
      WHERE ch.cohort_id = $1
      ORDER BY ch.chapter_order ASC, ch.created_at ASC
    `,
    [cohortId, participantId]
  );
  const gated = new Set<string>();
  let blocked = false;
  for (const ch of chapters.rows) {
    if (blocked) gated.add(ch.id);
    if (Number(ch.unfinished) > 0) blocked = true;
  }
  return gated;
}

async function getOrderedCohortLessonIds(
  queryFn: ReturnType<typeof getDeps>["query"],
  cohortId: string
): Promise<Array<{ id: string; title: string }>> {
  const [chapRes, matRes] = await Promise.all([
    queryFn<{ id: string; title: string }>(
      `
        SELECT id, title
        FROM course_chapters
        WHERE cohort_id = $1
        ORDER BY chapter_order ASC, created_at ASC
      `,
      [cohortId]
    ),
    queryFn<{
      id: string;
      title: string;
      chapter_id: string | null;
      module_name: string | null;
      lesson_order: number | null;
    }>(
      `
        SELECT id, title, chapter_id, module_name, lesson_order
        FROM learning_materials
        WHERE cohort_id = $1
        ORDER BY lesson_order ASC, added_at ASC
      `,
      [cohortId]
    ),
  ]);

  const ordered: Array<{ id: string; title: string }> = [];
  const seen = new Set<string>();

  for (const ch of chapRes.rows) {
    for (const m of matRes.rows) {
      if (seen.has(m.id)) continue;
      if (m.chapter_id === ch.id || (!m.chapter_id && m.module_name === ch.title)) {
        seen.add(m.id);
        ordered.push({ id: m.id, title: m.title });
      }
    }
  }

  for (const m of matRes.rows) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    ordered.push({ id: m.id, title: m.title });
  }

  return ordered;
}

export async function completeMaterial(
  user: AuthenticatedRequestUser,
  materialId: string
) {
  const { query, transaction } = getDeps();
  const res = await query<{ id: string; cohort_id: string; chapter_id: string | null }>(
    "SELECT id, cohort_id, chapter_id FROM learning_materials WHERE id = $1",
    [materialId]
  );
  const mat = res.rows[0];
  if (!mat) throw new NotFoundError("Learning material not found");
  await assertCohortAccess(user, mat.cohort_id);

  if (mat.chapter_id) {
    const gated = await getGatedChapterIds(query, user.id, mat.cohort_id);
    if (gated.has(mat.chapter_id)) {
      throw new ValidationError(
        "Pass the quizzes and hand in the assignments of the earlier modules to unlock this one."
      );
    }
  }

  // Enforce sequential session progression: learners cannot skip ahead without finishing previous sessions
  const orderedLessons = await getOrderedCohortLessonIds(query, mat.cohort_id);
  const targetIdx = orderedLessons.findIndex((l) => l.id === mat.id);
  if (targetIdx > 0) {
    const completedRes = await query<{ material_id: string }>(
      `
        SELECT mc.material_id
        FROM material_completions mc
        INNER JOIN learning_materials lm ON lm.id = mc.material_id
        WHERE mc.participant_id = $1 AND lm.cohort_id = $2
      `,
      [user.id, mat.cohort_id]
    );
    const completedSet = new Set(completedRes.rows.map((r) => r.material_id));
    for (let i = 0; i < targetIdx; i += 1) {
      const prev = orderedLessons[i];
      if (prev && !completedSet.has(prev.id)) {
        throw new ValidationError(
          `You must complete Session ${i + 1} ("${prev.title}") before unlocking this session.`
        );
      }
    }
  }

  const progressPercent = await transaction(async (tx) => {
    await tx.query(
      `
        INSERT INTO material_completions (material_id, participant_id)
        VALUES ($1, $2)
        ON CONFLICT (material_id, participant_id) DO NOTHING
      `,
      [mat.id, user.id]
    );
    return recomputeParticipantProgress(tx, user.id, mat.cohort_id);
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `cohort:${mat.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  // Phase 10: Check automated course completion & certificate issuance rules
  const completionCheck = await evaluateCourseCompletionRules(user.id, mat.cohort_id).catch(
    () => null
  );

  return {
    materialId: mat.id,
    completed: true,
    progressPercent,
    courseCompleted: completionCheck?.eligible ?? false,
    certificateIssued: Boolean(completionCheck?.certificate),
  };
}

// ============================================================================
// ASSIGNMENTS & SUBMISSIONS (PHASE 6 EXTENDED)
// ============================================================================

function mapAssignmentRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    cohortId: String(row.cohort_id),
    chapterId: row.chapter_id ? String(row.chapter_id) : null,
    lessonId: row.lesson_id ? String(row.lesson_id) : null,
    title: String(row.title),
    description: String(row.description ?? ""),
    instructions: row.instructions ? String(row.instructions) : "",
    assignmentType: String(row.assignment_type ?? "written"),
    dueDate: String(row.due_date),
    maxScore: Number(row.max_score ?? 100),
    passingScore: Number(row.passing_score ?? 60),
    submissionFormat: String(row.submission_format ?? "text_or_file"),
    allowedFileTypes: Array.isArray(row.allowed_file_types)
      ? (row.allowed_file_types as unknown[]).map((v) => String(v))
      : ["pdf", "docx", "pptx", "zip", "png", "jpg"],
    maxFileSizeMb: Number(row.max_file_size_mb ?? 15),
    maxAttempts: Number(row.max_attempts ?? 2),
    latePolicy: String(row.late_policy ?? "allow_with_flag"),
    rubric: Array.isArray(row.rubric_json) ? row.rubric_json : [],
    resourceUrl: row.resource_url ? String(row.resource_url) : null,
    starterFiles: Array.isArray(row.starter_files_json) ? row.starter_files_json : [],
    submissionCount: Number(row.submission_count ?? 0),
    gradedCount: Number(row.graded_count ?? 0),
    lateCount: Number(row.late_count ?? 0),
    createdBy: String(row.created_by ?? ""),
    createdAt: String(row.created_at),
  };
}

export async function listAssignments(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();
  const res = await query<Record<string, unknown>>(
    `
      SELECT a.*,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id) AS submission_count,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id AND s.status = 'graded') AS graded_count,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id AND (s.is_late = TRUE OR s.status = 'late')) AS late_count
      FROM assignments a
      WHERE a.cohort_id = $1
      ORDER BY a.due_date ASC
    `,
    [cohortId]
  );
  return res.rows.map(mapAssignmentRow);
}

export async function createAssignment(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    chapterId?: string;
    lessonId?: string;
    title: string;
    description: string;
    instructions?: string;
    assignmentType?: string;
    dueDate: string;
    maxScore: number;
    passingScore?: number;
    submissionFormat?: string;
    allowedFileTypes?: string[];
    maxFileSizeMb?: number;
    maxAttempts?: number;
    latePolicy?: string;
    rubric?: Array<{ criterion: string; maxMarks: number; description?: string }>;
    resourceUrl?: string;
    starterFiles?: Array<{
      fileName: string;
      fileType?: string;
      sizeBytes?: number;
      url?: string;
      documentId?: string;
    }>;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  const res = await query<Record<string, unknown>>(
    `
      INSERT INTO assignments (
        cohort_id, chapter_id, lesson_id, title, description, instructions,
        assignment_type, due_date, max_score, passing_score, submission_format,
        allowed_file_types, max_file_size_mb, max_attempts, late_policy,
        rubric_json, resource_url, starter_files_json, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::text[], $13, $14, $15, $16::jsonb, $17, $18::jsonb, $19)
      RETURNING *, 0::int AS submission_count, 0::int AS graded_count, 0::int AS late_count
    `,
    [
      input.cohortId,
      input.chapterId ?? null,
      input.lessonId ?? null,
      input.title.trim(),
      input.description.trim(),
      input.instructions?.trim() || null,
      input.assignmentType ?? "written",
      input.dueDate,
      input.maxScore,
      input.passingScore ?? Math.round(input.maxScore * 0.6),
      input.submissionFormat ?? "text_or_file",
      input.allowedFileTypes ?? ["pdf", "docx", "pptx", "zip", "png", "jpg"],
      input.maxFileSizeMb ?? 15,
      input.maxAttempts ?? 2,
      input.latePolicy ?? "allow_with_flag",
      JSON.stringify(input.rubric ?? []),
      input.resourceUrl?.trim() || null,
      JSON.stringify(input.starterFiles ?? []),
      user.id,
    ]
  );

  const row = res.rows[0];
  if (!row) throw new NotFoundError("Assignment creation returned no row");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapAssignmentRow(row);
}

export async function updateAssignment(
  user: AuthenticatedRequestUser,
  assignmentId: string,
  input: {
    chapterId?: string | null;
    lessonId?: string | null;
    title?: string;
    description?: string;
    instructions?: string | null;
    assignmentType?: string;
    dueDate?: string;
    maxScore?: number;
    passingScore?: number;
    submissionFormat?: string;
    allowedFileTypes?: string[];
    maxFileSizeMb?: number;
    maxAttempts?: number;
    latePolicy?: string;
    rubric?: Array<{ criterion: string; maxMarks: number; description?: string }>;
    resourceUrl?: string | null;
    starterFiles?: Array<{
      fileName: string;
      fileType?: string;
      sizeBytes?: number;
      url?: string;
      documentId?: string;
    }>;
  }
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM assignments WHERE id = $1",
    [assignmentId]
  );
  const assign = existing.rows[0];
  if (!assign) throw new NotFoundError("Assignment not found");
  await assertCohortAccess(user, assign.cohort_id);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.chapterId !== undefined) {
    params.push(input.chapterId ?? null);
    sets.push(`chapter_id = $${params.length}`);
  }
  if (input.lessonId !== undefined) {
    params.push(input.lessonId ?? null);
    sets.push(`lesson_id = $${params.length}`);
  }
  if (input.title !== undefined) {
    params.push(input.title.trim());
    sets.push(`title = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description.trim());
    sets.push(`description = $${params.length}`);
  }
  if (input.instructions !== undefined) {
    params.push(input.instructions ? input.instructions.trim() : null);
    sets.push(`instructions = $${params.length}`);
  }
  if (input.assignmentType !== undefined) {
    params.push(input.assignmentType);
    sets.push(`assignment_type = $${params.length}`);
  }
  if (input.dueDate !== undefined) {
    params.push(input.dueDate);
    sets.push(`due_date = $${params.length}`);
  }
  if (input.maxScore !== undefined) {
    params.push(input.maxScore);
    sets.push(`max_score = $${params.length}`);
  }
  if (input.passingScore !== undefined) {
    params.push(input.passingScore);
    sets.push(`passing_score = $${params.length}`);
  }
  if (input.submissionFormat !== undefined) {
    params.push(input.submissionFormat);
    sets.push(`submission_format = $${params.length}`);
  }
  if (input.allowedFileTypes !== undefined) {
    params.push(input.allowedFileTypes);
    sets.push(`allowed_file_types = $${params.length}::text[]`);
  }
  if (input.maxFileSizeMb !== undefined) {
    params.push(input.maxFileSizeMb);
    sets.push(`max_file_size_mb = $${params.length}`);
  }
  if (input.maxAttempts !== undefined) {
    params.push(input.maxAttempts);
    sets.push(`max_attempts = $${params.length}`);
  }
  if (input.latePolicy !== undefined) {
    params.push(input.latePolicy);
    sets.push(`late_policy = $${params.length}`);
  }
  if (input.rubric !== undefined) {
    params.push(JSON.stringify(input.rubric));
    sets.push(`rubric_json = $${params.length}::jsonb`);
  }
  if (input.resourceUrl !== undefined) {
    params.push(input.resourceUrl ? input.resourceUrl.trim() : null);
    sets.push(`resource_url = $${params.length}`);
  }
  if (input.starterFiles !== undefined) {
    params.push(JSON.stringify(input.starterFiles));
    sets.push(`starter_files_json = $${params.length}::jsonb`);
  }

  if (sets.length === 0) {
    throw new ValidationError("No assignment fields provided to update");
  }

  params.push(assign.id);
  const res = await query<Record<string, unknown>>(
    `
      UPDATE assignments
      SET ${sets.join(", ")}
      WHERE id = $${params.length}
      RETURNING *,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = assignments.id) AS submission_count,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = assignments.id AND s.status = 'graded') AS graded_count,
        (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = assignments.id AND (s.is_late = TRUE OR s.status = 'late')) AS late_count
    `,
    params
  );

  const row = res.rows[0];
  if (!row) throw new NotFoundError("Assignment not found");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${assign.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapAssignmentRow(row);
}

export async function deleteAssignment(
  user: AuthenticatedRequestUser,
  assignmentId: string
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM assignments WHERE id = $1",
    [assignmentId]
  );
  const assign = existing.rows[0];
  if (!assign) throw new NotFoundError("Assignment not found");
  await assertCohortAccess(user, assign.cohort_id);

  await query("DELETE FROM assignments WHERE id = $1", [assign.id]);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${assign.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return { deleted: true, id: assign.id };
}

export async function listAssignmentSubmissions(
  user: AuthenticatedRequestUser,
  assignmentId: string
) {
  const { query } = getDeps();
  const assignRes = await query<{ id: string; cohort_id: string; max_score: number }>(
    "SELECT id, cohort_id, max_score FROM assignments WHERE id = $1",
    [assignmentId]
  );
  const assign = assignRes.rows[0];
  if (!assign) throw new NotFoundError("Assignment not found");
  await assertCohortAccess(user, assign.cohort_id);

  const isLearner = user.role === "participant" || user.role === "applicant";
  const res = await query<Record<string, unknown>>(
    `
      SELECT s.id, s.assignment_id, s.participant_id, s.status::text AS status,
             s.attempt_number, s.is_late, s.submitted_at, s.text_response,
             s.score, s.feedback, s.feedback_document_id, s.rubric_scores_json,
             s.graded_by, s.graded_at,
             CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
             u.email AS learner_email,
             fd.file_name AS feedback_file_name,
             COALESCE(
               (
                 SELECT json_agg(
                   json_build_object(
                     'id', ud.id,
                     'fileName', ud.file_name,
                     'mimeType', ud.mime_type,
                     'sizeBytes', ud.size_bytes
                   )
                 )
                 FROM uploaded_documents ud
                 WHERE ud.submission_id = s.id
               ),
               '[]'::json
             ) AS documents
      FROM submissions s
      INNER JOIN users u ON u.id = s.participant_id
      LEFT JOIN uploaded_documents fd ON fd.id = s.feedback_document_id
      WHERE s.assignment_id = $1
        ${isLearner ? "AND s.participant_id = $2" : ""}
      ORDER BY s.submitted_at DESC NULLS LAST
    `,
    isLearner ? [assign.id, user.id] : [assign.id]
  );

  return res.rows.map((r) => ({
    id: String(r.id),
    assignmentId: String(r.assignment_id),
    participantId: String(r.participant_id),
    learnerName: String(r.learner_name ?? "").trim(),
    learnerEmail: String(r.learner_email ?? ""),
    status: String(r.status),
    attemptNumber: Number(r.attempt_number ?? 1),
    isLate: Boolean(r.is_late ?? r.status === "late"),
    submittedAt: r.submitted_at ? String(r.submitted_at) : null,
    textResponse: r.text_response ? String(r.text_response) : "",
    score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
    maxScore: Number(assign.max_score ?? 100),
    feedback: r.feedback ? String(r.feedback) : "",
    feedbackDocumentId: r.feedback_document_id ? String(r.feedback_document_id) : null,
    feedbackFileName: r.feedback_file_name ? String(r.feedback_file_name) : null,
    rubricScores: (r.rubric_scores_json as Record<string, number>) ?? {},
    documents: Array.isArray(r.documents) ? r.documents : [],
    gradedAt: r.graded_at ? String(r.graded_at) : null,
  }));
}

export async function submitAssignment(
  user: AuthenticatedRequestUser,
  assignmentId: string,
  input: { textResponse?: string; documentId?: string }
) {
  const { query, transaction } = getDeps();
  const assignRes = await query<{
    id: string;
    cohort_id: string;
    due_date: string | Date;
    late_policy: string;
    max_attempts: number;
  }>(
    "SELECT id, cohort_id, due_date, late_policy, max_attempts FROM assignments WHERE id = $1",
    [assignmentId]
  );
  const assign = assignRes.rows[0];
  if (!assign) throw new NotFoundError("Assignment not found");
  await assertCohortAccess(user, assign.cohort_id);

  if (input.documentId) {
    const docRes = await query<{ id: string }>(
      "SELECT id FROM uploaded_documents WHERE id = $1 AND owner_id = $2",
      [input.documentId, user.id]
    );
    if (docRes.rows.length === 0) {
      throw new ForbiddenError("Attached document does not belong to you");
    }
  }

  const isLate = Date.now() > new Date(assign.due_date).getTime();
  if (isLate && assign.late_policy === "reject") {
    throw new ValidationError("Late submissions are not accepted for this assignment");
  }
  const status =
    isLate && assign.late_policy !== "allow_without_penalty" ? "late" : "submitted";

  const existingSub = await query<{ attempt_number: number }>(
    "SELECT attempt_number FROM submissions WHERE assignment_id = $1 AND participant_id = $2",
    [assign.id, user.id]
  );
  const prevAttempts = Number(existingSub.rows[0]?.attempt_number ?? 0);
  if (prevAttempts >= Number(assign.max_attempts ?? 2)) {
    throw new ValidationError(
      `Maximum submission attempts (${assign.max_attempts}) reached`
    );
  }

  const submission = await transaction(async (tx) => {
    const res = await tx.query<{ id: string; status: string }>(
      `
        INSERT INTO submissions (
          assignment_id, participant_id, status, attempt_number, is_late, submitted_at, text_response
        )
        VALUES ($1, $2, $3, 1, $4, NOW(), $5)
        ON CONFLICT (assignment_id, participant_id) DO UPDATE
        SET status = EXCLUDED.status,
            attempt_number = submissions.attempt_number + 1,
            is_late = EXCLUDED.is_late,
            submitted_at = NOW(),
            text_response = COALESCE(EXCLUDED.text_response, submissions.text_response)
        RETURNING *
      `,
      [assign.id, user.id, status, isLate, input.textResponse ?? null]
    );

    const sub = res.rows[0];
    if (sub && input.documentId) {
      await tx.query(
        "UPDATE uploaded_documents SET submission_id = $1 WHERE id = $2 AND owner_id = $3",
        [sub.id, input.documentId, user.id]
      );
    }
    await recomputeParticipantProgress(tx, user.id, assign.cohort_id);
    return sub;
  });

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${assign.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return submission;
}

async function notifyLearnerGraded(
  learnerId: string,
  message: { title: string; body: string; link: string }
): Promise<void> {
  // The grade is already saved, so a failed alert must not fail the grading
  await getDeps()
    .query(
      `
        INSERT INTO notifications (user_id, title, body, category, link)
        VALUES ($1, $2, $3, 'Training', $4)
      `,
      [learnerId, message.title, message.body, message.link]
    )
    .catch(() => undefined);
}

export async function gradeSubmission(
  user: AuthenticatedRequestUser,
  submissionId: string,
  input: {
    score: number;
    feedback?: string;
    feedbackDocumentId?: string | null;
    rubricScores?: Record<string, number>;
    status?: "graded" | "returned_for_revision" | "under_review";
  }
) {
  const { query } = getDeps();
  const subRes = await query<{
    id: string;
    participant_id: string;
    cohort_id: string;
    max_score: number;
  }>(
    `
      SELECT s.id, s.participant_id, a.cohort_id, a.max_score
      FROM submissions s
      INNER JOIN assignments a ON a.id = s.assignment_id
      WHERE s.id = $1
    `,
    [submissionId]
  );
  const sub = subRes.rows[0];
  if (!sub) throw new NotFoundError("Submission not found");
  await assertCohortAccess(user, sub.cohort_id);

  if (input.score > Number(sub.max_score)) {
    throw new ValidationError(
      `Score cannot exceed assignment maxScore (${sub.max_score})`
    );
  }

  const nextStatus = input.status ?? "graded";

  const updated = await query(
    `
      UPDATE submissions
      SET score = $1,
          feedback = $2,
          feedback_document_id = COALESCE($3, feedback_document_id),
          rubric_scores_json = COALESCE($4::jsonb, rubric_scores_json),
          status = $5::submission_status,
          graded_by = $6,
          graded_at = NOW()
      WHERE id = $7
      RETURNING *
    `,
    [
      input.score,
      input.feedback ?? null,
      input.feedbackDocumentId ?? null,
      input.rubricScores ? JSON.stringify(input.rubricScores) : null,
      nextStatus,
      user.id,
      sub.id,
    ]
  );

  await notifyLearnerGraded(sub.participant_id, {
    title: nextStatus === "returned_for_revision" ? "Your assignment was sent back" : "Your assignment was graded",
    body:
      nextStatus === "returned_for_revision"
        ? "Read the feedback, then hand in your work again."
        : `You scored ${input.score} out of ${sub.max_score}. Open it to read the feedback.`,
    link: "/applicant/assignments",
  });
  realtimeService.emitToRooms(
    [`user:${sub.participant_id}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    { category: "Training", submissionId: sub.id, score: input.score, status: nextStatus }
  );
  realtimeService.broadcastInvalidation({
    rooms: [`user:${sub.participant_id}`, `cohort:${sub.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return updated.rows[0];
}

// ============================================================================
// ASSESSMENTS, CERTIFICATES, ANONYMOUS-SAFE FEEDBACK, ANNOUNCEMENTS & DMs
// ============================================================================

export async function listAssessments(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();

  if (user.role === "participant") {
    const res = await query(
      `
        SELECT id, participant_id, cohort_id, evaluator_id, date, scores, notes, created_at
        FROM assessments
        WHERE cohort_id = $1 AND participant_id = $2
        ORDER BY date DESC
      `,
      [cohortId, user.id]
    );
    return res.rows;
  }

  const res = await query(
    `
      SELECT id, participant_id, cohort_id, evaluator_id, date, scores, notes, created_at
      FROM assessments
      WHERE cohort_id = $1
      ORDER BY date DESC
    `,
    [cohortId]
  );
  return res.rows;
}

export async function createAssessment(
  user: AuthenticatedRequestUser,
  input: {
    participantId: string;
    cohortId: string;
    date: string;
    scores: {
      communication: number;
      leadership: number;
      teamwork: number;
      technicalOrPreparation: number;
    };
    notes?: string;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  const res = await query(
    `
      INSERT INTO assessments (participant_id, cohort_id, evaluator_id, date, scores, notes)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6)
      RETURNING *
    `,
    [
      input.participantId,
      input.cohortId,
      user.id,
      input.date,
      JSON.stringify(input.scores),
      input.notes ?? null,
    ]
  );
  return res.rows[0];
}

export async function listCertificates(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  if (user.role === "participant") {
    const res = await query(
      "SELECT * FROM certificates WHERE participant_id = $1 ORDER BY created_at DESC",
      [user.id]
    );
    return res.rows;
  }
  const res = await query(
    "SELECT * FROM certificates ORDER BY created_at DESC LIMIT 200"
  );
  return res.rows;
}

export async function approveCertificate(
  user: AuthenticatedRequestUser,
  certId: string
) {
  const { query } = getDeps();
  const res = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM certificates WHERE id = $1",
    [certId]
  );
  const cert = res.rows[0];
  if (!cert) throw new NotFoundError("Certificate not found");
  await assertCohortAccess(user, cert.cohort_id);

  const updated = await query(
    "UPDATE certificates SET status = 'approved' WHERE id = $1 RETURNING *",
    [cert.id]
  );
  return updated.rows[0];
}

export async function issueCertificate(
  user: AuthenticatedRequestUser,
  certId: string
) {
  const { query } = getDeps();
  const res = await query<{ id: string; cohort_id: string; participant_id: string }>(
    "SELECT id, cohort_id, participant_id FROM certificates WHERE id = $1",
    [certId]
  );
  const cert = res.rows[0];
  if (!cert) throw new NotFoundError("Certificate not found");
  await assertCohortAccess(user, cert.cohort_id);

  const year = new Date().getUTCFullYear();
  const verificationCode = `SONGA-CERT-${year}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const updated = await query(
    `
      UPDATE certificates
      SET status = 'issued',
          issued_at = NOW(),
          verification_code = $1
      WHERE id = $2
      RETURNING *
    `,
    [verificationCode, cert.id]
  );

  realtimeService.emitToRooms(
    [`user:${cert.participant_id}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    { category: "Training", certificateId: cert.id, verificationCode }
  );

  return updated.rows[0];
}

export async function submitSessionFeedback(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    sessionId: string;
    rating: number;
    wentWell: string;
    couldImprove: string;
    anonymous: boolean;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  const res = await query(
    `
      INSERT INTO session_feedback (
        participant_id, cohort_id, session_id, rating, went_well, could_improve, anonymous
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, cohort_id, session_id, rating, went_well, could_improve, anonymous, created_at
    `,
    [
      user.id,
      input.cohortId,
      input.sessionId,
      input.rating,
      input.wentWell,
      input.couldImprove,
      input.anonymous,
    ]
  );
  return res.rows[0];
}

/**
 * CRITICAL PRIVACY INVARIANT:
 * Session feedback marked `anonymous = true` MUST strip `participant_id`,
 * `participant_name`, and `participant_email` in all Mentor/Coordinator/Manager/Admin reads!
 */
export async function listSessionFeedback(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();
  const res = await query<{
    id: string;
    participant_id: string;
    participant_name: string | null;
    participant_email: string | null;
    cohort_id: string;
    session_id: string;
    rating: number;
    went_well: string;
    could_improve: string;
    anonymous: boolean;
    created_at: string;
  }>(
    `
      SELECT sf.id, sf.participant_id,
             CONCAT(u.first_name, ' ', u.last_name) AS participant_name,
             u.email AS participant_email,
             sf.cohort_id, sf.session_id, sf.rating, sf.went_well,
             sf.could_improve, sf.anonymous, sf.created_at
      FROM session_feedback sf
      LEFT JOIN users u ON u.id = sf.participant_id
      WHERE sf.cohort_id = $1
      ORDER BY sf.created_at DESC
    `,
    [cohortId]
  );

  return res.rows.map((row) => {
    if (row.anonymous) {
      return {
        id: row.id,
        participantId: null,
        participantName: "Anonymous",
        participantEmail: null,
        cohortId: row.cohort_id,
        sessionId: row.session_id,
        rating: row.rating,
        wentWell: row.went_well,
        couldImprove: row.could_improve,
        anonymous: true,
        createdAt: row.created_at,
      };
    }
    return {
      id: row.id,
      participantId: row.participant_id,
      participantName: row.participant_name,
      participantEmail: row.participant_email,
      cohortId: row.cohort_id,
      sessionId: row.session_id,
      rating: row.rating,
      wentWell: row.went_well,
      couldImprove: row.could_improve,
      anonymous: false,
      createdAt: row.created_at,
    };
  });
}

export async function listAnnouncements(
  user: AuthenticatedRequestUser,
  cohortId?: string
) {
  if (cohortId) {
    await assertCohortAccess(user, cohortId);
  }
  const { query } = getDeps();
  if (user.role === "admin" || user.role === "super_admin") {
    const all = await query(
      `
        SELECT * FROM announcements
        WHERE $1::uuid IS NULL OR cohort_id = $1::uuid OR cohort_id IS NULL
        ORDER BY published_at DESC LIMIT 100
      `,
      [cohortId ?? null]
    );
    return all.rows;
  }

  // Everyone else sees only their own programs and cohorts, and learners
  // never see announcements meant for staff.
  const isLearner = user.role === "participant" || user.role === "applicant";
  const res = await query(
    `
      WITH mine AS (
        SELECT c.id AS cohort_id, pa.program_id
        FROM program_activities pa
        LEFT JOIN cohorts c ON c.activity_id = pa.id
        WHERE pa.program_id = ANY($2::uuid[])
           OR c.id IN (SELECT cohort_id FROM enrollments WHERE participant_id = $1)
           OR c.id IN (SELECT cohort_id FROM cohort_mentors WHERE mentor_id = $1)
      )
      SELECT an.* FROM announcements an
      WHERE ($3::boolean OR an.audience <> 'staff')
        AND ($4::uuid IS NULL OR an.cohort_id = $4::uuid OR an.cohort_id IS NULL)
        AND (
          an.cohort_id IN (SELECT cohort_id FROM mine)
          OR (an.cohort_id IS NULL
              AND (an.program_id IS NULL OR an.program_id IN (SELECT program_id FROM mine)))
        )
      ORDER BY an.published_at DESC LIMIT 100
    `,
    [user.id, isLearner ? [] : user.assignedProgramIds, !isLearner, cohortId ?? null]
  );
  return res.rows;
}

export async function createAnnouncement(
  user: AuthenticatedRequestUser,
  input: {
    programId?: string;
    cohortId?: string;
    title: string;
    body: string;
    audience: "all_participants" | "cohort" | "staff";
  }
) {
  if (input.audience === "cohort" && !input.cohortId) {
    throw new ValidationError("Choose the cohort this announcement is for");
  }
  if (input.cohortId) {
    await assertCohortAccess(user, input.cohortId);
  } else if (
    user.role !== "admin" &&
    user.role !== "super_admin" &&
    (!input.programId || !user.assignedProgramIds.includes(input.programId))
  ) {
    throw new ForbiddenError("You can only announce to programs you are assigned to");
  }
  const { transaction } = getDeps();
  const { res, notified } = await transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `
        INSERT INTO announcements (program_id, cohort_id, title, body, author_id, audience)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `,
      [
        input.programId ?? null,
        input.cohortId ?? null,
        input.title,
        input.body,
        user.id,
        input.audience,
      ]
    );
    const people = await tx.query<{ user_id: string }>(
      `
        WITH target AS (
          SELECT c.id AS cohort_id, pa.program_id
          FROM cohorts c
          INNER JOIN program_activities pa ON pa.id = c.activity_id
          WHERE ($1::uuid IS NULL OR c.id = $1::uuid)
            AND ($2::uuid IS NULL OR pa.program_id = $2::uuid)
        )
        INSERT INTO notifications (user_id, title, body, category, link)
        SELECT people.user_id, $3::varchar, $4::text, 'Training', people.link
        FROM (
          SELECT e.participant_id AS user_id, '/applicant/announcements' AS link
          FROM enrollments e
          WHERE $5::boolean AND e.status = 'active'
            AND e.cohort_id IN (SELECT cohort_id FROM target)
          UNION
          SELECT cm.mentor_id, '/mentor'
          FROM cohort_mentors cm
          WHERE cm.cohort_id IN (SELECT cohort_id FROM target)
        ) people
        WHERE people.user_id <> $6
        RETURNING user_id
      `,
      [
        input.cohortId ?? null,
        input.cohortId ? null : (input.programId ?? null),
        input.title,
        input.body,
        input.audience !== "staff",
        user.id,
      ]
    );
    return { res, notified: people.rows.map((r) => r.user_id) };
  });
  broadcastNotifications(notified);

  const rooms = input.cohortId
    ? [`cohort:${input.cohortId}`]
    : ["role:participant", "role:mentor"];
  realtimeService.broadcastInvalidation({
    rooms,
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function listDirectMessages(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const res = await query<Record<string, unknown>>(
    `
      SELECT dm.id, dm.sender_id, dm.recipient_id, dm.subject, dm.body, dm.read_at, dm.created_at,
             CONCAT(s.first_name, ' ', s.last_name) AS sender_name,
             s.email AS sender_email,
             s.role::text AS sender_role,
             CONCAT(r.first_name, ' ', r.last_name) AS recipient_name,
             r.email AS recipient_email,
             r.role::text AS recipient_role
      FROM direct_messages dm
      LEFT JOIN users s ON s.id = dm.sender_id
      LEFT JOIN users r ON r.id = dm.recipient_id
      WHERE dm.sender_id = $1 OR dm.recipient_id = $1
      ORDER BY dm.created_at DESC
      LIMIT 250
    `,
    [user.id]
  );
  return res.rows.map((m) => ({
    id: String(m.id),
    senderId: String(m.sender_id),
    recipientId: String(m.recipient_id),
    senderName: String(m.sender_name ?? "").trim() || "Songa User",
    senderEmail: String(m.sender_email ?? ""),
    senderRole: String(m.sender_role ?? ""),
    recipientName: String(m.recipient_name ?? "").trim() || "Songa User",
    recipientEmail: String(m.recipient_email ?? ""),
    recipientRole: String(m.recipient_role ?? ""),
    subject: String(m.subject),
    body: String(m.body),
    readAt: m.read_at ? String(m.read_at) : null,
    createdAt: String(m.created_at),
  }));
}

export async function listMessageContacts(user: AuthenticatedRequestUser) {
  const { query } = getDeps();

  if (user.role === "applicant" || user.role === "participant") {
    const [adminsRes, mentorsRes] = await Promise.all([
      query<Record<string, unknown>>(
        `
          SELECT DISTINCT u.id,
                 CONCAT(u.first_name, ' ', u.last_name) AS name,
                 u.email,
                 u.role::text AS role,
                 COALESCE(p.name, 'Songa Scholars Foundation') AS context_label
          FROM users u
          LEFT JOIN program_staff_assignments pa ON pa.user_id = u.id
          LEFT JOIN programs p ON p.id = pa.program_id
          WHERE u.role IN ('coordinator', 'manager')
            AND u.status = 'active'
          ORDER BY context_label ASC, name ASC
        `
      ),
      query<Record<string, unknown>>(
        `
          SELECT DISTINCT u.id,
                 CONCAT(u.first_name, ' ', u.last_name) AS name,
                 u.email,
                 u.role::text AS role,
                 c.name AS context_label
          FROM enrollments e
          INNER JOIN cohort_mentors cm ON cm.cohort_id = e.cohort_id
          INNER JOIN cohorts c ON c.id = e.cohort_id
          INNER JOIN users u ON u.id = cm.mentor_id
          WHERE e.participant_id = $1 AND u.status = 'active'
          ORDER BY name ASC
        `,
        [user.id]
      ),
    ]);

    const seen = new Set<string>();
    const contacts: Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      label: string;
    }> = [];

    for (const row of [...adminsRes.rows, ...mentorsRes.rows]) {
      const id = String(row.id);
      if (id === user.id || seen.has(id)) continue;
      seen.add(id);
      contacts.push({
        id,
        name: String(row.name ?? "").trim() || String(row.email ?? ""),
        email: String(row.email ?? ""),
        role: String(row.role ?? ""),
        label: String(row.context_label ?? "Program Admin"),
      });
    }
    return contacts;
  }

  if (user.role === "coordinator" || user.role === "manager") {
    const programIds = user.assignedProgramIds;
    const res = await query<Record<string, unknown>>(
      `
        SELECT DISTINCT u.id,
               CONCAT(u.first_name, ' ', u.last_name) AS name,
               u.email,
               u.role::text AS role,
               COALESCE(
                 (
                   SELECT c.name
                   FROM enrollments e
                   INNER JOIN cohorts c ON c.id = e.cohort_id
                   INNER JOIN program_activities pa ON pa.id = c.activity_id
                   WHERE e.participant_id = u.id AND pa.program_id = ANY($1::uuid[])
                   LIMIT 1
                 ),
                 'Program Applicant'
               ) AS context_label
        FROM users u
        WHERE u.id != $2
          AND u.status = 'active'
          AND (
            EXISTS (
              SELECT 1 FROM applications a
              WHERE a.applicant_id = u.id AND a.program_id = ANY($1::uuid[])
            )
            OR EXISTS (
              SELECT 1 FROM enrollments e
              INNER JOIN cohorts c ON c.id = e.cohort_id
              INNER JOIN program_activities pa ON pa.id = c.activity_id
              WHERE e.participant_id = u.id AND pa.program_id = ANY($1::uuid[])
            )
            OR EXISTS (
              SELECT 1 FROM direct_messages dm
              WHERE (dm.sender_id = u.id AND dm.recipient_id = $2)
                 OR (dm.recipient_id = u.id AND dm.sender_id = $2)
            )
          )
        ORDER BY name ASC
        LIMIT 200
      `,
      [programIds, user.id]
    );

    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name ?? "").trim() || String(r.email ?? ""),
      email: String(r.email ?? ""),
      role: String(r.role ?? ""),
      label: String(r.context_label ?? "Learner"),
    }));
  }

  const allRes = await query<Record<string, unknown>>(
    `
      SELECT id, CONCAT(first_name, ' ', last_name) AS name, email, role::text AS role
      FROM users
      WHERE id != $1 AND status = 'active'
      ORDER BY first_name ASC
      LIMIT 200
    `,
    [user.id]
  );
  return allRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? "").trim() || String(r.email ?? ""),
    email: String(r.email ?? ""),
    role: String(r.role ?? ""),
    label: String(r.role ?? "User"),
  }));
}

export async function sendDirectMessage(
  user: AuthenticatedRequestUser,
  input: { recipientId: string; subject: string; body: string }
) {
  const { query } = getDeps();
  const res = await query<Record<string, unknown>>(
    `
      INSERT INTO direct_messages (sender_id, recipient_id, subject, body)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `,
    [user.id, input.recipientId, input.subject.trim(), input.body.trim()]
  );

  // Create persistent notification for recipient so they are alerted immediately
  const senderRes = await query<{ full_name: string }>(
    "SELECT CONCAT(first_name, ' ', last_name) AS full_name FROM users WHERE id = $1",
    [user.id]
  );
  const senderLabel = senderRes.rows[0]?.full_name?.trim() || user.email;
  await query(
    `
      INSERT INTO notifications (user_id, title, body, category, link)
      SELECT u.id, $2, $3, 'Message',
        CASE
          WHEN u.role IN ('participant', 'applicant') THEN '/applicant/messages'
          WHEN u.role = 'mentor' THEN '/mentor/messages'
          WHEN u.role = 'coordinator' THEN '/coordinator/messages'
        END
      FROM users u
      WHERE u.id = $1
    `,
    [
      input.recipientId,
      `New message from ${senderLabel}`,
      `${input.subject.trim()}: ${input.body.trim().slice(0, 140)}`,
    ]
  ).catch(() => undefined);

  realtimeService.emitToRooms(
    [`user:${input.recipientId}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      category: "Message",
      messageId: res.rows[0]?.id,
      senderName: senderLabel,
      subject: input.subject.trim(),
    }
  );
  realtimeService.broadcastInvalidation({
    rooms: [`user:${input.recipientId}`, `user:${user.id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function markDirectMessageRead(
  user: AuthenticatedRequestUser,
  messageId: string
) {
  const { query } = getDeps();
  const res = await query<{ id: string; recipient_id: string }>(
    "SELECT id, recipient_id FROM direct_messages WHERE id = $1",
    [messageId]
  );
  const msg = res.rows[0];
  if (!msg) throw new NotFoundError("Direct message not found");
  if (msg.recipient_id !== user.id) {
    throw new ForbiddenError("Only the recipient can mark a direct message as read");
  }

  const updated = await query(
    "UPDATE direct_messages SET read_at = NOW() WHERE id = $1 RETURNING id, read_at",
    [msg.id]
  );
  return updated.rows[0];
}

// ============================================================================
// E-LEARNING SCHEMA, STUDENT WORKSPACE & AUTO-GRADED QUIZZES
// ============================================================================

// ============================================================================
// PHASE 2: COURSE CHAPTERS / MODULES CRUD & REORDER
// ============================================================================

function mapChapterRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    cohortId: String(row.cohort_id),
    title: String(row.title),
    description: row.description ? String(row.description) : "",
    coverImageUrl: row.cover_image_url ? String(row.cover_image_url) : undefined,
    learningObjectives: Array.isArray(row.learning_objectives)
      ? (row.learning_objectives as unknown[]).map((o) => String(o))
      : [],
    chapterOrder: Number(row.chapter_order ?? 1),
    lessonCount: Number(row.lesson_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listCourseChapters(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();

  const res = await query<Record<string, unknown>>(
    `
      SELECT
        cc.id,
        cc.cohort_id,
        cc.title,
        cc.description,
        cc.cover_image_url,
        cc.learning_objectives,
        cc.chapter_order,
        cc.created_at,
        cc.updated_at,
        (
          SELECT COUNT(*)::int
          FROM learning_materials lm
          WHERE lm.cohort_id = cc.cohort_id
            AND (lm.chapter_id = cc.id OR (lm.chapter_id IS NULL AND lm.module_name = cc.title))
        ) AS lesson_count
      FROM course_chapters cc
      WHERE cc.cohort_id = $1
      ORDER BY cc.chapter_order ASC, cc.created_at ASC
    `,
    [cohortId]
  );

  return res.rows.map(mapChapterRow);
}

export async function createCourseChapter(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    title: string;
    description?: string;
    coverImageUrl?: string;
    learningObjectives?: string[];
    chapterOrder?: number;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();

  let nextOrder = input.chapterOrder;
  if (!nextOrder) {
    const maxRes = await query<{ max_order: number }>(
      "SELECT COALESCE(MAX(chapter_order), 0)::int AS max_order FROM course_chapters WHERE cohort_id = $1",
      [input.cohortId]
    );
    nextOrder = (maxRes.rows[0]?.max_order ?? 0) + 1;
  }

  const res = await query<Record<string, unknown>>(
    `
      INSERT INTO course_chapters (
        cohort_id, title, description, cover_image_url, learning_objectives, chapter_order, created_by
      )
      VALUES ($1, $2, $3, $4, $5::text[], $6, $7)
      RETURNING *, 0::int AS lesson_count
    `,
    [
      input.cohortId,
      input.title.trim(),
      input.description?.trim() || null,
      input.coverImageUrl?.trim() || null,
      input.learningObjectives ?? [],
      nextOrder,
      user.id,
    ]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  const createdRow = res.rows[0];
  if (!createdRow) {
    throw new NotFoundError("Chapter creation returned no row");
  }
  return mapChapterRow(createdRow);
}

export async function updateCourseChapter(
  user: AuthenticatedRequestUser,
  chapterId: string,
  input: {
    title?: string;
    description?: string | null;
    coverImageUrl?: string | null;
    learningObjectives?: string[];
    chapterOrder?: number;
  }
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string; title: string }>(
    "SELECT id, cohort_id, title FROM course_chapters WHERE id = $1",
    [chapterId]
  );
  const chap = existing.rows[0];
  if (!chap) throw new NotFoundError("Chapter not found");
  await assertCohortAccess(user, chap.cohort_id);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.title !== undefined) {
    params.push(input.title.trim());
    sets.push(`title = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description ? input.description.trim() : null);
    sets.push(`description = $${params.length}`);
  }
  if (input.coverImageUrl !== undefined) {
    params.push(input.coverImageUrl ? input.coverImageUrl.trim() : null);
    sets.push(`cover_image_url = $${params.length}`);
  }
  if (input.learningObjectives !== undefined) {
    params.push(input.learningObjectives);
    sets.push(`learning_objectives = $${params.length}::text[]`);
  }
  if (input.chapterOrder !== undefined) {
    params.push(input.chapterOrder);
    sets.push(`chapter_order = $${params.length}`);
  }

  if (sets.length === 0) {
    throw new ValidationError("No chapter fields provided to update");
  }

  sets.push("updated_at = NOW()");
  params.push(chapterId);

  const res = await query<Record<string, unknown>>(
    `
      UPDATE course_chapters
      SET ${sets.join(", ")}
      WHERE id = $${params.length}
      RETURNING *,
        (SELECT COUNT(*)::int FROM learning_materials lm WHERE lm.chapter_id = course_chapters.id) AS lesson_count
    `,
    params
  );

  // Keep linked lessons' module_name in sync when chapter title changes
  if (input.title !== undefined && input.title.trim() !== chap.title) {
    await query(
      `
        UPDATE learning_materials
        SET module_name = $1
        WHERE cohort_id = $2 AND (chapter_id = $3 OR (chapter_id IS NULL AND module_name = $4))
      `,
      [input.title.trim(), chap.cohort_id, chap.id, chap.title]
    );
  }

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${chap.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  const createdRow = res.rows[0];
  if (!createdRow) {
    throw new NotFoundError("Chapter creation returned no row");
  }
  return mapChapterRow(createdRow);
}

export async function deleteCourseChapter(
  user: AuthenticatedRequestUser,
  chapterId: string
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM course_chapters WHERE id = $1",
    [chapterId]
  );
  const chap = existing.rows[0];
  if (!chap) throw new NotFoundError("Chapter not found");
  await assertCohortAccess(user, chap.cohort_id);

  await query("DELETE FROM course_chapters WHERE id = $1", [chap.id]);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${chap.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return { deleted: true, id: chap.id };
}

export async function reorderCourseChapters(
  user: AuthenticatedRequestUser,
  cohortId: string,
  orderedIds: string[]
) {
  await assertCohortAccess(user, cohortId);
  const { transaction } = getDeps();

  await transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await tx.query(
        `
          UPDATE course_chapters
          SET chapter_order = $1, updated_at = NOW()
          WHERE id = $2 AND cohort_id = $3
        `,
        [i + 1, orderedIds[i], cohortId]
      );
    }
  });

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return listCourseChapters(user, cohortId);
}

// ============================================================================
// PHASE 4: LESSON DOWNLOADABLE RESOURCES (NEON S3 + POSTGRESQL)
// ============================================================================

function mapLessonResourceRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    lessonId: String(row.lesson_id),
    mediaId: row.media_id ? String(row.media_id) : null,
    documentId: row.document_id ? String(row.document_id) : null,
    fileName: String(row.file_name),
    description: row.description ? String(row.description) : "",
    fileType: String(row.file_type),
    sizeBytes: Number(row.size_bytes ?? 0),
    url: row.url ? String(row.url) : null,
    allowDownload: Boolean(row.allow_download ?? true),
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : null,
    createdAt: String(row.created_at),
  };
}

export async function listLessonResources(
  user: AuthenticatedRequestUser,
  lessonId: string
) {
  const { query } = getDeps();

  const lessonRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [lessonId]
  );
  const lesson = lessonRes.rows[0];
  if (!lesson) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.cohort_id);

  const res = await query<Record<string, unknown>>(
    `
      SELECT id, lesson_id, media_id, document_id, file_name, description,
             file_type, size_bytes, url, allow_download, uploaded_by, created_at
      FROM lesson_resources
      WHERE lesson_id = $1
      ORDER BY created_at DESC
    `,
    [lesson.id]
  );

  return res.rows.map(mapLessonResourceRow);
}

export async function createLessonResource(
  user: AuthenticatedRequestUser,
  lessonId: string,
  input: {
    fileName: string;
    description?: string;
    fileType: string;
    sizeBytes?: number;
    url?: string;
    mediaId?: string;
    documentId?: string;
    allowDownload?: boolean;
  }
) {
  const { query } = getDeps();

  const lessonRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [lessonId]
  );
  const lesson = lessonRes.rows[0];
  if (!lesson) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.cohort_id);

  const res = await query<Record<string, unknown>>(
    `
      INSERT INTO lesson_resources (
        lesson_id, media_id, document_id, file_name, description,
        file_type, size_bytes, url, allow_download, uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `,
    [
      lesson.id,
      input.mediaId ?? null,
      input.documentId ?? null,
      input.fileName.trim(),
      input.description?.trim() || null,
      input.fileType.trim(),
      input.sizeBytes ?? 0,
      input.url?.trim() || null,
      input.allowDownload ?? true,
      user.id,
    ]
  );

  const row = res.rows[0];
  if (!row) throw new NotFoundError("Failed to create lesson resource");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${lesson.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapLessonResourceRow(row);
}

export async function updateLessonResource(
  user: AuthenticatedRequestUser,
  resourceId: string,
  input: {
    fileName?: string;
    description?: string | null;
    allowDownload?: boolean;
  }
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    `
      SELECT lr.id, lm.cohort_id
      FROM lesson_resources lr
      INNER JOIN learning_materials lm ON lm.id = lr.lesson_id
      WHERE lr.id = $1
    `,
    [resourceId]
  );
  const resRow = existing.rows[0];
  if (!resRow) throw new NotFoundError("Lesson resource not found");
  await assertCohortAccess(user, resRow.cohort_id);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.fileName !== undefined) {
    params.push(input.fileName.trim());
    sets.push(`file_name = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description ? input.description.trim() : null);
    sets.push(`description = $${params.length}`);
  }
  if (input.allowDownload !== undefined) {
    params.push(input.allowDownload);
    sets.push(`allow_download = $${params.length}`);
  }
  if (sets.length === 0) {
    throw new ValidationError("No resource fields provided to update");
  }

  params.push(resRow.id);
  const updated = await query<Record<string, unknown>>(
    `UPDATE lesson_resources SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`,
    params
  );

  const row = updated.rows[0];
  if (!row) throw new NotFoundError("Lesson resource not found");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${resRow.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapLessonResourceRow(row);
}

export async function deleteLessonResource(
  user: AuthenticatedRequestUser,
  resourceId: string
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    `
      SELECT lr.id, lm.cohort_id
      FROM lesson_resources lr
      INNER JOIN learning_materials lm ON lm.id = lr.lesson_id
      WHERE lr.id = $1
    `,
    [resourceId]
  );
  const resRow = existing.rows[0];
  if (!resRow) throw new NotFoundError("Lesson resource not found");
  await assertCohortAccess(user, resRow.cohort_id);

  await query("DELETE FROM lesson_resources WHERE id = $1", [resRow.id]);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${resRow.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return { deleted: true, id: resRow.id };
}

// ============================================================================
// PHASE 9: LEARNER LESSON BOOKMARKS & PERSONAL NOTES
// ============================================================================

export async function toggleLessonBookmark(
  user: AuthenticatedRequestUser,
  lessonId: string
) {
  const { query } = getDeps();

  const lessonRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [lessonId]
  );
  const lesson = lessonRes.rows[0];
  if (!lesson) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.cohort_id);

  const existing = await query<{ material_id: string }>(
    "SELECT material_id FROM lesson_bookmarks WHERE material_id = $1 AND participant_id = $2",
    [lesson.id, user.id]
  );

  if (existing.rows.length > 0) {
    await query(
      "DELETE FROM lesson_bookmarks WHERE material_id = $1 AND participant_id = $2",
      [lesson.id, user.id]
    );
    return { lessonId: lesson.id, bookmarked: false };
  }

  await query(
    "INSERT INTO lesson_bookmarks (material_id, participant_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [lesson.id, user.id]
  );
  return { lessonId: lesson.id, bookmarked: true };
}

export async function saveLessonNote(
  user: AuthenticatedRequestUser,
  lessonId: string,
  content: string
) {
  const { query } = getDeps();

  const lessonRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [lessonId]
  );
  const lesson = lessonRes.rows[0];
  if (!lesson) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.cohort_id);

  const res = await query<{ material_id: string; content: string; updated_at: string }>(
    `
      INSERT INTO lesson_notes (material_id, participant_id, content, updated_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (material_id, participant_id) DO UPDATE
      SET content = EXCLUDED.content,
          updated_at = NOW()
      RETURNING material_id, content, updated_at
    `,
    [lesson.id, user.id, content]
  );

  return {
    lessonId: lesson.id,
    content: res.rows[0]?.content ?? content,
    updatedAt: String(res.rows[0]?.updated_at ?? new Date().toISOString()),
  };
}

// ============================================================================
// PHASE 10: AUTOMATED COURSE COMPLETION RULES & PUBLIC CERTIFICATE VERIFICATION
// ============================================================================

export async function evaluateCourseCompletionRules(
  participantId: string,
  cohortId: string
) {
  const { query } = getDeps();

  // Resolve cohort, activity, program, and course completionRules
  const metaRes = await query<Record<string, unknown>>(
    `
      SELECT c.id AS cohort_id, c.name AS cohort_name, c.activity_id,
             pa.program_id, p.name AS program_name,
             (
               SELECT o.course_meta_json
               FROM opportunities o
               WHERE o.activity_id = c.activity_id OR o.program_id = pa.program_id
               ORDER BY (o.activity_id = c.activity_id) DESC, o.updated_at DESC
               LIMIT 1
             ) AS course_meta_json
      FROM cohorts c
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      WHERE c.id = $1
    `,
    [cohortId]
  );
  const meta = metaRes.rows[0];
  if (!meta) throw new NotFoundError("Cohort not found");

  const courseMeta = (meta.course_meta_json as Record<string, unknown>) ?? {};
  const rulesRaw = (courseMeta.completionRules as Record<string, unknown>) ?? {};
  const certificateEnabled = courseMeta.certificateEnabled !== false;
  const rules = {
    requireAllLessons: rulesRaw.requireAllLessons !== false,
    requireQuizzes: rulesRaw.requireQuizzes !== false,
    requireAssignments: rulesRaw.requireAssignments !== false,
    minOverallScore: Number(rulesRaw.minOverallScore ?? 70),
  };

  const [lessonsRes, quizzesRes, assignmentsRes, existingCertRes] = await Promise.all([
    query<{ total: number; completed: number }>(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM material_completions mc
              WHERE mc.material_id = lm.id AND mc.participant_id = $2
            )
          )::int AS completed
        FROM learning_materials lm
        WHERE lm.cohort_id = $1
      `,
      [cohortId, participantId]
    ),
    query<{ total: number; passed_count: number; avg_pct: number | null }>(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM quiz_attempts qa
              WHERE qa.quiz_id = q.id AND qa.participant_id = $2 AND qa.passed = TRUE
            )
          )::int AS passed_count,
          ROUND(AVG((
            SELECT MAX(qa.percentage)
            FROM quiz_attempts qa
            WHERE qa.quiz_id = q.id AND qa.participant_id = $2
          )))::int AS avg_pct
        FROM course_quizzes q
        WHERE q.cohort_id = $1
      `,
      [cohortId, participantId]
    ),
    query<{ total: number; submitted_count: number; avg_pct: number | null }>(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE EXISTS (
              SELECT 1 FROM submissions s
              WHERE s.assignment_id = a.id AND s.participant_id = $2
                AND s.status IN ('submitted', 'late', 'graded', 'under_review')
            )
          )::int AS submitted_count,
          ROUND(AVG((
            SELECT CASE WHEN a.max_score > 0 AND s.score IS NOT NULL
              THEN (s.score::numeric / a.max_score::numeric) * 100
              ELSE NULL END
            FROM submissions s
            WHERE s.assignment_id = a.id AND s.participant_id = $2
            LIMIT 1
          )))::int AS avg_pct
        FROM assignments a
        WHERE a.cohort_id = $1
      `,
      [cohortId, participantId]
    ),
    query<Record<string, unknown>>(
      "SELECT * FROM certificates WHERE participant_id = $1 AND cohort_id = $2 LIMIT 1",
      [participantId, cohortId]
    ),
  ]);

  const totalLessons = Number(lessonsRes.rows[0]?.total ?? 0);
  const completedLessons = Number(lessonsRes.rows[0]?.completed ?? 0);
  const totalQuizzes = Number(quizzesRes.rows[0]?.total ?? 0);
  const passedQuizzes = Number(quizzesRes.rows[0]?.passed_count ?? 0);
  const totalAssignments = Number(assignmentsRes.rows[0]?.total ?? 0);
  const submittedAssignments = Number(assignmentsRes.rows[0]?.submitted_count ?? 0);

  const scoreSamples: number[] = [];
  if (quizzesRes.rows[0]?.avg_pct !== null && quizzesRes.rows[0]?.avg_pct !== undefined) {
    scoreSamples.push(Number(quizzesRes.rows[0].avg_pct));
  }
  if (
    assignmentsRes.rows[0]?.avg_pct !== null &&
    assignmentsRes.rows[0]?.avg_pct !== undefined
  ) {
    scoreSamples.push(Number(assignmentsRes.rows[0].avg_pct));
  }
  const overallScore =
    scoreSamples.length > 0
      ? Math.round(scoreSamples.reduce((a, b) => a + b, 0) / scoreSamples.length)
      : 100;

  const lessonsOk =
    !rules.requireAllLessons || (totalLessons > 0 && completedLessons >= totalLessons);
  const quizzesOk = !rules.requireQuizzes || totalQuizzes === 0 || passedQuizzes >= totalQuizzes;
  const assignmentsOk =
    !rules.requireAssignments ||
    totalAssignments === 0 ||
    submittedAssignments >= totalAssignments;
  const scoreOk = scoreSamples.length === 0 || overallScore >= rules.minOverallScore;

  const hasAnyContent = totalLessons > 0 || totalQuizzes > 0 || totalAssignments > 0;
  const eligible =
    hasAnyContent && lessonsOk && quizzesOk && assignmentsOk && scoreOk;

  let certificate = existingCertRes.rows[0] ?? null;

  if (eligible) {
    await query(
      `
        UPDATE enrollments
        SET status = 'completed', progress_percent = 100
        WHERE participant_id = $1 AND cohort_id = $2
      `,
      [participantId, cohortId]
    );

    if (certificateEnabled && !certificate) {
      const year = new Date().getFullYear();
      const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
      const verificationCode = `SONGA-${year}-${rand}`;
      const certTitle = `${String(meta.cohort_name)} — ${String(meta.program_name)}`;

      const inserted = await query<Record<string, unknown>>(
        `
          INSERT INTO certificates (
            participant_id, cohort_id, title, issued_at, status, verification_code
          )
          VALUES ($1, $2, $3, NULL, 'pending', $4)
          RETURNING *
        `,
        [participantId, cohortId, certTitle, verificationCode]
      );
      certificate = inserted.rows[0] ?? null;

      realtimeService.emitToRooms(
        [`program:${String(meta.program_id)}`, `user:${participantId}`],
        SOCKET_EVENTS.NOTIFICATION_NEW,
        {
          category: "Certificate",
          cohortId,
          verificationCode,
          status: "pending",
        }
      );
    }

    realtimeService.broadcastInvalidation({
      rooms: [`user:${participantId}`, `cohort:${cohortId}`],
      entity: "learning",
      scope: "cohort",
      domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
    });
  }

  return {
    cohortId,
    eligible,
    certificateEnabled,
    rules,
    metrics: {
      totalLessons,
      completedLessons,
      totalQuizzes,
      passedQuizzes,
      totalAssignments,
      submittedAssignments,
      overallScore,
    },
    checks: [
      {
        key: "lessons",
        label: "Complete all required lessons",
        passed: lessonsOk && totalLessons > 0,
        detail: `${completedLessons}/${totalLessons} lessons`,
      },
      {
        key: "quizzes",
        label: "Pass required quizzes",
        passed: quizzesOk,
        detail:
          totalQuizzes === 0
            ? "No required quizzes"
            : `${passedQuizzes}/${totalQuizzes} passed`,
      },
      {
        key: "assignments",
        label: "Submit required assignments",
        passed: assignmentsOk,
        detail:
          totalAssignments === 0
            ? "No required assignments"
            : `${submittedAssignments}/${totalAssignments} submitted`,
      },
      {
        key: "score",
        label: `Minimum overall score (${rules.minOverallScore}%)`,
        passed: scoreOk,
        detail: `${overallScore}%`,
      },
    ],
    certificate: certificate
      ? {
          id: String(certificate.id),
          verificationCode: String(certificate.verification_code),
          status: String(certificate.status),
          issuedAt: certificate.issued_at ? String(certificate.issued_at) : null,
        }
      : null,
  };
}

export async function verifyCertificateByCode(code: string) {
  const { query } = getDeps();
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    throw new NotFoundError("Certificate verification code is required");
  }

  const res = await query<Record<string, unknown>>(
    `
      SELECT cert.id, cert.verification_code, cert.status::text AS status,
             cert.title, cert.issued_at, cert.created_at,
             CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
             c.name AS cohort_name,
             p.name AS program_name
      FROM certificates cert
      INNER JOIN users u ON u.id = cert.participant_id
      INNER JOIN cohorts c ON c.id = cert.cohort_id
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      WHERE UPPER(cert.verification_code) = $1
      LIMIT 1
    `,
    [normalized]
  );

  const row = res.rows[0];
  if (!row) {
    return {
      valid: false,
      verificationCode: normalized,
      message: "No certificate found matching this verification code.",
    };
  }

  const status = String(row.status);
  const valid = status === "issued" || status === "approved";

  return {
    valid,
    verificationCode: String(row.verification_code),
    status,
    learnerName: String(row.learner_name ?? "").trim(),
    courseTitle: String(row.cohort_name ?? row.title ?? ""),
    programName: String(row.program_name ?? ""),
    issuedAt: row.issued_at ? String(row.issued_at) : String(row.created_at),
    organization: "Songa Scholars Foundation",
  };
}

// ============================================================================
// ADMIN CERTIFICATE APPROVAL QUEUE & APPROVAL WORKFLOW
// ============================================================================

export async function listAdminCertificatesQueue(user: AuthenticatedRequestUser) {
  const { query } = getDeps();

  const isAll = user.role === "admin" || user.role === "super_admin";
  let programIds: string[];
  if (isAll) {
    const pRes = await query<{ id: string }>("SELECT id FROM programs");
    programIds = pRes.rows.map((r) => r.id);
  } else {
    programIds = user.assignedProgramIds;
  }

  if (programIds.length === 0) {
    return {
      stats: {
        totalLearners: 0,
        pendingApproval: 0,
        approvedIssued: 0,
        inProgress: 0,
      },
      items: [],
    };
  }

  const res = await query<Record<string, unknown>>(
    `
      SELECT
        e.id AS enrollment_id,
        e.participant_id,
        e.cohort_id,
        e.status::text AS enrollment_status,
        COALESCE(e.progress_percent, 0)::int AS progress_percent,
        e.created_at AS enrolled_at,
        CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
        u.email AS learner_email,
        c.name AS cohort_name,
        p.id AS program_id,
        p.name AS program_name,
        (SELECT COUNT(*)::int FROM learning_materials lm WHERE lm.cohort_id = c.id) AS total_lessons,
        (
          SELECT COUNT(*)::int
          FROM material_completions mc
          INNER JOIN learning_materials lm ON lm.id = mc.material_id
          WHERE lm.cohort_id = c.id AND mc.participant_id = e.participant_id
        ) AS completed_lessons,
        (SELECT COUNT(*)::int FROM course_quizzes q WHERE q.cohort_id = c.id) AS total_quizzes,
        (
          SELECT COUNT(*)::int
          FROM course_quizzes q
          WHERE q.cohort_id = c.id
            AND EXISTS (
              SELECT 1 FROM quiz_attempts qa
              WHERE qa.quiz_id = q.id AND qa.participant_id = e.participant_id AND qa.passed = TRUE
            )
        ) AS passed_quizzes,
        (SELECT COUNT(*)::int FROM assignments a WHERE a.cohort_id = c.id) AS total_assignments,
        (
          SELECT COUNT(*)::int
          FROM assignments a
          WHERE a.cohort_id = c.id
            AND EXISTS (
              SELECT 1 FROM submissions s
              WHERE s.assignment_id = a.id AND s.participant_id = e.participant_id
                AND s.status IN ('submitted', 'late', 'graded', 'under_review')
            )
        ) AS submitted_assignments,
        cert.id AS certificate_id,
        cert.status::text AS certificate_status,
        cert.verification_code,
        cert.issued_at
      FROM enrollments e
      INNER JOIN users u ON u.id = e.participant_id
      INNER JOIN cohorts c ON c.id = e.cohort_id
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      LEFT JOIN certificates cert ON cert.participant_id = e.participant_id AND cert.cohort_id = e.cohort_id
      WHERE pa.program_id = ANY($1::uuid[])
      ORDER BY
        CASE
          WHEN cert.status = 'pending' THEN 1
          WHEN cert.status IS NULL AND e.status = 'completed' THEN 2
          WHEN cert.status IN ('approved', 'issued') THEN 4
          ELSE 3
        END,
        e.created_at DESC
    `,
    [programIds]
  );

  let pendingApproval = 0;
  let approvedIssued = 0;
  let inProgress = 0;

  const items = res.rows.map((r) => {
    const totalLessons = Number(r.total_lessons ?? 0);
    const completedLessons = Number(r.completed_lessons ?? 0);
    const totalQuizzes = Number(r.total_quizzes ?? 0);
    const passedQuizzes = Number(r.passed_quizzes ?? 0);
    const totalAssignments = Number(r.total_assignments ?? 0);
    const submittedAssignments = Number(r.submitted_assignments ?? 0);
    const enrollmentStatus = String(r.enrollment_status);
    const rawProgress = Number(r.progress_percent ?? 0);
    const progressPercent =
      totalLessons > 0
        ? Math.round((completedLessons / totalLessons) * 100)
        : rawProgress;

    const hasContent =
      totalLessons > 0 || totalQuizzes > 0 || totalAssignments > 0;
    const allLessonsDone = totalLessons === 0 || completedLessons >= totalLessons;
    const allQuizzesDone = totalQuizzes === 0 || passedQuizzes >= totalQuizzes;
    const allAssignmentsDone =
      totalAssignments === 0 || submittedAssignments >= totalAssignments;

    const allRequirementsMet = hasContent
      ? allLessonsDone && allQuizzesDone && allAssignmentsDone
      : enrollmentStatus === "completed" || progressPercent >= 100;

    const certStatus = r.certificate_status ? String(r.certificate_status) : null;
    const isIssued = certStatus === "issued" || certStatus === "approved";
    const isPending = !isIssued && (certStatus === "pending" || allRequirementsMet);

    if (isIssued) approvedIssued += 1;
    else if (isPending) pendingApproval += 1;
    else inProgress += 1;

    return {
      enrollmentId: String(r.enrollment_id),
      participantId: String(r.participant_id),
      learnerName: String(r.learner_name ?? "").trim(),
      learnerEmail: String(r.learner_email ?? ""),
      cohortId: String(r.cohort_id),
      cohortName: String(r.cohort_name),
      programId: String(r.program_id),
      programName: String(r.program_name),
      enrollmentStatus,
      progressPercent,
      totalLessons,
      completedLessons,
      totalQuizzes,
      passedQuizzes,
      totalAssignments,
      submittedAssignments,
      allRequirementsMet,
      certificateId: r.certificate_id ? String(r.certificate_id) : null,
      certificateStatus: certStatus,
      verificationCode: r.verification_code ? String(r.verification_code) : null,
      issuedAt: r.issued_at ? String(r.issued_at) : null,
      enrolledAt: String(r.enrolled_at),
    };
  });

  return {
    stats: {
      totalLearners: items.length,
      pendingApproval,
      approvedIssued,
      inProgress,
    },
    items,
  };
}

export async function approveAndIssueLearnerCertificate(
  user: AuthenticatedRequestUser,
  participantId: string,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();

  // Verify enrollment exists
  const enrollRes = await query<{ id: string; status: string; progress_percent: number }>(
    "SELECT id, status::text AS status, progress_percent FROM enrollments WHERE participant_id = $1 AND cohort_id = $2",
    [participantId, cohortId]
  );
  const enroll = enrollRes.rows[0];
  if (!enroll) {
    throw new NotFoundError("Learner enrollment not found in this cohort");
  }

  // Evaluate live course completion requirements
  const evaluation = await evaluateCourseCompletionRules(participantId, cohortId);
  const hasAnyContent =
    evaluation.metrics.totalLessons > 0 ||
    evaluation.metrics.totalQuizzes > 0 ||
    evaluation.metrics.totalAssignments > 0;
  const meetsRequirements = hasAnyContent
    ? evaluation.eligible
    : enroll.status === "completed" || Number(enroll.progress_percent ?? 0) >= 100;

  if (!meetsRequirements) {
    const missing = evaluation.checks
      .filter((c) => !c.passed)
      .map((c) => `${c.label} (${c.detail})`)
      .join(", ");
    throw new ValidationError(
      `Cannot approve certificate yet. Learner has not completed all course requirements: ${missing || "Course not yet 100% completed"}`
    );
  }

  // Fetch cohort & program names
  const metaRes = await query<{ cohort_name: string; program_name: string }>(
    `
      SELECT c.name AS cohort_name, p.name AS program_name
      FROM cohorts c
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      WHERE c.id = $1
    `,
    [cohortId]
  );
  const meta = metaRes.rows[0];
  const certTitle = meta
    ? `${meta.cohort_name} — ${meta.program_name}`
    : "Songa Course Certificate";

  // Check if a certificate row already exists
  const existing = await query<{ id: string; verification_code: string }>(
    "SELECT id, verification_code FROM certificates WHERE participant_id = $1 AND cohort_id = $2 LIMIT 1",
    [participantId, cohortId]
  );

  let certRow: Record<string, unknown> | undefined;
  if (existing.rows[0]) {
    const upd = await query<Record<string, unknown>>(
      `
        UPDATE certificates
        SET status = 'issued',
            issued_at = COALESCE(issued_at, NOW())
        WHERE id = $1
        RETURNING *
      `,
      [existing.rows[0].id]
    );
    certRow = upd.rows[0];
  } else {
    const year = new Date().getFullYear();
    const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
    const verificationCode = `SONGA-${year}-${rand}`;
    const ins = await query<Record<string, unknown>>(
      `
        INSERT INTO certificates (
          participant_id, cohort_id, title, issued_at, status, verification_code
        )
        VALUES ($1, $2, $3, NOW(), 'issued', $4)
        RETURNING *
      `,
      [participantId, cohortId, certTitle, verificationCode]
    );
    certRow = ins.rows[0];
  }

  await query(
    "UPDATE enrollments SET status = 'completed', progress_percent = 100 WHERE participant_id = $1 AND cohort_id = $2",
    [participantId, cohortId]
  );

  realtimeService.emitToRooms(
    [`user:${participantId}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    {
      category: "Certificate",
      cohortId,
      verificationCode: certRow?.verification_code,
      status: "issued",
    }
  );
  realtimeService.broadcastInvalidation({
    rooms: [`user:${participantId}`, `cohort:${cohortId}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return {
    id: String(certRow?.id ?? ""),
    participantId,
    cohortId,
    status: "issued",
    verificationCode: String(certRow?.verification_code ?? ""),
    issuedAt: certRow?.issued_at ? String(certRow.issued_at) : new Date().toISOString(),
  };
}

export type QuizQuestionType =
  | "multiple_choice"
  | "multi_select"
  | "true_false"
  | "short_answer"
  | "fill_blank"
  | "matching";

export interface QuizQuestion {
  id: string;
  type?: QuizQuestionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  acceptedAnswers?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  marks?: number;
  explanation?: string;
  imageUrl?: string;
  difficulty?: "easy" | "medium" | "hard";
}

function strList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((v) => String(v ?? "").trim()).filter(Boolean)
    : [];
}

export async function getStudentWorkspace(user: AuthenticatedRequestUser) {
  const cacheKey = `learning:student:${user.id}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();

  // Batch 1: Programs, open catalog opportunities, student applications, student enrollments
  const [programsRes, oppsRes, appsRes, enrollsRes] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, slug, name, short_name, audience, description, mission, status::text AS status
       FROM programs
       WHERE status = 'active'
       ORDER BY name ASC`
    ),
    query<Record<string, unknown>>(
      `SELECT o.id, o.slug, o.title, o.program_id, o.activity_id, o.category,
              o.summary, o.description, o.eligibility, o.benefits, o.requirements,
              o.age_min, o.age_max, o.gender_focus::text AS gender_focus,
              o.location, o.mode::text AS mode, o.deadline, o.status::text AS status,
              o.start_date,
              COALESCE(o.course_meta_json, '{}'::jsonb) AS course_meta_json,
              p.name AS program_name, p.short_name AS program_short_name, p.slug AS program_slug,
              CASE
                WHEN m.id IS NULL THEN NULL
                WHEN m.url LIKE 'data:%' AND length(m.url) > 8192 THEN '${process.env.BACKEND_PUBLIC_URL || "http://localhost:4000"}/api/v1/public/media/' || m.id::text || '/image'
                ELSE m.url
              END AS cover_image_url,
              (
                SELECT c.id
                FROM cohorts c
                INNER JOIN program_activities pa ON pa.id = c.activity_id
                WHERE pa.program_id = o.program_id
                  AND (c.opportunity_id IS NULL OR c.opportunity_id = o.id)
                ORDER BY
                  CASE WHEN c.opportunity_id = o.id THEN 0 ELSE 1 END ASC,
                  CASE WHEN o.activity_id IS NOT NULL AND c.activity_id = o.activity_id THEN 0 ELSE 1 END ASC,
                  CASE WHEN LOWER(c.name) = LOWER(o.title) THEN 0 ELSE 1 END ASC,
                  c.created_at DESC
                LIMIT 1
              ) AS cohort_id
       FROM opportunities o
       INNER JOIN programs p ON p.id = o.program_id
       LEFT JOIN media_items m ON m.id = o.cover_media_id
       WHERE o.status != 'draft'
         AND COALESCE(o.publish_status, 'published') = 'published'
       ORDER BY o.deadline ASC NULLS LAST, o.created_at DESC
       LIMIT 100`
    ),
    query<Record<string, unknown>>(
      `SELECT a.id, a.reference, a.opportunity_id, a.program_id, a.status::text AS status,
              a.current_step, a.personal_info, a.education_info, a.motivation,
              a.submitted_at, a.created_at, a.updated_at,
              o.title AS opportunity_title, o.category AS opportunity_category,
              o.mode::text AS opportunity_mode, o.location AS opportunity_location,
              p.name AS program_name, p.short_name AS program_short_name,
              m.url AS cover_image_url
       FROM applications a
       LEFT JOIN opportunities o ON o.id = a.opportunity_id
       LEFT JOIN programs p ON p.id = a.program_id
       LEFT JOIN media_items m ON m.id = o.cover_media_id
       WHERE a.applicant_id = $1
       ORDER BY a.updated_at DESC
       LIMIT 100`,
      [user.id]
    ),
    query<Record<string, unknown>>(
      `SELECT e.id AS enrollment_id, e.cohort_id, e.status::text AS enrollment_status,
              e.progress_percent, e.created_at AS enrolled_at,
              c.name AS cohort_name, c.start_date::text AS start_date, c.end_date::text AS end_date,
              c.location AS cohort_location, c.status::text AS cohort_status,
              pa.name AS activity_name, pa.description AS activity_description,
              p.id AS program_id, p.name AS program_name, p.short_name AS program_short_name, p.slug AS program_slug
       FROM enrollments e
       INNER JOIN cohorts c ON c.id = e.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       INNER JOIN programs p ON p.id = pa.program_id
       WHERE e.participant_id = $1
       ORDER BY e.created_at DESC`,
      [user.id]
    ),
  ]);

  const cohortIds = enrollsRes.rows.map((r) => String(r.cohort_id));
  const enrolledProgramIds = Array.from(
    new Set(enrollsRes.rows.map((r) => String(r.program_id)))
  );

  // Batch 2: Cohort mentors, sessions, materials + completions, assignments + submissions, quizzes + attempts, attendance, certificates, announcements, messages
  const [
    mentorsRes,
    sessionsRes,
    materialsRes,
    completionsRes,
    assignmentsRes,
    submissionsRes,
    quizzesRes,
    attemptsRes,
    attendanceRes,
    certsRes,
    announcementsRes,
    messagesRes,
  ] = await Promise.all([
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT cm.cohort_id, u.id, u.first_name, u.last_name, u.email, u.phone
           FROM cohort_mentors cm
           INNER JOIN users u ON u.id = cm.mentor_id
           WHERE cm.cohort_id = ANY($1::uuid[])
           ORDER BY u.first_name ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT ts.id, ts.cohort_id, ts.title, ts.date::text AS date,
                  ts.start_time, ts.end_time, ts.location, ts.meeting_link,
                  ts.status::text AS status, ts.reschedule_reason,
                  c.name AS cohort_name,
                  CONCAT(u.first_name, ' ', u.last_name) AS trainer_name
           FROM training_sessions ts
           INNER JOIN cohorts c ON c.id = ts.cohort_id
           LEFT JOIN users u ON u.id = ts.trainer_id
           WHERE ts.cohort_id = ANY($1::uuid[])
           ORDER BY ts.date ASC, ts.start_time ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT lm.id, lm.cohort_id, lm.chapter_id, lm.title, lm.type::text AS type, lm.category,
                  lm.url, lm.module_name, lm.lesson_order, lm.description,
                  lm.content_markdown, lm.video_thumbnail_url, lm.video_transcript,
                  lm.video_captions_url, lm.practical_instructions, lm.learning_objectives,
                  COALESCE(lm.is_locked, FALSE) AS is_locked,
                  lm.duration_minutes, lm.added_at, m.url AS media_url
           FROM learning_materials lm
           LEFT JOIN media_items m ON m.id = lm.media_id
           WHERE lm.cohort_id = ANY($1::uuid[])
           ORDER BY lm.module_name ASC, lm.lesson_order ASC, lm.added_at ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    query<{ material_id: string; completed_at: string }>(
      `SELECT material_id, completed_at
       FROM material_completions
       WHERE participant_id = $1`,
      [user.id]
    ),
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT a.id, a.cohort_id, a.chapter_id, a.lesson_id, a.title, a.description, a.instructions, a.due_date, a.max_score,
                  a.submission_format, a.allowed_file_types, a.max_file_size_mb,
                  COALESCE(a.starter_files_json, '[]'::jsonb) AS starter_files_json,
                  a.created_at, c.name AS cohort_name
           FROM assignments a
           INNER JOIN cohorts c ON c.id = a.cohort_id
           WHERE a.cohort_id = ANY($1::uuid[])
           ORDER BY a.due_date ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    query<Record<string, unknown>>(
      `SELECT id, assignment_id, text_response, score, feedback, status::text AS status,
              submitted_at, graded_at
       FROM submissions
       WHERE participant_id = $1`,
      [user.id]
    ),
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT q.id, q.cohort_id, q.chapter_id, q.lesson_id, q.title, q.description, q.questions_json,
                  q.passing_score, q.max_attempts, q.time_limit_minutes,
                  q.show_results_immediately, q.allow_answer_review, q.created_at, c.name AS cohort_name
           FROM course_quizzes q
           INNER JOIN cohorts c ON c.id = q.cohort_id
           WHERE q.cohort_id = ANY($1::uuid[])
           ORDER BY q.created_at ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    query<Record<string, unknown>>(
      `SELECT id, quiz_id, answers_json, score, max_score, percentage, passed,
              grading_status, feedback, submitted_at
       FROM quiz_attempts
       WHERE participant_id = $1
       ORDER BY submitted_at DESC`,
      [user.id]
    ),
    query<Record<string, unknown>>(
      `SELECT ar.id, ar.session_id, ar.status::text AS status, ar.note, ar.updated_at,
              ts.title AS session_title, ts.date::text AS session_date,
              ts.cohort_id, c.name AS cohort_name
       FROM attendance_records ar
       INNER JOIN training_sessions ts ON ts.id = ar.session_id
       INNER JOIN cohorts c ON c.id = ts.cohort_id
       WHERE ar.participant_id = $1
       ORDER BY ts.date DESC`,
      [user.id]
    ),
    query<Record<string, unknown>>(
      `SELECT cert.id, cert.cohort_id, cert.verification_code, cert.status::text AS status,
              cert.issued_at, cert.created_at,
              c.name AS cohort_name, p.name AS program_name
       FROM certificates cert
       INNER JOIN cohorts c ON c.id = cert.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       INNER JOIN programs p ON p.id = pa.program_id
       WHERE cert.participant_id = $1
       ORDER BY cert.issued_at DESC NULLS LAST, cert.created_at DESC`,
      [user.id]
    ),
    query<Record<string, unknown>>(
      `SELECT an.id, an.program_id, an.cohort_id, an.title, an.body,
              an.audience::text AS audience, an.published_at,
              c.name AS cohort_name, p.name AS program_name,
              CONCAT(u.first_name, ' ', u.last_name) AS author_name
       FROM announcements an
       LEFT JOIN cohorts c ON c.id = an.cohort_id
       LEFT JOIN programs p ON p.id = an.program_id
       LEFT JOIN users u ON u.id = an.author_id
       WHERE an.audience = 'all_participants'
          OR (an.cohort_id IS NOT NULL AND an.cohort_id = ANY($1::uuid[]))
          OR (an.program_id IS NOT NULL AND an.program_id = ANY($2::uuid[]) AND an.audience != 'staff')
       ORDER BY an.published_at DESC
       LIMIT 60`,
      [cohortIds, enrolledProgramIds]
    ),
    query<Record<string, unknown>>(
      `SELECT dm.id, dm.sender_id, dm.recipient_id, dm.subject, dm.body, dm.read_at, dm.created_at,
              CONCAT(s.first_name, ' ', s.last_name) AS sender_name,
              CONCAT(r.first_name, ' ', r.last_name) AS recipient_name
       FROM direct_messages dm
       LEFT JOIN users s ON s.id = dm.sender_id
       LEFT JOIN users r ON r.id = dm.recipient_id
       WHERE dm.sender_id = $1 OR dm.recipient_id = $1
       ORDER BY dm.created_at DESC
       LIMIT 100`,
      [user.id]
    ),
  ]);

  const completedMaterialIds = new Set(completionsRes.rows.map((c) => c.material_id));
  const submissionByAssignment = new Map(
    submissionsRes.rows.map((s) => [String(s.assignment_id), s])
  );
  const attemptsByQuiz = new Map<string, Record<string, unknown>[]>();
  for (const att of attemptsRes.rows) {
    const qid = String(att.quiz_id);
    const list = attemptsByQuiz.get(qid) ?? [];
    list.push(att);
    attemptsByQuiz.set(qid, list);
  }
  const mentorsByCohort = new Map<
    string,
    { id: string; name: string; email: string; phone: string }[]
  >();
  for (const m of mentorsRes.rows) {
    const cid = String(m.cohort_id);
    const list = mentorsByCohort.get(cid) ?? [];
    list.push({
      id: String(m.id),
      name: `${String(m.first_name ?? "")} ${String(m.last_name ?? "")}`.trim(),
      email: String(m.email ?? ""),
      phone: m.phone ? String(m.phone) : "",
    });
    mentorsByCohort.set(cid, list);
  }

  const catalogCohortIds = Array.from(
    new Set(
      oppsRes.rows
        .map((o) => (o.cohort_id ? String(o.cohort_id) : null))
        .filter((id): id is string => Boolean(id))
    )
  );

  const [
    chaptersRes,
    lessonResourcesRes,
    bookmarksRes,
    notesRes,
    catalogChaptersRes,
    catalogLessonsRes,
    catalogQuizzesRes,
    catalogAssignmentsRes,
  ] = await Promise.all([
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT id, cohort_id, title, description, cover_image_url, learning_objectives, chapter_order
           FROM course_chapters
           WHERE cohort_id = ANY($1::uuid[])
           ORDER BY chapter_order ASC, created_at ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    cohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT lr.id, lr.lesson_id, lr.document_id, lr.file_name, lr.description,
                  lr.file_type, lr.size_bytes, lr.url, lr.allow_download, lr.created_at
           FROM lesson_resources lr
           INNER JOIN learning_materials lm ON lm.id = lr.lesson_id
           WHERE lm.cohort_id = ANY($1::uuid[])
           ORDER BY lr.created_at ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    query<{ material_id: string }>(
      "SELECT material_id FROM lesson_bookmarks WHERE participant_id = $1",
      [user.id]
    ),
    query<{ material_id: string; content: string; updated_at: string }>(
      "SELECT material_id, content, updated_at FROM lesson_notes WHERE participant_id = $1",
      [user.id]
    ),
    catalogCohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT id, cohort_id, title, description, chapter_order
           FROM course_chapters
           WHERE cohort_id = ANY($1::uuid[])
           ORDER BY chapter_order ASC, created_at ASC`,
          [catalogCohortIds]
        ).catch(() => ({ rows: [] as Record<string, unknown>[] }))
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    catalogCohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT id, cohort_id, chapter_id, module_name, title, type::text AS type, lesson_order, duration_minutes
           FROM learning_materials
           WHERE cohort_id = ANY($1::uuid[])
           ORDER BY lesson_order ASC, added_at ASC`,
          [catalogCohortIds]
        ).catch(() => ({ rows: [] as Record<string, unknown>[] }))
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    catalogCohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT id, cohort_id, chapter_id, title, passing_score,
                  jsonb_array_length(COALESCE(questions_json, '[]'::jsonb))::int AS question_count
           FROM course_quizzes
           WHERE cohort_id = ANY($1::uuid[])
           ORDER BY created_at ASC`,
          [catalogCohortIds]
        ).catch(() => ({ rows: [] as Record<string, unknown>[] }))
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    catalogCohortIds.length > 0
      ? query<Record<string, unknown>>(
          `SELECT id, cohort_id, chapter_id, title, due_date::text AS due_date, max_score
           FROM assignments
           WHERE cohort_id = ANY($1::uuid[])
           ORDER BY due_date ASC, created_at ASC`,
          [catalogCohortIds]
        ).catch(() => ({ rows: [] as Record<string, unknown>[] }))
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  ]);

  const bookmarkedLessonIds = new Set(bookmarksRes.rows.map((b) => String(b.material_id)));
  const noteByLessonId = new Map(
    notesRes.rows.map((n) => [String(n.material_id), String(n.content ?? "")])
  );
  const resourcesByLessonId = new Map<string, Array<Record<string, unknown>>>();
  for (const r of lessonResourcesRes.rows) {
    const lid = String(r.lesson_id);
    const list = resourcesByLessonId.get(lid) ?? [];
    list.push({
      id: String(r.id),
      lessonId: lid,
      documentId: r.document_id ? String(r.document_id) : null,
      fileName: String(r.file_name),
      description: r.description ? String(r.description) : "",
      fileType: String(r.file_type),
      sizeBytes: Number(r.size_bytes ?? 0),
      url: r.url ? String(r.url) : null,
      allowDownload: Boolean(r.allow_download ?? true),
      createdAt: String(r.created_at),
    });
    resourcesByLessonId.set(lid, list);
  }

  const chapters = chaptersRes.rows.map((ch) => ({
    id: String(ch.id),
    cohortId: String(ch.cohort_id),
    title: String(ch.title),
    description: ch.description ? String(ch.description) : "",
    coverImageUrl: ch.cover_image_url ? String(ch.cover_image_url) : null,
    learningObjectives: Array.isArray(ch.learning_objectives)
      ? (ch.learning_objectives as unknown[]).map((o) => String(o))
      : [],
    chapterOrder: Number(ch.chapter_order ?? 1),
  }));

  const rawMaterials = materialsRes.rows.map((m) => {
    const id = String(m.id);
    return {
      id,
      cohortId: String(m.cohort_id),
      chapterId: m.chapter_id ? String(m.chapter_id) : null,
      title: String(m.title),
      type: String(m.type),
      category: String(m.category),
      url: m.url ? String(m.url) : m.media_url ? String(m.media_url) : null,
      moduleName: String(m.module_name ?? "Module 1"),
      lessonOrder: Number(m.lesson_order ?? 1),
      description: m.description ? String(m.description) : "",
      contentMarkdown: m.content_markdown ? String(m.content_markdown) : "",
      videoThumbnailUrl: m.video_thumbnail_url ? String(m.video_thumbnail_url) : null,
      videoTranscript: m.video_transcript ? String(m.video_transcript) : "",
      videoCaptionsUrl: m.video_captions_url ? String(m.video_captions_url) : null,
      practicalInstructions: m.practical_instructions
        ? String(m.practical_instructions)
        : "",
      learningObjectives: Array.isArray(m.learning_objectives)
        ? (m.learning_objectives as unknown[]).map((o) => String(o))
        : [],
      isLocked: Boolean(m.is_locked ?? false),
      durationMinutes: m.duration_minutes ? Number(m.duration_minutes) : null,
      completed: completedMaterialIds.has(id),
      bookmarked: bookmarkedLessonIds.has(id),
      personalNote: noteByLessonId.get(id) ?? "",
      resources: resourcesByLessonId.get(id) ?? [],
      addedAt: String(m.added_at),
    };
  });

  // Compute strict sequential session locking per cohort (Session N+1 unlocks only after Session N is completed)
  const lockedMaterialIds = new Set<string>();
  for (const cid of cohortIds) {
    const chs = chapters
      .filter((c) => c.cohortId === cid)
      .sort((a, b) => a.chapterOrder - b.chapterOrder);
    const mats = rawMaterials
      .filter((m) => m.cohortId === cid)
      .sort((a, b) => a.lessonOrder - b.lessonOrder);

    const ordered: typeof mats = [];
    const seen = new Set<string>();
    for (const ch of chs) {
      for (const m of mats) {
        if (seen.has(m.id)) continue;
        if (m.chapterId === ch.id || (!m.chapterId && m.moduleName === ch.title)) {
          seen.add(m.id);
          ordered.push(m);
        }
      }
    }
    for (const m of mats) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      ordered.push(m);
    }

    let previousCompleted = true;
    for (let i = 0; i < ordered.length; i += 1) {
      const item = ordered[i];
      if (!item) continue;
      if (i > 0 && !previousCompleted && !item.completed) {
        lockedMaterialIds.add(item.id);
      }
      previousCompleted = previousCompleted && item.completed;
    }

    const gated = await getGatedChapterIds(query, user.id, cid);
    for (const m of ordered) {
      if (m.chapterId && gated.has(m.chapterId) && !m.completed) {
        lockedMaterialIds.add(m.id);
      }
    }
  }

  const materials = rawMaterials.map((m) => ({
    ...m,
    isLocked: lockedMaterialIds.has(m.id),
  }));

  const assignments = assignmentsRes.rows.map((a) => {
    const sub = submissionByAssignment.get(String(a.id));
    return {
      id: String(a.id),
      cohortId: String(a.cohort_id),
      chapterId: a.chapter_id ? String(a.chapter_id) : null,
      lessonId: a.lesson_id ? String(a.lesson_id) : null,
      cohortName: String(a.cohort_name ?? ""),
      title: String(a.title),
      description: String(a.description),
      instructions: a.instructions ? String(a.instructions) : "",
      dueDate: String(a.due_date),
      maxScore: Number(a.max_score ?? 100),
      submissionFormat: String(a.submission_format ?? "text_or_file"),
      allowedFileTypes: Array.isArray(a.allowed_file_types)
        ? (a.allowed_file_types as unknown[]).map((v) => String(v))
        : ["pdf", "docx", "pptx", "zip", "png", "jpg"],
      maxFileSizeMb: Number(a.max_file_size_mb ?? 15),
      starterFiles: Array.isArray(a.starter_files_json) ? a.starter_files_json : [],
      submission: sub
        ? {
            id: String(sub.id),
            textResponse: sub.text_response ? String(sub.text_response) : "",
            score: sub.score !== null && sub.score !== undefined ? Number(sub.score) : null,
            feedback: sub.feedback ? String(sub.feedback) : null,
            status: String(sub.status),
            submittedAt: String(sub.submitted_at),
            gradedAt: sub.graded_at ? String(sub.graded_at) : null,
          }
        : null,
    };
  });

  const quizzes = quizzesRes.rows.map((q) => {
    const rawQs = Array.isArray(q.questions_json)
      ? (q.questions_json as QuizQuestion[])
      : [];
    const attempts = attemptsByQuiz.get(String(q.id)) ?? [];
    const latest = attempts[0] ?? null;
    const allowReview = q.allow_answer_review !== false;
    const canRevealAnswers = Boolean(latest) && allowReview;

    return {
      id: String(q.id),
      cohortId: String(q.cohort_id),
      chapterId: q.chapter_id ? String(q.chapter_id) : null,
      lessonId: q.lesson_id ? String(q.lesson_id) : null,
      cohortName: String(q.cohort_name ?? ""),
      title: String(q.title),
      description: q.description ? String(q.description) : "",
      passingScore: Number(q.passing_score ?? 70),
      maxAttempts: Number(q.max_attempts ?? 3),
      timeLimitMinutes:
        q.time_limit_minutes !== null && q.time_limit_minutes !== undefined
          ? Number(q.time_limit_minutes)
          : null,
      allowAnswerReview: allowReview,
      questionCount: rawQs.length,
      questions: rawQs.map((item) => {
        const qType = item.type ?? "multiple_choice";
        const pairs = item.matchingPairs ?? [];
        const matchingLeft = pairs.map((p) => p.left);
        const matchingRightOptions = [...pairs.map((p) => p.right)].sort();
        return {
          id: item.id,
          type: qType,
          prompt: item.prompt,
          options: item.options ?? [],
          marks: Number(item.marks ?? 1),
          ...(qType === "matching" ? { matchingLeft, matchingRightOptions } : {}),
          // SECURITY: Never send answer keys before the learner submits an attempt
          ...(canRevealAnswers
            ? {
                correctIndex: item.correctIndex ?? null,
                correctIndices: item.correctIndices ?? null,
                acceptedAnswers: item.acceptedAnswers ?? null,
                matchingPairs: item.matchingPairs ?? null,
                explanation: item.explanation ?? null,
              }
            : {}),
        };
      }),
      latestAttempt: latest
        ? {
            id: String(latest.id),
            score: Number(latest.score ?? 0),
            maxScore: Number(latest.max_score ?? rawQs.length),
            percentage:
              Number(latest.percentage ?? 0) > 0
                ? Number(latest.percentage)
                : Number(latest.max_score ?? 0) > 0
                ? Math.round(
                    (Number(latest.score ?? 0) / Number(latest.max_score ?? 1)) *
                      100
                  )
                : 0,
            passed: Boolean(latest.passed),
            gradingStatus: String(latest.grading_status ?? "auto_graded"),
            feedback: latest.feedback ? String(latest.feedback) : null,
            answers: (latest.answers_json as Record<string, unknown>) ?? {},
            submittedAt: String(latest.submitted_at),
          }
        : null,
      attemptsCount: attempts.length,
    };
  });

  const certByCohort = new Map(
    certsRes.rows.map((c) => [
      String(c.cohort_id),
      { id: String(c.id), status: String(c.status) },
    ])
  );
  const coverByActivity = new Map<string, string>();
  const coverByProgram = new Map<string, string>();
  for (const o of oppsRes.rows) {
    if (o.cover_image_url) {
      const img = String(o.cover_image_url);
      if (o.activity_id && !coverByActivity.has(String(o.activity_id))) {
        coverByActivity.set(String(o.activity_id), img);
      }
      if (o.program_id && !coverByProgram.has(String(o.program_id))) {
        coverByProgram.set(String(o.program_id), img);
      }
    }
  }

  const enrolledCourses = enrollsRes.rows.map((e) => {
    const cid = String(e.cohort_id);
    const cohortMats = materials.filter((m) => m.cohortId === cid);
    const completedCount = cohortMats.filter((m) => m.completed).length;
    const totalLessons = cohortMats.length;
    const nextLesson = cohortMats.find((m) => !m.completed) ?? cohortMats[0] ?? null;
    const chapterSet = new Set(cohortMats.map((m) => m.moduleName || "Chapter 1"));
    const completedMinutes = cohortMats
      .filter((m) => m.completed)
      .reduce((sum, m) => sum + Number(m.durationMinutes ?? 15), 0);
    const totalMinutes = cohortMats.reduce(
      (sum, m) => sum + Number(m.durationMinutes ?? 15),
      0
    );
    const rawEnrollProgress = Number(e.progress_percent ?? 0);
    const computedProgress =
      totalLessons > 0
        ? Math.round((completedCount / totalLessons) * 100)
        : rawEnrollProgress;
    const cert = certByCohort.get(cid) ?? null;
    const coverImage =
      (e.activity_id ? coverByActivity.get(String(e.activity_id)) : undefined) ??
      coverByProgram.get(String(e.program_id)) ??
      null;

    return {
      enrollmentId: String(e.enrollment_id),
      cohortId: cid,
      cohortName: String(e.cohort_name),
      cohortStatus: String(e.cohort_status),
      enrollmentStatus: String(e.enrollment_status),
      progressPercent: computedProgress,
      enrolledAt: String(e.enrolled_at),
      startDate: String(e.start_date),
      endDate: String(e.end_date),
      location: String(e.cohort_location ?? ""),
      activityName: String(e.activity_name ?? ""),
      activityDescription: String(e.activity_description ?? ""),
      programId: String(e.program_id),
      programName: String(e.program_name),
      programShortName: String(e.program_short_name),
      programSlug: String(e.program_slug),
      coverImage,
      mentors: mentorsByCohort.get(cid) ?? [],
      totalChapters: chapterSet.size,
      totalLessons,
      completedLessons: completedCount,
      nextLessonId: nextLesson ? nextLesson.id : null,
      nextLessonTitle: nextLesson ? nextLesson.title : null,
      completedMinutes,
      totalMinutes,
      certificateId: cert ? cert.id : null,
      certificateStatus: cert ? cert.status : null,
    };
  });

  const sessions = sessionsRes.rows.map((s) => ({
    id: String(s.id),
    cohortId: String(s.cohort_id),
    cohortName: String(s.cohort_name ?? ""),
    title: String(s.title),
    date: String(s.date),
    startTime: String(s.start_time),
    endTime: String(s.end_time),
    location: s.location ? String(s.location) : "",
    meetingLink: s.meeting_link ? String(s.meeting_link) : null,
    trainerName: s.trainer_name ? String(s.trainer_name).trim() : "",
    status: String(s.status),
    rescheduleReason: s.reschedule_reason ? String(s.reschedule_reason) : null,
  }));

  const attendanceRecords = attendanceRes.rows.map((ar) => ({
    id: String(ar.id),
    sessionId: String(ar.session_id),
    cohortId: String(ar.cohort_id),
    cohortName: String(ar.cohort_name ?? ""),
    sessionTitle: String(ar.session_title ?? ""),
    date: String(ar.session_date ?? ""),
    status: String(ar.status),
    note: ar.note ? String(ar.note) : "",
    updatedAt: String(ar.updated_at),
  }));

  const attPresentOrLate = attendanceRecords.filter(
    (r) => r.status === "present" || r.status === "late"
  ).length;
  const attendanceRatePercent =
    attendanceRecords.length > 0
      ? Math.round((attPresentOrLate / attendanceRecords.length) * 100)
      : 0;

  const avgProgress =
    enrolledCourses.length > 0
      ? Math.round(
          enrolledCourses.reduce((sum, c) => sum + c.progressPercent, 0) /
            enrolledCourses.length
        )
      : 0;

  const upcomingSessionsCount = sessions.filter(
    (s) => s.status === "scheduled" || s.status === "rescheduled"
  ).length;
  const pendingAssignmentsCount = assignments.filter((a) => !a.submission).length;
  const submittedAssignmentsCount = assignments.filter((a) => Boolean(a.submission)).length;

  const result = {
    stats: {
      enrolledCoursesCount: enrolledCourses.length,
      completedLessonsCount: materials.filter((m) => m.completed).length,
      totalLessonsCount: materials.length,
      averageProgressPercent: avgProgress,
      upcomingSessionsCount,
      pendingAssignmentsCount,
      submittedAssignmentsCount,
      attendanceRatePercent,
      certificatesCount: certsRes.rows.filter(
        (c) => c.status === "issued" || c.status === "approved"
      ).length,
      applicationsCount: appsRes.rows.length,
      openCoursesCount: oppsRes.rows.filter(
        (o) => o.status === "open" || o.status === "closing_soon"
      ).length,
    },
    programs: programsRes.rows.map((p) => ({
      id: String(p.id),
      slug: String(p.slug),
      name: String(p.name),
      shortName: String(p.short_name),
      audience: String(p.audience),
      description: String(p.description),
      mission: String(p.mission),
      status: String(p.status),
    })),
    catalogCourses: oppsRes.rows.map((o) => {
      const meta =
        o.course_meta_json && typeof o.course_meta_json === "object"
          ? (o.course_meta_json as Record<string, unknown>)
          : {};
      const cid = o.cohort_id ? String(o.cohort_id) : null;
      const chRows = cid
        ? catalogChaptersRes.rows.filter((c) => String(c.cohort_id) === cid)
        : [];
      const lRows = cid
        ? catalogLessonsRes.rows.filter((l) => String(l.cohort_id) === cid)
        : [];
      const qRows = cid
        ? catalogQuizzesRes.rows.filter((q) => String(q.cohort_id) === cid)
        : [];
      const aRows = cid
        ? catalogAssignmentsRes.rows.filter((a) => String(a.cohort_id) === cid)
        : [];

      const modules: Array<{
        id: string;
        title: string;
        description: string;
        order: number;
        lessons: Array<{
          id: string;
          title: string;
          type: string;
          durationMinutes: number | null;
          order: number;
        }>;
        quizzes: Array<{
          id: string;
          title: string;
          passingScore: number;
          questionCount: number;
        }>;
        assignments: Array<{
          id: string;
          title: string;
          dueDate: string;
          maxScore: number;
        }>;
      }> = chRows.map((ch) => {
        const chId = String(ch.id);
        const chTitle = String(ch.title ?? "");
        return {
          id: chId,
          title: chTitle,
          description: ch.description ? String(ch.description) : "",
          order: Number(ch.chapter_order ?? 1),
          lessons: lRows
            .filter(
              (l) =>
                String(l.chapter_id ?? "") === chId ||
                (!l.chapter_id && String(l.module_name ?? "") === chTitle)
            )
            .map((l) => ({
              id: String(l.id),
              title: String(l.title),
              type: String(l.type ?? "video"),
              durationMinutes: l.duration_minutes ? Number(l.duration_minutes) : null,
              order: Number(l.lesson_order ?? 1),
            })),
          quizzes: qRows
            .filter((q) => String(q.chapter_id ?? "") === chId)
            .map((q) => ({
              id: String(q.id),
              title: String(q.title),
              passingScore: Number(q.passing_score ?? 70),
              questionCount: Number(q.question_count ?? 0),
            })),
          assignments: aRows
            .filter((a) => String(a.chapter_id ?? "") === chId)
            .map((a) => ({
              id: String(a.id),
              title: String(a.title),
              dueDate: a.due_date ? String(a.due_date) : "",
              maxScore: Number(a.max_score ?? 100),
            })),
        };
      });

      const assignedLessonIds = new Set(
        modules.flatMap((m) => m.lessons.map((l) => l.id))
      );
      const orphanLessons = lRows.filter((l) => !assignedLessonIds.has(String(l.id)));
      if (orphanLessons.length > 0) {
        const byModuleName = new Map<string, typeof orphanLessons>();
        for (const l of orphanLessons) {
          const mName = String(l.module_name || "Module 1");
          const list = byModuleName.get(mName) ?? [];
          list.push(l);
          byModuleName.set(mName, list);
        }
        let nextOrder = modules.length + 1;
        for (const [mName, list] of byModuleName.entries()) {
          modules.push({
            id: `module-${nextOrder}`,
            title: mName,
            description: "",
            order: nextOrder++,
            lessons: list.map((l) => ({
              id: String(l.id),
              title: String(l.title),
              type: String(l.type ?? "video"),
              durationMinutes: l.duration_minutes ? Number(l.duration_minutes) : null,
              order: Number(l.lesson_order ?? 1),
            })),
            quizzes: [],
            assignments: [],
          });
        }
      }

      const assignedQuizIds = new Set(
        modules.flatMap((m) => m.quizzes.map((q) => q.id))
      );
      const orphanQuizzes = qRows.filter((q) => !assignedQuizIds.has(String(q.id)));
      const assignedAsgIds = new Set(
        modules.flatMap((m) => m.assignments.map((a) => a.id))
      );
      const orphanAsgs = aRows.filter((a) => !assignedAsgIds.has(String(a.id)));
      if ((orphanQuizzes.length > 0 || orphanAsgs.length > 0) && modules.length > 0) {
        modules[0]!.quizzes.push(
          ...orphanQuizzes.map((q) => ({
            id: String(q.id),
            title: String(q.title),
            passingScore: Number(q.passing_score ?? 70),
            questionCount: Number(q.question_count ?? 0),
          }))
        );
        modules[0]!.assignments.push(
          ...orphanAsgs.map((a) => ({
            id: String(a.id),
            title: String(a.title),
            dueDate: a.due_date ? String(a.due_date) : "",
            maxScore: Number(a.max_score ?? 100),
          }))
        );
      }

      return {
        id: String(o.id),
        slug: String(o.slug),
        title: String(o.title),
        cohortId: cid,
        programId: String(o.program_id),
        programName: String(o.program_name),
        programShortName: String(o.program_short_name),
        programSlug: String(o.program_slug),
        activityId: String(o.activity_id),
        category: String(o.category),
        summary: String(o.summary),
        description: String(o.description),
        eligibility: Array.isArray(o.eligibility) ? o.eligibility : [],
        benefits: Array.isArray(o.benefits) ? o.benefits : [],
        requirements: Array.isArray(o.requirements) ? o.requirements : [],
        ageMin: Number(o.age_min ?? 15),
        ageMax: Number(o.age_max ?? 35),
        genderFocus: String(o.gender_focus ?? "all"),
        location: String(o.location ?? ""),
        mode: String(o.mode ?? "in_person"),
        deadline: o.deadline ? String(o.deadline) : "",
        status: String(o.status),
        coverImage: o.cover_image_url ? String(o.cover_image_url) : null,
        // The course editor stores durationLabel / estimatedHours / instructorName
        // (older rows may use duration / learningHours / instructor).
        level: meta.level ? String(meta.level) : "beginner",
        duration: String(meta.durationLabel ?? meta.duration ?? ""),
        learningHours:
          Number(meta.estimatedHours ?? meta.learningHours ?? 0) > 0
            ? Number(meta.estimatedHours ?? meta.learningHours)
            : null,
        instructor: String(meta.instructorName ?? meta.instructor ?? ""),
        language: meta.language ? String(meta.language) : "English",
        subtitle: meta.subtitle ? String(meta.subtitle) : "",
        targetAudience: meta.targetAudience ? String(meta.targetAudience) : "",
        learningObjectives: strList(meta.learningObjectives),
        skills: strList(meta.skills),
        prerequisites: strList(meta.prerequisites),
        tags: strList(meta.tags),
        isFree: meta.isFree !== false,
        priceAmount: Number(meta.priceAmount ?? 0) || 0,
        maxLearners: Number(meta.maxLearners ?? 0) > 0 ? Number(meta.maxLearners) : null,
        accessDurationDays:
          Number(meta.accessDurationDays ?? 0) > 0 ? Number(meta.accessDurationDays) : null,
        certificateEnabled: meta.certificateEnabled !== false,
        startDate: o.start_date ? new Date(String(o.start_date)).toISOString() : "",
        endDate: typeof meta.endDate === "string" ? meta.endDate : "",
        totalChapters: modules.length,
        totalLessons: lRows.length,
        totalQuizzes: qRows.length,
        totalAssignments: aRows.length,
        curriculum: modules,
      };
    }),
    enrolledCourses,
    applications: appsRes.rows.map((a) => ({
      id: String(a.id),
      reference: String(a.reference),
      opportunityId: String(a.opportunity_id),
      opportunityTitle: String(a.opportunity_title ?? "Course Application"),
      opportunityCategory: String(a.opportunity_category ?? ""),
      opportunityMode: String(a.opportunity_mode ?? "in_person"),
      opportunityLocation: String(a.opportunity_location ?? ""),
      programId: String(a.program_id),
      programName: String(a.program_name ?? ""),
      programShortName: String(a.program_short_name ?? ""),
      coverImage: a.cover_image_url ? String(a.cover_image_url) : null,
      status: String(a.status),
      currentStep: Number(a.current_step ?? 1),
      submittedAt: a.submitted_at ? String(a.submitted_at) : null,
      createdAt: String(a.created_at),
      updatedAt: String(a.updated_at),
    })),
    sessions,
    chapters,
    materials,
    assignments,
    quizzes,
    attendanceRecords,
    certificates: certsRes.rows.map((c) => ({
      id: String(c.id),
      cohortId: String(c.cohort_id),
      cohortName: String(c.cohort_name ?? ""),
      programName: String(c.program_name ?? ""),
      verificationCode: String(c.verification_code),
      status: String(c.status),
      issuedAt: c.issued_at ? String(c.issued_at) : null,
      createdAt: String(c.created_at),
    })),
    announcements: announcementsRes.rows.map((an) => ({
      id: String(an.id),
      programId: an.program_id ? String(an.program_id) : null,
      cohortId: an.cohort_id ? String(an.cohort_id) : null,
      programName: an.program_name ? String(an.program_name) : null,
      cohortName: an.cohort_name ? String(an.cohort_name) : null,
      authorName: an.author_name ? String(an.author_name).trim() : "Songa Team",
      title: String(an.title),
      body: String(an.body),
      audience: String(an.audience),
      publishedAt: String(an.published_at),
    })),
    messages: messagesRes.rows.map((m) => ({
      id: String(m.id),
      senderId: String(m.sender_id),
      recipientId: String(m.recipient_id),
      senderName: m.sender_name ? String(m.sender_name).trim() : "",
      recipientName: m.recipient_name ? String(m.recipient_name).trim() : "",
      subject: String(m.subject),
      body: String(m.body),
      readAt: m.read_at ? String(m.read_at) : null,
      createdAt: String(m.created_at),
    })),
  };
  cacheService.set(cacheKey, result, 45);
  return result;
}

function computeQuizTotalMarks(questions: QuizQuestion[]): number {
  return questions.reduce((sum, q) => sum + Number(q.marks ?? 1), 0);
}

function mapQuizRow(row: Record<string, unknown>) {
  const qs = Array.isArray(row.questions_json)
    ? (row.questions_json as QuizQuestion[])
    : [];
  const totalMarks =
    Number(row.total_marks ?? 0) > 0
      ? Number(row.total_marks)
      : computeQuizTotalMarks(qs);
  return {
    id: String(row.id),
    cohortId: String(row.cohort_id),
    chapterId: row.chapter_id ? String(row.chapter_id) : null,
    lessonId: row.lesson_id ? String(row.lesson_id) : null,
    title: String(row.title),
    description: row.description ? String(row.description) : "",
    instructions: row.instructions ? String(row.instructions) : "",
    timeLimitMinutes: row.time_limit_minutes ? Number(row.time_limit_minutes) : null,
    totalMarks,
    passingScore: Number(row.passing_score ?? 70),
    maxAttempts: Number(row.max_attempts ?? 3),
    availableFrom: row.available_from ? String(row.available_from) : null,
    availableUntil: row.available_until ? String(row.available_until) : null,
    randomizeQuestions: Boolean(row.randomize_questions ?? false),
    showResultsImmediately: Boolean(row.show_results_immediately ?? true),
    allowAnswerReview: Boolean(row.allow_answer_review ?? true),
    questions: qs,
    questionCount: qs.length,
    attemptCount: Number(row.attempt_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: row.updated_at ? String(row.updated_at) : String(row.created_at),
  };
}

export async function listQuizzes(
  user: AuthenticatedRequestUser,
  cohortId?: string
) {
  const { query } = getDeps();
  if (cohortId) {
    await assertCohortAccess(user, cohortId);
  }
  const res = cohortId
    ? await query<Record<string, unknown>>(
        `
          SELECT q.*,
            (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count
          FROM course_quizzes q
          WHERE q.cohort_id = $1
          ORDER BY q.created_at ASC
        `,
        [cohortId]
      )
    : await query<Record<string, unknown>>(
        `
          SELECT q.*,
            (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count
          FROM course_quizzes q
          ORDER BY q.created_at DESC
          LIMIT 100
        `
      );
  return res.rows.map(mapQuizRow);
}

export async function createQuiz(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    chapterId?: string;
    lessonId?: string;
    title: string;
    description?: string;
    instructions?: string;
    timeLimitMinutes?: number;
    passingScore: number;
    maxAttempts?: number;
    availableFrom?: string;
    availableUntil?: string;
    randomizeQuestions?: boolean;
    showResultsImmediately?: boolean;
    allowAnswerReview?: boolean;
    questions: QuizQuestion[];
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();

  const totalMarks = computeQuizTotalMarks(input.questions);

  const res = await query<Record<string, unknown>>(
    `
      INSERT INTO course_quizzes (
        cohort_id, chapter_id, lesson_id, title, description, instructions,
        time_limit_minutes, total_marks, passing_score, max_attempts,
        available_from, available_until, randomize_questions,
        show_results_immediately, allow_answer_review, questions_json, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17)
      RETURNING *, 0::int AS attempt_count
    `,
    [
      input.cohortId,
      input.chapterId ?? null,
      input.lessonId ?? null,
      input.title.trim(),
      input.description?.trim() || null,
      input.instructions?.trim() || null,
      input.timeLimitMinutes ?? null,
      totalMarks,
      input.passingScore,
      input.maxAttempts ?? 3,
      input.availableFrom ?? null,
      input.availableUntil ?? null,
      input.randomizeQuestions ?? false,
      input.showResultsImmediately ?? true,
      input.allowAnswerReview ?? true,
      JSON.stringify(input.questions),
      user.id,
    ]
  );

  const row = res.rows[0];
  if (!row) throw new NotFoundError("Quiz creation returned no row");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapQuizRow(row);
}

export async function updateQuiz(
  user: AuthenticatedRequestUser,
  quizId: string,
  input: {
    chapterId?: string | null;
    lessonId?: string | null;
    title?: string;
    description?: string | null;
    instructions?: string | null;
    timeLimitMinutes?: number | null;
    passingScore?: number;
    maxAttempts?: number;
    availableFrom?: string | null;
    availableUntil?: string | null;
    randomizeQuestions?: boolean;
    showResultsImmediately?: boolean;
    allowAnswerReview?: boolean;
    questions?: QuizQuestion[];
  }
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM course_quizzes WHERE id = $1",
    [quizId]
  );
  const quiz = existing.rows[0];
  if (!quiz) throw new NotFoundError("Quiz not found");
  await assertCohortAccess(user, quiz.cohort_id);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.chapterId !== undefined) {
    params.push(input.chapterId ?? null);
    sets.push(`chapter_id = $${params.length}`);
  }
  if (input.lessonId !== undefined) {
    params.push(input.lessonId ?? null);
    sets.push(`lesson_id = $${params.length}`);
  }
  if (input.title !== undefined) {
    params.push(input.title.trim());
    sets.push(`title = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description ? input.description.trim() : null);
    sets.push(`description = $${params.length}`);
  }
  if (input.instructions !== undefined) {
    params.push(input.instructions ? input.instructions.trim() : null);
    sets.push(`instructions = $${params.length}`);
  }
  if (input.timeLimitMinutes !== undefined) {
    params.push(input.timeLimitMinutes ?? null);
    sets.push(`time_limit_minutes = $${params.length}`);
  }
  if (input.passingScore !== undefined) {
    params.push(input.passingScore);
    sets.push(`passing_score = $${params.length}`);
  }
  if (input.maxAttempts !== undefined) {
    params.push(input.maxAttempts);
    sets.push(`max_attempts = $${params.length}`);
  }
  if (input.availableFrom !== undefined) {
    params.push(input.availableFrom ?? null);
    sets.push(`available_from = $${params.length}`);
  }
  if (input.availableUntil !== undefined) {
    params.push(input.availableUntil ?? null);
    sets.push(`available_until = $${params.length}`);
  }
  if (input.randomizeQuestions !== undefined) {
    params.push(input.randomizeQuestions);
    sets.push(`randomize_questions = $${params.length}`);
  }
  if (input.showResultsImmediately !== undefined) {
    params.push(input.showResultsImmediately);
    sets.push(`show_results_immediately = $${params.length}`);
  }
  if (input.allowAnswerReview !== undefined) {
    params.push(input.allowAnswerReview);
    sets.push(`allow_answer_review = $${params.length}`);
  }
  if (input.questions !== undefined) {
    params.push(JSON.stringify(input.questions));
    sets.push(`questions_json = $${params.length}::jsonb`);
    params.push(computeQuizTotalMarks(input.questions));
    sets.push(`total_marks = $${params.length}`);
  }

  if (sets.length === 0) {
    throw new ValidationError("No quiz fields provided to update");
  }

  sets.push("updated_at = NOW()");
  params.push(quiz.id);

  const res = await query<Record<string, unknown>>(
    `
      UPDATE course_quizzes
      SET ${sets.join(", ")}
      WHERE id = $${params.length}
      RETURNING *,
        (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = course_quizzes.id) AS attempt_count
    `,
    params
  );

  const row = res.rows[0];
  if (!row) throw new NotFoundError("Quiz not found");

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${quiz.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return mapQuizRow(row);
}

export async function deleteQuiz(
  user: AuthenticatedRequestUser,
  quizId: string
) {
  const { query } = getDeps();

  const existing = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM course_quizzes WHERE id = $1",
    [quizId]
  );
  const quiz = existing.rows[0];
  if (!quiz) throw new NotFoundError("Quiz not found");
  await assertCohortAccess(user, quiz.cohort_id);

  await query("DELETE FROM course_quizzes WHERE id = $1", [quiz.id]);

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${quiz.cohort_id}`, "role:applicant", "role:participant"],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return { deleted: true, id: quiz.id };
}

export async function listQuizResults(
  user: AuthenticatedRequestUser,
  quizId: string
) {
  const { query } = getDeps();

  const qRes = await query<{ id: string; cohort_id: string; title: string }>(
    "SELECT id, cohort_id, title FROM course_quizzes WHERE id = $1",
    [quizId]
  );
  const quiz = qRes.rows[0];
  if (!quiz) throw new NotFoundError("Quiz not found");
  await assertCohortAccess(user, quiz.cohort_id);

  const res = await query<Record<string, unknown>>(
    `
      SELECT qa.id, qa.quiz_id, qa.participant_id, qa.attempt_number,
             qa.answers_json, qa.score, qa.max_score, qa.percentage, qa.passed,
             qa.grading_status, qa.feedback, qa.submitted_at, qa.graded_at,
             CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
             u.email AS learner_email
      FROM quiz_attempts qa
      INNER JOIN users u ON u.id = qa.participant_id
      WHERE qa.quiz_id = $1
      ORDER BY qa.submitted_at DESC
    `,
    [quiz.id]
  );

  return res.rows.map((r) => {
    const score = Number(r.score ?? 0);
    const maxScore = Number(r.max_score ?? 0);
    const percentage =
      Number(r.percentage ?? 0) > 0
        ? Number(r.percentage)
        : maxScore > 0
        ? Math.round((score / maxScore) * 100)
        : 0;
    return {
      id: String(r.id),
      quizId: String(r.quiz_id),
      quizTitle: quiz.title,
      participantId: String(r.participant_id),
      learnerName: String(r.learner_name ?? "").trim(),
      learnerEmail: String(r.learner_email ?? ""),
      attemptNumber: Number(r.attempt_number ?? 1),
      answers: (r.answers_json as Record<string, unknown>) ?? {},
      score,
      maxScore,
      percentage,
      passed: Boolean(r.passed),
      gradingStatus: String(r.grading_status ?? "auto_graded"),
      feedback: r.feedback ? String(r.feedback) : "",
      submittedAt: String(r.submitted_at),
      gradedAt: r.graded_at ? String(r.graded_at) : null,
    };
  });
}

export async function gradeQuizAttempt(
  user: AuthenticatedRequestUser,
  attemptId: string,
  input: { score: number; feedback?: string }
) {
  const { query } = getDeps();

  const existing = await query<{
    id: string;
    quiz_id: string;
    cohort_id: string;
    participant_id: string;
    max_score: number;
    passing_score: number;
  }>(
    `
      SELECT qa.id, qa.quiz_id, q.cohort_id, qa.participant_id, qa.max_score, q.passing_score
      FROM quiz_attempts qa
      INNER JOIN course_quizzes q ON q.id = qa.quiz_id
      WHERE qa.id = $1
    `,
    [attemptId]
  );
  const att = existing.rows[0];
  if (!att) throw new NotFoundError("Quiz attempt not found");
  await assertCohortAccess(user, att.cohort_id);

  const maxScore = Math.max(1, Number(att.max_score ?? 1));
  const clampedScore = Math.min(maxScore, Math.max(0, Math.round(input.score)));
  const percentage = Math.round((clampedScore / maxScore) * 100);
  const passed = percentage >= Number(att.passing_score ?? 70);

  const updated = await query(
    `
      UPDATE quiz_attempts
      SET score = $1,
          percentage = $2,
          passed = $3,
          grading_status = 'graded',
          graded_by = $4,
          graded_at = NOW(),
          feedback = $5
      WHERE id = $6
      RETURNING *
    `,
    [clampedScore, percentage, passed, user.id, input.feedback?.trim() || null, att.id]
  );
  await recomputeParticipantProgress({ query }, att.participant_id, att.cohort_id);
  await notifyLearnerGraded(att.participant_id, {
    title: "Your quiz was graded",
    body: `You scored ${clampedScore} out of ${maxScore} (${percentage}%).`,
    link: "/applicant/my-courses",
  });
  realtimeService.emitToRooms([`user:${att.participant_id}`], SOCKET_EVENTS.NOTIFICATION_NEW, {
    category: "Training",
  });

  realtimeService.broadcastInvalidation({
    rooms: [`user:${att.participant_id}`, `cohort:${att.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return updated.rows[0];
}

export async function attemptQuiz(
  user: AuthenticatedRequestUser,
  quizId: string,
  answers: Record<string, unknown>
) {
  const { query } = getDeps();

  const qRes = await query<{
    id: string;
    cohort_id: string;
    questions_json: QuizQuestion[];
    passing_score: number;
    max_attempts: number;
  }>(
    "SELECT id, cohort_id, questions_json, passing_score, max_attempts FROM course_quizzes WHERE id = $1",
    [quizId]
  );
  const quiz = qRes.rows[0];
  if (!quiz) throw new NotFoundError("Quiz not found");
  await assertCohortAccess(user, quiz.cohort_id);

  const priorRes = await query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM quiz_attempts WHERE quiz_id = $1 AND participant_id = $2",
    [quiz.id, user.id]
  );
  const priorAttempts = priorRes.rows[0]?.count ?? 0;
  const maxAttempts = Number(quiz.max_attempts ?? 3);
  if (priorAttempts >= maxAttempts) {
    throw new ValidationError(
      `Maximum attempts (${maxAttempts}) reached for this quiz`
    );
  }

  const questions = Array.isArray(quiz.questions_json) ? quiz.questions_json : [];
  let maxScore = 0;
  let score = 0;
  let needsManualGrading = false;

  const review = questions.map((q) => {
    const qType = q.type ?? "multiple_choice";
    const marks = Number(q.marks ?? 1);
    maxScore += marks;
    const rawAns = answers[q.id];
    let correct = false;

    if (qType === "multiple_choice" || qType === "true_false") {
      correct = typeof rawAns === "number" && rawAns === q.correctIndex;
    } else if (qType === "multi_select") {
      const expected = [...(q.correctIndices ?? [])].sort((a, b) => a - b);
      const selected = Array.isArray(rawAns)
        ? [...rawAns.map((n) => Number(n))].sort((a, b) => a - b)
        : [];
      correct =
        expected.length > 0 &&
        expected.length === selected.length &&
        expected.every((v, i) => v === selected[i]);
    } else if (qType === "fill_blank") {
      const text = typeof rawAns === "string" ? rawAns.trim().toLowerCase() : "";
      const accepted = (q.acceptedAnswers ?? []).map((a) => a.trim().toLowerCase());
      correct = text.length > 0 && accepted.includes(text);
    } else if (qType === "short_answer") {
      const accepted = (q.acceptedAnswers ?? []).map((a) => a.trim().toLowerCase());
      if (accepted.length > 0) {
        const text = typeof rawAns === "string" ? rawAns.trim().toLowerCase() : "";
        correct = text.length > 0 && accepted.includes(text);
      } else {
        needsManualGrading = true;
      }
    } else if (qType === "matching") {
      const pairs = q.matchingPairs ?? [];
      const submittedMap =
        rawAns && typeof rawAns === "object"
          ? (rawAns as Record<string, string>)
          : {};
      correct =
        pairs.length > 0 &&
        pairs.every(
          (p) =>
            (submittedMap[p.left] ?? "").trim().toLowerCase() ===
            p.right.trim().toLowerCase()
        );
    }

    if (correct) score += marks;

    return {
      questionId: q.id,
      type: qType,
      prompt: q.prompt,
      options: q.options ?? [],
      selectedAnswer: rawAns ?? null,
      correctIndex: q.correctIndex ?? null,
      correctIndices: q.correctIndices ?? null,
      acceptedAnswers: q.acceptedAnswers ?? null,
      matchingPairs: q.matchingPairs ?? null,
      correct,
      marksAwarded: correct ? marks : 0,
      maxMarks: marks,
      explanation: q.explanation ?? null,
    };
  });

  const roundedScore = Math.round(score);
  const roundedMax = Math.max(1, Math.round(maxScore));
  const pct = Math.round((roundedScore / roundedMax) * 100);
  const passed = !needsManualGrading && pct >= Number(quiz.passing_score ?? 70);
  const gradingStatus = needsManualGrading ? "pending_manual" : "auto_graded";

  const saved = await query(
    `
      INSERT INTO quiz_attempts (
        quiz_id, participant_id, attempt_number, answers_json,
        score, max_score, percentage, passed, grading_status
      )
      VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
      RETURNING *
    `,
    [
      quiz.id,
      user.id,
      priorAttempts + 1,
      JSON.stringify(answers),
      roundedScore,
      roundedMax,
      pct,
      passed,
      gradingStatus,
    ]
  );
  await recomputeParticipantProgress({ query }, user.id, quiz.cohort_id);

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `cohort:${quiz.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return {
    attempt: saved.rows[0],
    score: roundedScore,
    maxScore: roundedMax,
    percent: pct,
    passed,
    gradingStatus,
    review,
  };
}

export async function getAdminAssessmentsHub(user: AuthenticatedRequestUser) {
  const cacheKey = `learning:hub:${user.id}:${user.role}:${(user.assignedProgramIds ?? []).join(",")}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();

  let cohortsRes: {
    rows: Array<{ id: string; name: string; program_name: string }>;
  };

  if (user.role === "coordinator" || user.role === "manager") {
    const programIds = user.assignedProgramIds ?? [];
    if (programIds.length === 0) {
      return {
        stats: {
          totalQuizzes: 0,
          totalAssignments: 0,
          pendingAssignmentGrades: 0,
          pendingQuizGrades: 0,
          totalGraded: 0,
          lateSubmissions: 0,
        },
        cohorts: [],
        quizzes: [],
        assignments: [],
        submissions: [],
        quizAttempts: [],
      };
    }
    cohortsRes = await query<{ id: string; name: string; program_name: string }>(
      `
        SELECT c.id, c.name, p.name AS program_name
        FROM cohorts c
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        INNER JOIN programs p ON p.id = pa.program_id
        WHERE pa.program_id = ANY($1::uuid[])
        ORDER BY c.created_at DESC
      `,
      [programIds]
    );
  } else if (user.role === "mentor") {
    cohortsRes = await query<{ id: string; name: string; program_name: string }>(
      `
        SELECT c.id, c.name, p.name AS program_name
        FROM cohorts c
        INNER JOIN cohort_mentors cm ON cm.cohort_id = c.id
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        INNER JOIN programs p ON p.id = pa.program_id
        WHERE cm.mentor_id = $1
        ORDER BY c.created_at DESC
      `,
      [user.id]
    );
  } else {
    cohortsRes = await query<{ id: string; name: string; program_name: string }>(
      `
        SELECT c.id, c.name, p.name AS program_name
        FROM cohorts c
        INNER JOIN program_activities pa ON pa.id = c.activity_id
        INNER JOIN programs p ON p.id = pa.program_id
        ORDER BY c.created_at DESC
      `
    );
  }

  const cohortIds = cohortsRes.rows.map((c) => c.id);
  if (cohortIds.length === 0) {
    return {
      stats: {
        totalQuizzes: 0,
        totalAssignments: 0,
        pendingAssignmentGrades: 0,
        pendingQuizGrades: 0,
        totalGraded: 0,
        lateSubmissions: 0,
      },
      cohorts: [],
      quizzes: [],
      assignments: [],
      submissions: [],
      quizAttempts: [],
    };
  }

  const [chaptersRes, lessonsRes, quizzesRes, assignmentsRes, submissionsRes, attemptsRes] =
    await Promise.all([
      query<{ id: string; cohort_id: string; title: string }>(
        `
          SELECT id, cohort_id, title
          FROM course_chapters
          WHERE cohort_id = ANY($1::uuid[])
          ORDER BY chapter_order ASC, created_at ASC
        `,
        [cohortIds]
      ),
      query<{ id: string; cohort_id: string; chapter_id: string | null; title: string; lesson_order: number | null }>(
        `
          SELECT id, cohort_id, chapter_id, title, lesson_order
          FROM learning_materials
          WHERE cohort_id = ANY($1::uuid[])
          ORDER BY lesson_order ASC, added_at ASC
        `,
        [cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT q.id, q.cohort_id, q.chapter_id, q.title, q.description,
                 q.time_limit_minutes, q.total_marks, q.passing_score, q.max_attempts,
                 q.questions_json, q.created_at,
                 c.name AS cohort_name,
                 cc.title AS chapter_title,
                 (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count,
                 (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = q.id AND qa.grading_status = 'pending_manual') AS pending_manual_count
          FROM course_quizzes q
          INNER JOIN cohorts c ON c.id = q.cohort_id
          LEFT JOIN course_chapters cc ON cc.id = q.chapter_id
          WHERE q.cohort_id = ANY($1::uuid[])
          ORDER BY q.created_at DESC
        `,
        [cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT a.id, a.cohort_id, a.chapter_id, a.title, a.description,
                 a.assignment_type, a.due_date, a.max_score, a.passing_score,
                 a.rubric_json, a.created_at,
                 c.name AS cohort_name,
                 cc.title AS chapter_title,
                 (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id) AS submission_count,
                 (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id AND s.status = 'graded') AS graded_count,
                 (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id AND s.status IN ('submitted', 'late', 'under_review')) AS pending_grade_count,
                 (SELECT COUNT(*)::int FROM submissions s WHERE s.assignment_id = a.id AND (s.is_late = TRUE OR s.status = 'late')) AS late_count
          FROM assignments a
          INNER JOIN cohorts c ON c.id = a.cohort_id
          LEFT JOIN course_chapters cc ON cc.id = a.chapter_id
          WHERE a.cohort_id = ANY($1::uuid[])
          ORDER BY a.due_date DESC NULLS LAST, a.created_at DESC
        `,
        [cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT s.id, s.assignment_id, s.participant_id, s.status::text AS status,
                 s.attempt_number, s.is_late, s.submitted_at, s.text_response,
                 s.score, s.feedback, s.feedback_document_id, s.rubric_scores_json,
                 s.graded_at,
                 a.cohort_id, a.title AS assignment_title, a.max_score, a.passing_score,
                 a.rubric_json,
                 c.name AS cohort_name,
                 CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
                 u.email AS learner_email,
                 fd.file_name AS feedback_file_name,
                 COALESCE(
                   (
                     SELECT json_agg(
                       json_build_object(
                         'id', ud.id,
                         'fileName', ud.file_name,
                         'mimeType', ud.mime_type,
                         'sizeBytes', ud.size_bytes
                       )
                     )
                     FROM uploaded_documents ud
                     WHERE ud.submission_id = s.id
                   ),
                   '[]'::json
                 ) AS documents
          FROM submissions s
          INNER JOIN assignments a ON a.id = s.assignment_id
          INNER JOIN cohorts c ON c.id = a.cohort_id
          INNER JOIN users u ON u.id = s.participant_id
          LEFT JOIN uploaded_documents fd ON fd.id = s.feedback_document_id
          WHERE a.cohort_id = ANY($1::uuid[])
          ORDER BY
            CASE WHEN s.status IN ('submitted', 'late', 'under_review') THEN 0 ELSE 1 END ASC,
            s.submitted_at DESC NULLS LAST
          LIMIT 300
        `,
        [cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT qa.id, qa.quiz_id, qa.participant_id, qa.attempt_number,
                 qa.answers_json, qa.score, qa.max_score, qa.percentage, qa.passed,
                 qa.grading_status, qa.feedback, qa.submitted_at, qa.graded_at,
                 q.cohort_id, q.title AS quiz_title, q.passing_score, q.questions_json,
                 c.name AS cohort_name,
                 CONCAT(u.first_name, ' ', u.last_name) AS learner_name,
                 u.email AS learner_email
          FROM quiz_attempts qa
          INNER JOIN course_quizzes q ON q.id = qa.quiz_id
          INNER JOIN cohorts c ON c.id = q.cohort_id
          INNER JOIN users u ON u.id = qa.participant_id
          WHERE q.cohort_id = ANY($1::uuid[])
          ORDER BY
            CASE WHEN qa.grading_status = 'pending_manual' THEN 0 ELSE 1 END ASC,
            qa.submitted_at DESC
          LIMIT 300
        `,
        [cohortIds]
      ),
    ]);

  const chaptersByCohort = new Map<string, Array<{ id: string; title: string }>>();
  for (const ch of chaptersRes.rows) {
    const list = chaptersByCohort.get(ch.cohort_id) ?? [];
    list.push({ id: ch.id, title: ch.title });
    chaptersByCohort.set(ch.cohort_id, list);
  }

  const lessonsByCohort = new Map<
    string,
    Array<{ id: string; chapterId: string | null; title: string }>
  >();
  for (const l of lessonsRes.rows) {
    const list = lessonsByCohort.get(l.cohort_id) ?? [];
    list.push({ id: l.id, chapterId: l.chapter_id, title: l.title });
    lessonsByCohort.set(l.cohort_id, list);
  }

  const cohorts = cohortsRes.rows.map((c) => ({
    id: c.id,
    name: c.name,
    programName: c.program_name,
    chapters: chaptersByCohort.get(c.id) ?? [],
    lessons: lessonsByCohort.get(c.id) ?? [],
  }));

  const quizzes = quizzesRes.rows.map((q) => {
    const questions = Array.isArray(q.questions_json) ? q.questions_json : [];
    return {
      id: String(q.id),
      cohortId: String(q.cohort_id),
      cohortName: String(q.cohort_name ?? ""),
      chapterId: q.chapter_id ? String(q.chapter_id) : null,
      chapterTitle: q.chapter_title ? String(q.chapter_title) : null,
      title: String(q.title),
      description: q.description ? String(q.description) : "",
      timeLimitMinutes:
        q.time_limit_minutes !== null && q.time_limit_minutes !== undefined
          ? Number(q.time_limit_minutes)
          : null,
      totalMarks: Number(q.total_marks ?? 0),
      passingScore: Number(q.passing_score ?? 70),
      maxAttempts: Number(q.max_attempts ?? 3),
      questionCount: questions.length,
      attemptCount: Number(q.attempt_count ?? 0),
      pendingManualCount: Number(q.pending_manual_count ?? 0),
      createdAt: String(q.created_at),
    };
  });

  const assignments = assignmentsRes.rows.map((a) => ({
    id: String(a.id),
    cohortId: String(a.cohort_id),
    cohortName: String(a.cohort_name ?? ""),
    chapterId: a.chapter_id ? String(a.chapter_id) : null,
    chapterTitle: a.chapter_title ? String(a.chapter_title) : null,
    title: String(a.title),
    description: a.description ? String(a.description) : "",
    assignmentType: String(a.assignment_type ?? "written"),
    dueDate: a.due_date ? String(a.due_date) : "",
    maxScore: Number(a.max_score ?? 100),
    passingScore: Number(a.passing_score ?? 50),
    rubric: Array.isArray(a.rubric_json) ? a.rubric_json : [],
    submissionCount: Number(a.submission_count ?? 0),
    gradedCount: Number(a.graded_count ?? 0),
    pendingGradeCount: Number(a.pending_grade_count ?? 0),
    lateCount: Number(a.late_count ?? 0),
    createdAt: String(a.created_at),
  }));

  const submissions = submissionsRes.rows.map((s) => ({
    id: String(s.id),
    assignmentId: String(s.assignment_id),
    assignmentTitle: String(s.assignment_title ?? ""),
    cohortId: String(s.cohort_id),
    cohortName: String(s.cohort_name ?? ""),
    participantId: String(s.participant_id),
    learnerName: String(s.learner_name ?? "").trim() || String(s.learner_email ?? ""),
    learnerEmail: String(s.learner_email ?? ""),
    status: String(s.status),
    attemptNumber: Number(s.attempt_number ?? 1),
    isLate: Boolean(s.is_late ?? s.status === "late"),
    submittedAt: s.submitted_at ? String(s.submitted_at) : null,
    textResponse: s.text_response ? String(s.text_response) : "",
    score: s.score !== null && s.score !== undefined ? Number(s.score) : null,
    maxScore: Number(s.max_score ?? 100),
    passingScore: Number(s.passing_score ?? 50),
    rubric: Array.isArray(s.rubric_json) ? s.rubric_json : [],
    feedback: s.feedback ? String(s.feedback) : "",
    feedbackDocumentId: s.feedback_document_id ? String(s.feedback_document_id) : null,
    feedbackFileName: s.feedback_file_name ? String(s.feedback_file_name) : null,
    rubricScores: (s.rubric_scores_json as Record<string, number>) ?? {},
    documents: Array.isArray(s.documents) ? s.documents : [],
    gradedAt: s.graded_at ? String(s.graded_at) : null,
  }));

  const quizAttempts = attemptsRes.rows.map((qa) => {
    const score = Number(qa.score ?? 0);
    const maxScore = Number(qa.max_score ?? 0);
    const percentage =
      Number(qa.percentage ?? 0) > 0
        ? Number(qa.percentage)
        : maxScore > 0
        ? Math.round((score / maxScore) * 100)
        : 0;
    const rawQuestions = Array.isArray(qa.questions_json)
      ? (qa.questions_json as Array<Record<string, unknown>>)
      : [];
    const shortAnswerQuestions = rawQuestions
      .filter((q) => String(q.type ?? "") === "short_answer")
      .map((q) => ({
        id: String(q.id ?? ""),
        prompt: String(q.prompt ?? ""),
        marks: Number(q.marks ?? 1),
      }));

    return {
      id: String(qa.id),
      quizId: String(qa.quiz_id),
      quizTitle: String(qa.quiz_title ?? ""),
      cohortId: String(qa.cohort_id),
      cohortName: String(qa.cohort_name ?? ""),
      participantId: String(qa.participant_id),
      learnerName: String(qa.learner_name ?? "").trim() || String(qa.learner_email ?? ""),
      learnerEmail: String(qa.learner_email ?? ""),
      attemptNumber: Number(qa.attempt_number ?? 1),
      answers: (qa.answers_json as Record<string, unknown>) ?? {},
      shortAnswerQuestions,
      score,
      maxScore,
      percentage,
      passingScore: Number(qa.passing_score ?? 70),
      passed: Boolean(qa.passed),
      gradingStatus: String(qa.grading_status ?? "auto_graded"),
      feedback: qa.feedback ? String(qa.feedback) : "",
      submittedAt: String(qa.submitted_at),
      gradedAt: qa.graded_at ? String(qa.graded_at) : null,
    };
  });

  const pendingAssignmentGrades = submissions.filter((s) =>
    ["submitted", "late", "under_review"].includes(s.status)
  ).length;
  const pendingQuizGrades = quizAttempts.filter(
    (a) => a.gradingStatus === "pending_manual"
  ).length;
  const totalGraded =
    submissions.filter((s) => s.status === "graded").length +
    quizAttempts.filter((a) => a.gradingStatus !== "pending_manual").length;
  const lateSubmissions = submissions.filter((s) => s.isLate).length;

  const hubResult = {
    stats: {
      totalQuizzes: quizzes.length,
      totalAssignments: assignments.length,
      pendingAssignmentGrades,
      pendingQuizGrades,
      totalGraded,
      lateSubmissions,
    },
    cohorts,
    quizzes,
    assignments,
    submissions,
    quizAttempts,
  };
  cacheService.set(cacheKey, hubResult, 45);
  return hubResult;
}

/**
 * Instant self-enrollment for already-registered applicants/learners so they
 * can click "Start Studying" on any published course without registering again.
 */
export async function enrollInCatalogCourse(
  user: AuthenticatedRequestUser,
  opportunityId: string
) {
  const { query } = getDeps();

  const oppRes = await query<{
    id: string;
    title: string;
    program_id: string;
    activity_id: string | null;
    location: string | null;
    program_name: string;
  }>(
    `
      SELECT o.id, o.title, o.program_id, o.activity_id, o.location, p.name AS program_name
      FROM opportunities o
      INNER JOIN programs p ON p.id = o.program_id
      WHERE o.id = $1
        AND o.status != 'draft'
        AND COALESCE(o.publish_status, 'published') = 'published'
    `,
    [opportunityId]
  );

  const opp = oppRes.rows[0];
  if (!opp) {
    throw new NotFoundError("Published course not found");
  }

  // Resolve the best matching cohort for this course
  const cohortRes = await query<{ id: string; name: string }>(
    `
      SELECT c.id, c.name
      FROM cohorts c
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      WHERE pa.program_id = $1
        AND (c.opportunity_id IS NULL OR c.opportunity_id = $4::uuid)
      ORDER BY
        CASE WHEN c.opportunity_id = $4::uuid THEN 0 ELSE 1 END ASC,
        CASE WHEN $2::uuid IS NOT NULL AND c.activity_id = $2::uuid THEN 0 ELSE 1 END ASC,
        CASE WHEN LOWER(c.name) = LOWER($3) THEN 0 ELSE 1 END ASC,
        c.created_at DESC
      LIMIT 1
    `,
    [opp.program_id, opp.activity_id, opp.title, opp.id]
  );

  let cohortId = cohortRes.rows[0]?.id ?? null;
  let cohortName = cohortRes.rows[0]?.name ?? opp.title;

  if (!cohortId) {
    let activityId = opp.activity_id;
    if (!activityId) {
      const actRes = await query<{ id: string }>(
        "SELECT id FROM program_activities WHERE program_id = $1 ORDER BY created_at ASC LIMIT 1",
        [opp.program_id]
      );
      if (actRes.rows[0]?.id) {
        activityId = actRes.rows[0].id;
      } else {
        const createdAct = await query<{ id: string }>(
          `
            INSERT INTO program_activities (program_id, name, type, description, status)
            VALUES ($1, $2, 'course', $3, 'active')
            RETURNING id
          `,
          [opp.program_id, opp.title, `Self-paced course activity for ${opp.title}`]
        );
        activityId = createdAct.rows[0]!.id;
      }
    }

    const createdCohort = await query<{ id: string; name: string }>(
      `
        INSERT INTO cohorts (activity_id, name, start_date, end_date, location, capacity, status, opportunity_id)
        VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + INTERVAL '180 days', $3, 500, 'in_progress', $4)
        RETURNING id, name
      `,
      [activityId, opp.title, opp.location || "Online / Kigali", opp.id]
    );
    cohortId = createdCohort.rows[0]!.id;
    cohortName = createdCohort.rows[0]!.name;
  }

  await query(
    `
      INSERT INTO enrollments (cohort_id, participant_id, status, progress_percent)
      VALUES ($1, $2, 'active', 0)
      ON CONFLICT (cohort_id, participant_id) DO NOTHING
    `,
    [cohortId, user.id]
  );

  realtimeService.broadcastInvalidation({
    rooms: [
      `user:${user.id}`,
      `cohort:${cohortId}`,
      "role:coordinator",
      "role:manager",
    ],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return {
    enrolled: true,
    cohortId,
    cohortName,
    programName: opp.program_name,
  };
}
