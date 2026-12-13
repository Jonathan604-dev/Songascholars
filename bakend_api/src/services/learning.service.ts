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

  if (user.role === "participant") {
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

export async function deleteSession(
  user: AuthenticatedRequestUser,
  sessionId: string
) {
  const { query } = getDeps();
  const existingRes = await query<{
    id: string;
    cohort_id: string;
    title: string;
  }>("SELECT id, cohort_id, title FROM training_sessions WHERE id = $1", [
    sessionId,
  ]);
  const session = existingRes.rows[0];
  if (!session) throw new NotFoundError("Training session not found");

  await assertCohortAccess(user, session.cohort_id);
  await query("DELETE FROM training_sessions WHERE id = $1", [session.id]);

  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'session_deleted', 'learning', $2, $3, 'success')
    `,
    [user.id, session.id, `Deleted training session: ${session.title}`]
  );

  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${session.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    ids: [session.id],
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  return { deleted: true, id: session.id };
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
  }
) {
  await assertCohortAccess(user, input.cohortId);
  const { query } = getDeps();

  const res = await query<{ id: string }>(
    `
      INSERT INTO learning_materials (cohort_id, title, type, category, url, media_id, added_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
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
