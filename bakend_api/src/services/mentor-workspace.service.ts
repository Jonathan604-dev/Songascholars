// Mentor portal workspace: everything a mentor's dashboard needs, scoped to the
// cohorts they are assigned to in `cohort_mentors` (admins/super admins see all),
// returned in the frontend's camelCase domain shape.
import { getPool, type QueryExecutor } from "../config/database.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ForbiddenError } from "../utils/errors.js";
import { cacheService } from "./cache.service.js";

type Query = QueryExecutor["query"];
type Row = Record<string, unknown>;

let customQuery: Query | null = null;

export function setMentorWorkspaceQuery(query: Query | null): void {
  customQuery = query;
}

function getQuery(): Query {
  return (
    customQuery ?? ((text, params) => getPool().query(text, params ? [...params] : undefined))
  );
}

const s = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v ?? ""));
const opt = (v: unknown): string | undefined =>
  v === null || v === undefined || v === "" ? undefined : s(v);
const dateOnly = (v: unknown): string => {
  if (v instanceof Date) {
    // DATE columns arrive as local-midnight Date objects: format without a UTC shift
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return s(v).slice(0, 10);
};

function mapUser(u: Row) {
  // Mentors never receive a minor's phone number, or a date of birth for anyone
  const isMinor = typeof u.is_minor === "boolean" ? u.is_minor : undefined;
  return {
    id: s(u.id),
    firstName: s(u.first_name),
    lastName: s(u.last_name),
    email: s(u.email),
    phone: isMinor ? undefined : opt(u.phone),
    isMinor,
    guardian: isMinor ? { consentGiven: u.guardian_consent === true } : undefined,
    country: s(u.country),
    role: s(u.role),
    status: s(u.status),
    avatarUrl: opt(u.avatar_url),
    createdAt: s(u.created_at),
    lastLoginAt: opt(u.last_login_at),
  };
}

export async function getMentorWorkspace(user: AuthenticatedRequestUser) {
  if (!["mentor", "admin", "super_admin"].includes(user.role)) {
    throw new ForbiddenError("The mentor workspace is only available to mentors");
  }
  const cacheKey = `learning:mentor:${user.id}:${user.role}`;
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const query = getQuery();
  const seesAll = user.role === "admin" || user.role === "super_admin";

  const cohortsRes = await query<Row>(
    `
      SELECT c.id, c.activity_id, c.name, c.start_date, c.end_date, c.location,
             c.capacity, c.status::text AS status,
             COALESCE(ARRAY(SELECT cm.mentor_id::text FROM cohort_mentors cm WHERE cm.cohort_id = c.id), '{}') AS mentor_ids,
             COALESCE(ARRAY(SELECT e.participant_id::text FROM enrollments e
                            WHERE e.cohort_id = c.id AND e.status <> 'withdrawn'), '{}') AS participant_ids
      FROM cohorts c
      ${seesAll ? "" : "WHERE EXISTS (SELECT 1 FROM cohort_mentors cm WHERE cm.cohort_id = c.id AND cm.mentor_id = $1)"}
      ORDER BY c.start_date DESC
    `,
    seesAll ? [] : [user.id]
  );
  const cohortIds = cohortsRes.rows.map((c) => s(c.id));
  const activityIds = [...new Set(cohortsRes.rows.map((c) => s(c.activity_id)))];

  const empty = cohortIds.length === 0;
  const none = { rows: [] as Row[] };

  const [
    activitiesRes,
    enrollmentsRes,
    sessionsRes,
    materialsRes,
    assignmentsRes,
    assessmentsRes,
    messagesRes,
    meRes,
  ] = await Promise.all([
    activityIds.length
      ? query<Row>(
          `SELECT id, program_id, name, description, status::text AS status, planned_year, type::text AS type
           FROM program_activities WHERE id = ANY($1::uuid[])`,
          [activityIds]
        )
      : none,
    empty
      ? none
      : query<Row>(
          `SELECT id, participant_id, cohort_id, status::text AS status, progress_percent
           FROM enrollments WHERE cohort_id = ANY($1::uuid[])`,
          [cohortIds]
        ),
    query<Row>(
      `SELECT id, cohort_id, title, date, start_time, end_time, location, meeting_link,
              trainer_id, status::text AS status, reschedule_reason
       FROM training_sessions
       WHERE cohort_id = ANY($1::uuid[]) OR trainer_id = $2
       ORDER BY date ASC`,
      [cohortIds, user.id]
    ),
    empty
      ? none
      : query<Row>(
          `SELECT lm.id, lm.cohort_id, lm.title, lm.type, lm.category,
                  COALESCE(lm.url, mi.url) AS url, lm.content_markdown, lm.added_by, lm.added_at,
                  COALESCE(ARRAY(SELECT mc.participant_id::text FROM material_completions mc
                                 WHERE mc.material_id = lm.id), '{}') AS completed_by
           FROM learning_materials lm
           LEFT JOIN media_items mi ON mi.id = lm.media_id
           WHERE lm.cohort_id = ANY($1::uuid[])
           ORDER BY lm.added_at DESC`,
          [cohortIds]
        ),
    empty
      ? none
      : query<Row>(
          `SELECT id, cohort_id, title, description, due_date, max_score, created_by
           FROM assignments WHERE cohort_id = ANY($1::uuid[]) ORDER BY due_date ASC`,
          [cohortIds]
        ),
    empty
      ? none
      : query<Row>(
          `SELECT id, participant_id, cohort_id, evaluator_id, date, scores, notes
           FROM assessments WHERE cohort_id = ANY($1::uuid[]) ORDER BY date DESC`,
          [cohortIds]
        ),
    query<Row>(
      `SELECT id, sender_id, recipient_id, subject, body, read_at, created_at
       FROM direct_messages
       WHERE sender_id = $1 OR recipient_id = $1
       ORDER BY created_at DESC LIMIT 200`,
      [user.id]
    ),
    query<Row>(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.country, u.role::text AS role,
              u.status::text AS status, m.url AS avatar_url, u.created_at, u.last_login_at
       FROM users u LEFT JOIN media_items m ON m.id = u.avatar_media_id
       WHERE u.id = $1`,
      [user.id]
    ),
  ]);

  const assignmentIds = assignmentsRes.rows.map((a) => s(a.id));
  const sessionIds = sessionsRes.rows.map((r) => s(r.id));

  const [submissionsRes, attendanceRes] = await Promise.all([
    assignmentIds.length
      ? query<Row>(
          `SELECT id, assignment_id, participant_id, status::text AS status, submitted_at,
                  text_response, score, feedback,
                  COALESCE((SELECT json_agg(json_build_object('id', d.id, 'name', d.file_name)
                                            ORDER BY d.created_at)
                            FROM uploaded_documents d
                            WHERE d.submission_id = submissions.id AND d.upload_status = 'uploaded'), '[]'::json) AS files
           FROM submissions WHERE assignment_id = ANY($1::uuid[])`,
          [assignmentIds]
        )
      : none,
    sessionIds.length
      ? query<Row>(
          `SELECT id, session_id, participant_id, status::text AS status, note
           FROM attendance_records WHERE session_id = ANY($1::uuid[])`,
          [sessionIds]
        )
      : none,
  ]);

  // People the mentor works with: enrolled participants + message counterparts
  const peopleIds = new Set<string>();
  enrollmentsRes.rows.forEach((e) => peopleIds.add(s(e.participant_id)));
  messagesRes.rows.forEach((m) => {
    peopleIds.add(s(m.sender_id));
    peopleIds.add(s(m.recipient_id));
  });
  peopleIds.delete(user.id);
  const peopleRes = peopleIds.size
    ? await query<Row>(
        `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.country, u.role::text AS role,
                u.status::text AS status, m.url AS avatar_url, u.created_at, u.last_login_at,
                (u.date_of_birth > CURRENT_DATE - INTERVAL '18 years') AS is_minor,
                EXISTS (SELECT 1 FROM guardian_consents g
                        WHERE g.user_id = u.id AND g.consent_given) AS guardian_consent
         FROM users u LEFT JOIN media_items m ON m.id = u.avatar_media_id
         WHERE u.id = ANY($1::uuid[])`,
        [[...peopleIds]]
      )
    : none;

  const programIds = [...new Set(activitiesRes.rows.map((a) => s(a.program_id)))];
  const programsRes = programIds.length
    ? await query<Row>(
        `SELECT id, slug, name, short_name, audience, description, mission, status::text AS status, manager_id
         FROM programs WHERE id = ANY($1::uuid[])`,
        [programIds]
      )
    : none;

  const result = {
    users: [...meRes.rows, ...peopleRes.rows].map(mapUser),
    programs: programsRes.rows.map((p) => ({
      id: s(p.id),
      slug: s(p.slug),
      name: s(p.name),
      shortName: s(p.short_name),
      audience: s(p.audience),
      description: s(p.description),
      mission: s(p.mission),
      status: s(p.status),
      managerId: opt(p.manager_id),
      coordinatorIds: [] as string[],
      activityIds: activitiesRes.rows
        .filter((a) => s(a.program_id) === s(p.id))
        .map((a) => s(a.id)),
    })),
    activities: activitiesRes.rows.map((a) => ({
      id: s(a.id),
      programId: s(a.program_id),
      name: s(a.name),
      description: s(a.description),
      status: s(a.status),
      plannedYear: a.planned_year === null || a.planned_year === undefined ? undefined : Number(a.planned_year),
      type: s(a.type),
    })),
    cohorts: cohortsRes.rows.map((c) => ({
      id: s(c.id),
      activityId: s(c.activity_id),
      name: s(c.name),
      startDate: s(c.start_date),
      endDate: s(c.end_date),
      location: s(c.location),
      capacity: Number(c.capacity ?? 0),
      mentorIds: (c.mentor_ids as string[]) ?? [],
      participantIds: (c.participant_ids as string[]) ?? [],
      status: s(c.status),
    })),
    enrollments: enrollmentsRes.rows.map((e) => ({
      id: s(e.id),
      participantId: s(e.participant_id),
      cohortId: s(e.cohort_id),
      status: s(e.status),
      progressPercent: Number(e.progress_percent ?? 0),
    })),
    trainingSessions: sessionsRes.rows.map((r) => ({
      id: s(r.id),
      cohortId: s(r.cohort_id),
      title: s(r.title),
      date: dateOnly(r.date),
      startTime: s(r.start_time),
      endTime: s(r.end_time),
      location: opt(r.location),
      meetingLink: opt(r.meeting_link),
      trainerId: s(r.trainer_id),
      status: s(r.status),
      rescheduleReason: opt(r.reschedule_reason),
    })),
    attendanceRecords: attendanceRes.rows.map((a) => ({
      id: s(a.id),
      sessionId: s(a.session_id),
      participantId: s(a.participant_id),
      status: s(a.status),
      note: opt(a.note),
    })),
    learningMaterials: materialsRes.rows.map((m) => ({
      id: s(m.id),
      cohortId: s(m.cohort_id),
      title: s(m.title),
      type: s(m.type),
      category: s(m.category),
      url: opt(m.url),
      contentMarkdown: opt(m.content_markdown),
      addedBy: s(m.added_by),
      addedAt: s(m.added_at),
      completedByParticipantIds: (m.completed_by as string[]) ?? [],
    })),
    assignments: assignmentsRes.rows.map((a) => ({
      id: s(a.id),
      cohortId: s(a.cohort_id),
      title: s(a.title),
      description: s(a.description),
      dueDate: s(a.due_date),
      maxScore: a.max_score === null || a.max_score === undefined ? undefined : Number(a.max_score),
      createdBy: s(a.created_by),
    })),
    submissions: submissionsRes.rows.map((x) => ({
      id: s(x.id),
      assignmentId: s(x.assignment_id),
      participantId: s(x.participant_id),
      // Work sent back stays "returned", so it does not look like it still needs marking
      status: ["graded", "late", "not_started", "returned_for_revision"].includes(s(x.status))
        ? s(x.status)
        : "submitted",
      submittedAt: opt(x.submitted_at),
      textResponse: opt(x.text_response),
      score: x.score === null || x.score === undefined ? undefined : Number(x.score),
      feedback: opt(x.feedback),
      files: (x.files as Array<{ id: string; name: string }>) ?? [],
    })),
    assessments: assessmentsRes.rows.map((a) => ({
      id: s(a.id),
      participantId: s(a.participant_id),
      cohortId: s(a.cohort_id),
      evaluatorId: s(a.evaluator_id),
      date: dateOnly(a.date),
      scores: a.scores as Record<string, number>,
      notes: opt(a.notes),
    })),
    directMessages: messagesRes.rows.map((m) => ({
      id: s(m.id),
      senderId: s(m.sender_id),
      recipientId: s(m.recipient_id),
      subject: s(m.subject),
      body: s(m.body),
      createdAt: s(m.created_at),
      read: m.read_at !== null && m.read_at !== undefined,
    })),
  };
  cacheService.set(cacheKey, result);
  return result;
}
