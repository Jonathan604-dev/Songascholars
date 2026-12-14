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
  const [attRes, matTotalRes, matDoneRes] = await Promise.all([
    tx.query<{ present_count: number; total_count: number }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'excused'))::int AS present_count,
          COUNT(*)::int AS total_count
        FROM attendance_records ar
        INNER JOIN training_sessions ts ON ts.id = ar.session_id
        WHERE ar.participant_id = $1 AND ts.cohort_id = $2
      `,
      [participantId, cohortId]
    ),
    tx.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM learning_materials WHERE cohort_id = $1",
      [cohortId]
    ),
    tx.query<{ count: number }>(
      `
        SELECT COUNT(*)::int AS count
        FROM material_completions mc
        INNER JOIN learning_materials lm ON lm.id = mc.material_id
        WHERE mc.participant_id = $1 AND lm.cohort_id = $2
      `,
      [participantId, cohortId]
    ),
  ]);

  const attTotal = Number(attRes.rows[0]?.total_count ?? 0);
  const attPresent = Number(attRes.rows[0]?.present_count ?? 0);
  const matTotal = Number(matTotalRes.rows[0]?.count ?? 0);
  const matDone = Number(matDoneRes.rows[0]?.count ?? 0);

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
  const { query } = getDeps();

  const res = await query<{ id: string }>(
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
  const { query } = getDeps();
  const existingRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM training_sessions WHERE id = $1",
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

  const updated = await query(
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
      RETURNING *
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
      SELECT id, cohort_id, title, type, category, url, media_id, added_by, added_at
      FROM learning_materials
      WHERE cohort_id = $1
      ORDER BY added_at DESC
    `,
    [cohortId]
  );
  return res.rows;
}

export async function createMaterial(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    title: string;
    type: string;
    category: string;
    url?: string;
    mediaId?: string;
    moduleName?: string;
    lessonOrder?: number;
    description?: string;
    durationMinutes?: number;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  await ensureELearningSchema(query);

  const res = await query<{ id: string }>(
    `
      INSERT INTO learning_materials (
        cohort_id, title, type, category, url, media_id, added_by,
        module_name, lesson_order, description, duration_minutes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `,
    [
      input.cohortId,
      input.title,
      input.type,
      input.category,
      input.url ?? null,
      input.mediaId ?? null,
      user.id,
      input.moduleName?.trim() || "Module 1",
      input.lessonOrder ?? 1,
      input.description?.trim() || null,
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

export async function completeMaterial(
  user: AuthenticatedRequestUser,
  materialId: string
) {
  const { query, transaction } = getDeps();
  const res = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM learning_materials WHERE id = $1",
    [materialId]
  );
  const mat = res.rows[0];
  if (!mat) throw new NotFoundError("Learning material not found");
  await assertCohortAccess(user, mat.cohort_id);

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

  return { materialId: mat.id, completed: true, progressPercent };
}

// ============================================================================
// ASSIGNMENTS & SUBMISSIONS
// ============================================================================

export async function listAssignments(
  user: AuthenticatedRequestUser,
  cohortId: string
) {
  await assertCohortAccess(user, cohortId);
  const { query } = getDeps();
  const res = await query(
    `
      SELECT id, cohort_id, title, description, due_date, max_score, created_by, created_at
      FROM assignments
      WHERE cohort_id = $1
      ORDER BY due_date ASC
    `,
    [cohortId]
  );
  return res.rows;
}

export async function createAssignment(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    title: string;
    description: string;
    dueDate: string;
    maxScore: number;
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  const res = await query<{ id: string }>(
    `
      INSERT INTO assignments (cohort_id, title, description, due_date, max_score, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `,
    [
      input.cohortId,
      input.title,
      input.description,
      input.dueDate,
      input.maxScore,
      user.id,
    ]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${input.cohortId}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return res.rows[0];
}

export async function listAssignmentSubmissions(
  user: AuthenticatedRequestUser,
  assignmentId: string
) {
  const { query } = getDeps();
  const assignRes = await query<{ id: string; cohort_id: string }>(
    "SELECT id, cohort_id FROM assignments WHERE id = $1",
    [assignmentId]
  );
  const assign = assignRes.rows[0];
  if (!assign) throw new NotFoundError("Assignment not found");
  await assertCohortAccess(user, assign.cohort_id);

  if (user.role === "participant") {
    const res = await query(
      `
        SELECT id, assignment_id, participant_id, status, submitted_at, text_response, score, feedback, graded_at
        FROM submissions
        WHERE assignment_id = $1 AND participant_id = $2
      `,
      [assign.id, user.id]
    );
    return res.rows;
  }

  const res = await query(
    `
      SELECT id, assignment_id, participant_id, status, submitted_at, text_response, score, feedback, graded_by, graded_at
      FROM submissions
      WHERE assignment_id = $1
      ORDER BY submitted_at DESC NULLS LAST
    `,
    [assign.id]
  );
  return res.rows;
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
  }>("SELECT id, cohort_id, due_date FROM assignments WHERE id = $1", [
    assignmentId,
  ]);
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
  const status = isLate ? "late" : "submitted";

  const submission = await transaction(async (tx) => {
    const res = await tx.query<{ id: string; status: string }>(
      `
        INSERT INTO submissions (assignment_id, participant_id, status, submitted_at, text_response)
        VALUES ($1, $2, $3, NOW(), $4)
        ON CONFLICT (assignment_id, participant_id) DO UPDATE
        SET status = EXCLUDED.status,
            submitted_at = NOW(),
            text_response = COALESCE(EXCLUDED.text_response, submissions.text_response)
        RETURNING *
      `,
      [assign.id, user.id, status, input.textResponse ?? null]
    );

    const sub = res.rows[0];
    if (sub && input.documentId) {
      await tx.query(
        "UPDATE uploaded_documents SET submission_id = $1 WHERE id = $2 AND owner_id = $3",
        [sub.id, input.documentId, user.id]
      );
    }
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

export async function gradeSubmission(
  user: AuthenticatedRequestUser,
  submissionId: string,
  input: { score: number; feedback?: string }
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

  const updated = await query(
    `
      UPDATE submissions
      SET score = $1,
          feedback = $2,
          status = 'graded',
          graded_by = $3,
          graded_at = NOW()
      WHERE id = $4
      RETURNING *
    `,
    [input.score, input.feedback ?? null, user.id, sub.id]
  );

  realtimeService.emitToRooms(
    [`user:${sub.participant_id}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    { category: "Training", submissionId: sub.id, score: input.score }
  );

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
  const res = cohortId
    ? await query(
        "SELECT * FROM announcements WHERE cohort_id = $1 OR audience = 'all_participants' ORDER BY published_at DESC",
        [cohortId]
      )
    : await query(
        "SELECT * FROM announcements ORDER BY published_at DESC LIMIT 100"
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
  if (input.cohortId) {
    await assertCohortAccess(user, input.cohortId);
  }
  const { query } = getDeps();
  const res = await query<{ id: string }>(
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
  const res = await query(
    `
      SELECT id, sender_id, recipient_id, subject, body, read_at, created_at
      FROM direct_messages
      WHERE sender_id = $1 OR recipient_id = $1
      ORDER BY created_at DESC
      LIMIT 100
    `,
    [user.id]
  );
  return res.rows;
}

export async function sendDirectMessage(
  user: AuthenticatedRequestUser,
  input: { recipientId: string; subject: string; body: string }
) {
  const { query } = getDeps();
  const res = await query<{ id: string }>(
    `
      INSERT INTO direct_messages (sender_id, recipient_id, subject, body)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `,
    [user.id, input.recipientId, input.subject, input.body]
  );

  realtimeService.emitToRooms(
    [`user:${input.recipientId}`],
    SOCKET_EVENTS.NOTIFICATION_NEW,
    { category: "Message", messageId: res.rows[0]?.id }
  );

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

let eLearningSchemaReady = false;

async function ensureELearningSchema(query: QueryExecutor["query"]): Promise<void> {
  if (eLearningSchemaReady) return;
  await query(`
    ALTER TABLE learning_materials
    ADD COLUMN IF NOT EXISTS module_name TEXT NOT NULL DEFAULT 'Module 1',
    ADD COLUMN IF NOT EXISTS lesson_order INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS duration_minutes INT
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS course_quizzes (
      id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      cohort_id      UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      title          TEXT NOT NULL,
      description    TEXT,
      questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      passing_score  INT NOT NULL DEFAULT 70,
      created_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id        UUID NOT NULL REFERENCES course_quizzes(id) ON DELETE CASCADE,
      participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
      score          INT NOT NULL DEFAULT 0,
      max_score      INT NOT NULL DEFAULT 0,
      passed         BOOLEAN NOT NULL DEFAULT FALSE,
      submitted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  eLearningSchemaReady = true;
}

interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export async function getStudentWorkspace(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  await ensureELearningSchema(query);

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
              p.name AS program_name, p.short_name AS program_short_name, p.slug AS program_slug,
              m.url AS cover_image_url
       FROM opportunities o
       INNER JOIN programs p ON p.id = o.program_id
       LEFT JOIN media_items m ON m.id = o.cover_media_id
       WHERE o.status != 'draft'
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
          `SELECT lm.id, lm.cohort_id, lm.title, lm.type::text AS type, lm.category,
                  lm.url, lm.module_name, lm.lesson_order, lm.description,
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
          `SELECT a.id, a.cohort_id, a.title, a.description, a.due_date, a.max_score,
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
          `SELECT q.id, q.cohort_id, q.title, q.description, q.questions_json,
                  q.passing_score, q.created_at, c.name AS cohort_name
           FROM course_quizzes q
           INNER JOIN cohorts c ON c.id = q.cohort_id
           WHERE q.cohort_id = ANY($1::uuid[])
           ORDER BY q.created_at ASC`,
          [cohortIds]
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    query<Record<string, unknown>>(
      `SELECT id, quiz_id, answers_json, score, max_score, passed, submitted_at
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

  const materials = materialsRes.rows.map((m) => ({
    id: String(m.id),
    cohortId: String(m.cohort_id),
    title: String(m.title),
    type: String(m.type),
    category: String(m.category),
    url: m.url ? String(m.url) : m.media_url ? String(m.media_url) : null,
    moduleName: String(m.module_name ?? "Module 1"),
    lessonOrder: Number(m.lesson_order ?? 1),
    description: m.description ? String(m.description) : "",
    durationMinutes: m.duration_minutes ? Number(m.duration_minutes) : null,
    completed: completedMaterialIds.has(String(m.id)),
    addedAt: String(m.added_at),
  }));

  const assignments = assignmentsRes.rows.map((a) => {
    const sub = submissionByAssignment.get(String(a.id));
    return {
      id: String(a.id),
      cohortId: String(a.cohort_id),
      cohortName: String(a.cohort_name ?? ""),
      title: String(a.title),
      description: String(a.description),
      dueDate: String(a.due_date),
      maxScore: Number(a.max_score ?? 100),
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
    return {
      id: String(q.id),
      cohortId: String(q.cohort_id),
      cohortName: String(q.cohort_name ?? ""),
      title: String(q.title),
      description: q.description ? String(q.description) : "",
      passingScore: Number(q.passing_score ?? 70),
      questionCount: rawQs.length,
      questions: rawQs.map((item) => ({
        id: item.id,
        prompt: item.prompt,
        options: item.options,
        ...(latest ? { correctIndex: item.correctIndex } : {}),
      })),
      latestAttempt: latest
        ? {
            id: String(latest.id),
            score: Number(latest.score ?? 0),
            maxScore: Number(latest.max_score ?? rawQs.length),
            passed: Boolean(latest.passed),
            answers: (latest.answers_json as Record<string, number>) ?? {},
            submittedAt: String(latest.submitted_at),
          }
        : null,
      attemptsCount: attempts.length,
    };
  });

  const enrolledCourses = enrollsRes.rows.map((e) => {
    const cid = String(e.cohort_id);
    const cohortMats = materials.filter((m) => m.cohortId === cid);
    const completedCount = cohortMats.filter((m) => m.completed).length;
    return {
      enrollmentId: String(e.enrollment_id),
      cohortId: cid,
      cohortName: String(e.cohort_name),
      cohortStatus: String(e.cohort_status),
      enrollmentStatus: String(e.enrollment_status),
      progressPercent: Number(e.progress_percent ?? 0),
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
      mentors: mentorsByCohort.get(cid) ?? [],
      totalLessons: cohortMats.length,
      completedLessons: completedCount,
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

  return {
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
    catalogCourses: oppsRes.rows.map((o) => ({
      id: String(o.id),
      slug: String(o.slug),
      title: String(o.title),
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
    })),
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
}

export async function listQuizzes(
  user: AuthenticatedRequestUser,
  cohortId?: string
) {
  const { query } = getDeps();
  await ensureELearningSchema(query);
  if (cohortId) {
    await assertCohortAccess(user, cohortId);
  }
  const res = cohortId
    ? await query(
        "SELECT * FROM course_quizzes WHERE cohort_id = $1 ORDER BY created_at ASC",
        [cohortId]
      )
    : await query("SELECT * FROM course_quizzes ORDER BY created_at DESC LIMIT 100");
  return res.rows;
}

export async function createQuiz(
  user: AuthenticatedRequestUser,
  input: {
    cohortId: string;
    title: string;
    description?: string;
    passingScore: number;
    questions: QuizQuestion[];
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();
  await ensureELearningSchema(query);

  const res = await query<{ id: string }>(
    `INSERT INTO course_quizzes (cohort_id, title, description, questions_json, passing_score, created_by)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING *`,
    [
      input.cohortId,
      input.title.trim(),
      input.description?.trim() || null,
      JSON.stringify(input.questions),
      input.passingScore,
      user.id,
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

export async function attemptQuiz(
  user: AuthenticatedRequestUser,
  quizId: string,
  answers: Record<string, number>
) {
  const { query } = getDeps();
  await ensureELearningSchema(query);

  const qRes = await query<{
    id: string;
    cohort_id: string;
    questions_json: QuizQuestion[];
    passing_score: number;
  }>(
    "SELECT id, cohort_id, questions_json, passing_score FROM course_quizzes WHERE id = $1",
    [quizId]
  );
  const quiz = qRes.rows[0];
  if (!quiz) throw new NotFoundError("Quiz not found");
  await assertCohortAccess(user, quiz.cohort_id);

  const questions = Array.isArray(quiz.questions_json) ? quiz.questions_json : [];
  const maxScore = questions.length;
  let score = 0;
  const review = questions.map((q) => {
    const selected = answers[q.id];
    const correct = selected === q.correctIndex;
    if (correct) score += 1;
    return {
      questionId: q.id,
      selectedIndex: selected ?? null,
      correctIndex: q.correctIndex,
      correct,
    };
  });

  const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const passed = pct >= Number(quiz.passing_score ?? 70);

  const saved = await query(
    `INSERT INTO quiz_attempts (quiz_id, participant_id, answers_json, score, max_score, passed)
     VALUES ($1, $2, $3::jsonb, $4, $5, $6)
     RETURNING *`,
    [quiz.id, user.id, JSON.stringify(answers), score, maxScore, passed]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`user:${user.id}`, `cohort:${quiz.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return {
    attempt: saved.rows[0],
    score,
    maxScore,
    percent: pct,
    passed,
    review,
  };
}
