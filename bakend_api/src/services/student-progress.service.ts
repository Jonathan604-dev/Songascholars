// Weekly goals for students; falling-behind list, student profile and follow-up notes for staff.
import type { QueryExecutor } from "../config/database.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { orIfNotInstalled } from "../utils/missing-table.js";
import { cohortCourseIdSql, cohortCourseMetaSql, isAccessExpired } from "./course-rules.js";
import { notifyUsers } from "./notifications.service.js";
import { getDeps } from "./programs.service.js";
import { assessStudentRisk } from "./student-risk.js";

type Query = QueryExecutor["query"];

const WEEK_START_SQL =
  "(date_trunc('week', NOW() AT TIME ZONE 'Africa/Kigali') AT TIME ZONE 'Africa/Kigali')";
const REMINDER_CATEGORY = "progress_reminder";

// From sql/006_student_follow_up.sql, which may not be applied yet.
const NOT_INSTALLED: unique symbol = Symbol("not installed");

// ---------------------------------------------------------------------------
// Weekly goal
// ---------------------------------------------------------------------------
async function readWeeklyGoal(query: Query, userId: string) {
  const [goal, weeks] = await Promise.all([
    orIfNotInstalled(
      query<{ lessons_per_week: number }>(
        "SELECT lessons_per_week FROM student_weekly_goals WHERE user_id = $1",
        [userId]
      ).then((r) => r.rows),
      NOT_INSTALLED as typeof NOT_INSTALLED
    ),
    query<{ this_week: number; last_week: number }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE completed_at >= ${WEEK_START_SQL})::int AS this_week,
          COUNT(*) FILTER (WHERE completed_at < ${WEEK_START_SQL})::int AS last_week
        FROM material_completions
        WHERE participant_id = $1 AND completed_at >= ${WEEK_START_SQL} - INTERVAL '7 days'
      `,
      [userId]
    ),
  ]);
  return {
    available: goal !== NOT_INSTALLED,
    lessonsPerWeek:
      goal === NOT_INSTALLED || !goal[0] ? null : Number(goal[0].lessons_per_week),
    completedThisWeek: Number(weeks.rows[0]?.this_week ?? 0),
    completedLastWeek: Number(weeks.rows[0]?.last_week ?? 0),
  };
}

function assertStudent(user: AuthenticatedRequestUser): void {
  if (user.role !== "applicant" && user.role !== "participant") {
    throw new ForbiddenError("Weekly goals are for students");
  }
}

export async function getMyWeeklyGoal(user: AuthenticatedRequestUser) {
  assertStudent(user);
  return readWeeklyGoal(getDeps().query, user.id);
}

export async function setMyWeeklyGoal(user: AuthenticatedRequestUser, lessonsPerWeek: number) {
  assertStudent(user);
  const { query } = getDeps();
  const saved = await orIfNotInstalled(
    query(
      `
        INSERT INTO student_weekly_goals (user_id, lessons_per_week)
        VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE
        SET lessons_per_week = EXCLUDED.lessons_per_week, updated_at = NOW()
      `,
      [user.id, lessonsPerWeek]
    ).then(() => true),
    false
  );
  if (!saved) throw new ConflictError("Weekly goals are not switched on yet.");
  return readWeeklyGoal(query, user.id);
}

// ---------------------------------------------------------------------------
// Staff view of students
// ---------------------------------------------------------------------------
/** Program ids and mentor id that limit what this person sees; null means no limit. */
function staffScope(user: AuthenticatedRequestUser): [string[] | null, string | null] {
  switch (user.role) {
    case "admin":
    case "super_admin":
      return [null, null];
    case "coordinator":
    case "manager":
      return [user.assignedProgramIds, null];
    case "mentor":
      return [null, user.id];
    default:
      throw new ForbiddenError("You do not have access to student records");
  }
}

interface EnrollmentRow {
  enrollment_id: string;
  participant_id: string;
  first_name: string;
  last_name: string;
  status: string;
  progress_percent: number;
  enrolled_at: string | Date;
  cohort_id: string;
  cohort_name: string;
  start_date: string | Date;
  end_date: string | Date;
  program_id: string;
  program_name: string;
  course_title: string | null;
  course_meta_json: Record<string, unknown> | null;
  lessons: number;
  lessons_done: number;
  quizzes: number;
  assignments: number;
  overdue_assignments: number;
  missed_sessions: number;
  last_activity_at: string | Date | null;
}

async function loadEnrollments(
  query: Query,
  user: AuthenticatedRequestUser,
  filter: { participantId?: string; activeOnly?: boolean }
) {
  const [programIds, mentorId] = staffScope(user);
  const res = await query<EnrollmentRow>(
    `
      SELECT
        e.id AS enrollment_id, e.participant_id, u.first_name, u.last_name,
        e.status::text AS status, e.progress_percent, e.created_at AS enrolled_at,
        c.id AS cohort_id, c.name AS cohort_name, c.start_date, c.end_date,
        p.id AS program_id, p.name AS program_name,
        (SELECT o.title FROM opportunities o WHERE o.id = ${cohortCourseIdSql("c")}) AS course_title,
        ${cohortCourseMetaSql("c")} AS course_meta_json,
        (SELECT COUNT(*)::int FROM learning_materials m WHERE m.cohort_id = c.id) AS lessons,
        (SELECT COUNT(*)::int FROM material_completions mc
         INNER JOIN learning_materials m ON m.id = mc.material_id
         WHERE m.cohort_id = c.id AND mc.participant_id = e.participant_id) AS lessons_done,
        (SELECT COUNT(*)::int FROM course_quizzes q WHERE q.cohort_id = c.id) AS quizzes,
        (SELECT COUNT(*)::int FROM assignments a WHERE a.cohort_id = c.id) AS assignments,
        (SELECT COUNT(*)::int FROM assignments a
         WHERE a.cohort_id = c.id AND a.due_date < NOW() AND a.due_date > e.created_at
           AND NOT EXISTS (
             SELECT 1 FROM submissions s
             WHERE s.assignment_id = a.id AND s.participant_id = e.participant_id
               AND s.submitted_at IS NOT NULL
           )) AS overdue_assignments,
        (SELECT COUNT(*)::int FROM attendance_records ar
         INNER JOIN training_sessions ts ON ts.id = ar.session_id
         WHERE ts.cohort_id = c.id AND ar.participant_id = e.participant_id
           AND ar.status = 'absent' AND ts.date >= CURRENT_DATE - 30) AS missed_sessions,
        (SELECT MAX(happened) FROM (
           SELECT MAX(mc.completed_at) AS happened FROM material_completions mc
           INNER JOIN learning_materials m ON m.id = mc.material_id
           WHERE m.cohort_id = c.id AND mc.participant_id = e.participant_id
           UNION ALL
           SELECT MAX(qa.submitted_at) FROM quiz_attempts qa
           INNER JOIN course_quizzes q ON q.id = qa.quiz_id
           WHERE q.cohort_id = c.id AND qa.participant_id = e.participant_id
           UNION ALL
           SELECT MAX(s.submitted_at) FROM submissions s
           INNER JOIN assignments a ON a.id = s.assignment_id
           WHERE a.cohort_id = c.id AND s.participant_id = e.participant_id
           UNION ALL
           SELECT MAX(n.updated_at) FROM lesson_notes n
           INNER JOIN learning_materials m ON m.id = n.material_id
           WHERE m.cohort_id = c.id AND n.participant_id = e.participant_id
         ) activity) AS last_activity_at
      FROM enrollments e
      INNER JOIN users u ON u.id = e.participant_id
      INNER JOIN cohorts c ON c.id = e.cohort_id
      INNER JOIN program_activities pa ON pa.id = c.activity_id
      INNER JOIN programs p ON p.id = pa.program_id
      WHERE ($1::uuid[] IS NULL OR p.id = ANY($1::uuid[]))
        AND ($2::uuid IS NULL OR EXISTS (
          SELECT 1 FROM cohort_mentors cm WHERE cm.cohort_id = c.id AND cm.mentor_id = $2::uuid
        ))
        AND ($3::uuid IS NULL OR e.participant_id = $3::uuid)
        AND (NOT $4::boolean OR (e.status = 'active' AND u.status = 'active'))
      ORDER BY e.created_at DESC
    `,
    [programIds, mentorId, filter.participantId ?? null, filter.activeOnly ?? false]
  );
  return res.rows.map((row) => {
    const risk = assessStudentRisk({
      enrolledAt: row.enrolled_at,
      courseStart: row.start_date,
      courseEnd: row.end_date,
      lastActivityAt: row.last_activity_at,
      progressPercent: Number(row.progress_percent),
      workItems: row.lessons + row.quizzes + row.assignments,
      overdueAssignments: row.overdue_assignments,
      missedSessions: row.missed_sessions,
    });
    const accessEnded = isAccessExpired(row.enrolled_at, row.course_meta_json);
    const followed = row.status === "active" && !accessEnded;
    return {
      enrollmentId: row.enrollment_id,
      participantId: row.participant_id,
      studentName: `${row.first_name} ${row.last_name}`.trim(),
      status: row.status,
      progressPercent: Number(row.progress_percent),
      enrolledAt: row.enrolled_at,
      cohortId: row.cohort_id,
      courseTitle: row.course_title ?? row.cohort_name,
      programId: row.program_id,
      programName: row.program_name,
      lessons: row.lessons,
      lessonsDone: row.lessons_done,
      overdueAssignments: row.overdue_assignments,
      missedSessions: row.missed_sessions,
      lastActivityAt: row.last_activity_at,
      accessEnded,
      riskLevel: followed ? risk.level : null,
      reasons: followed ? risk.reasons : [],
      daysInactive: risk.daysInactive,
    };
  });
}

export async function listStudentsFallingBehind(user: AuthenticatedRequestUser) {
  const { query } = getDeps();
  const enrollments = await loadEnrollments(query, user, { activeOnly: true });
  const behind = enrollments
    .filter((e) => e.riskLevel !== null)
    .sort(
      (a, b) =>
        Number(b.riskLevel === "high") - Number(a.riskLevel === "high") ||
        b.reasons.length - a.reasons.length ||
        b.daysInactive - a.daysInactive
    );
  const reminders = behind.length
    ? await query<{ user_id: string; sent_at: string }>(
        `
          SELECT user_id, MAX(created_at) AS sent_at FROM notifications
          WHERE category = $1 AND user_id = ANY($2::uuid[]) GROUP BY user_id
        `,
        [REMINDER_CATEGORY, Array.from(new Set(behind.map((b) => b.participantId)))]
      )
    : { rows: [] };
  const sentAt = new Map(reminders.rows.map((r) => [r.user_id, r.sent_at]));
  return {
    activeStudents: new Set(enrollments.map((e) => e.participantId)).size,
    items: behind.map((b) => ({ ...b, lastReminderAt: sentAt.get(b.participantId) ?? null })),
  };
}

async function loadVisibleStudent(
  query: Query,
  user: AuthenticatedRequestUser,
  participantId: string
) {
  const enrollments = await loadEnrollments(query, user, { participantId });
  // Same answer for "does not exist" and "not in your programs", so ids cannot be probed.
  if (enrollments.length === 0) throw new NotFoundError("Student not found");
  return enrollments;
}

export async function getStudentProfile(user: AuthenticatedRequestUser, participantId: string) {
  const { query } = getDeps();
  const enrollments = await loadVisibleStudent(query, user, participantId);
  const cohortIds = enrollments.map((e) => e.cohortId);
  const programIds = Array.from(new Set(enrollments.map((e) => e.programId)));

  const [personRes, quizRes, workRes, attendanceRes, certificateRes, activityRes, goal, notes] =
    await Promise.all([
      query<Record<string, unknown>>(
        `
          SELECT first_name, last_name, email, phone, country, school_or_institution,
                 education_level, status::text AS status, created_at,
                 (date_of_birth IS NOT NULL
                  AND date_of_birth > CURRENT_DATE - INTERVAL '18 years') AS is_minor
          FROM users WHERE id = $1
        `,
        [participantId]
      ),
      query<Record<string, unknown>>(
        `
          SELECT q.id, q.title, q.cohort_id, q.passing_score, COUNT(*)::int AS attempts,
                 MAX(qa.percentage)::int AS best_percent, BOOL_OR(qa.passed) AS passed,
                 MAX(qa.submitted_at) AS last_attempt_at
          FROM quiz_attempts qa
          INNER JOIN course_quizzes q ON q.id = qa.quiz_id
          WHERE qa.participant_id = $1 AND q.cohort_id = ANY($2::uuid[])
            AND COALESCE(qa.grading_status, '') <> 'in_progress'
          GROUP BY q.id ORDER BY MAX(qa.submitted_at) DESC
        `,
        [participantId, cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT a.id, a.title, a.cohort_id, a.due_date, a.max_score,
                 s.status::text AS status, s.submitted_at, s.score
          FROM assignments a
          LEFT JOIN submissions s ON s.assignment_id = a.id AND s.participant_id = $1
          WHERE a.cohort_id = ANY($2::uuid[])
          ORDER BY a.due_date DESC
        `,
        [participantId, cohortIds]
      ),
      query<{ status: string; count: number }>(
        `
          SELECT ar.status::text AS status, COUNT(*)::int AS count
          FROM attendance_records ar
          INNER JOIN training_sessions ts ON ts.id = ar.session_id
          WHERE ar.participant_id = $1 AND ts.cohort_id = ANY($2::uuid[])
          GROUP BY 1
        `,
        [participantId, cohortIds]
      ),
      query<Record<string, unknown>>(
        `
          SELECT id, title, status::text AS status, issued_at FROM certificates
          WHERE participant_id = $1 AND cohort_id = ANY($2::uuid[]) ORDER BY created_at DESC
        `,
        [participantId, cohortIds]
      ),
      query<{ kind: string; title: string; happened_at: string }>(
        `
          SELECT * FROM (
            SELECT 'lesson' AS kind, m.title::text AS title, mc.completed_at AS happened_at
            FROM material_completions mc INNER JOIN learning_materials m ON m.id = mc.material_id
            WHERE mc.participant_id = $1 AND m.cohort_id = ANY($2::uuid[])
            UNION ALL
            SELECT 'quiz', q.title::text, qa.submitted_at
            FROM quiz_attempts qa INNER JOIN course_quizzes q ON q.id = qa.quiz_id
            WHERE qa.participant_id = $1 AND q.cohort_id = ANY($2::uuid[])
              AND COALESCE(qa.grading_status, '') <> 'in_progress'
            UNION ALL
            SELECT 'assignment', a.title::text, s.submitted_at
            FROM submissions s INNER JOIN assignments a ON a.id = s.assignment_id
            WHERE s.participant_id = $1 AND a.cohort_id = ANY($2::uuid[])
          ) activity
          WHERE happened_at IS NOT NULL ORDER BY happened_at DESC LIMIT 15
        `,
        [participantId, cohortIds]
      ),
      readWeeklyGoal(query, participantId),
      orIfNotInstalled(
        query<Record<string, unknown>>(
          `
            SELECT f.id, f.note, f.created_at, f.program_id,
                   COALESCE(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS author_name
            FROM student_follow_ups f LEFT JOIN users u ON u.id = f.author_id
            WHERE f.participant_id = $1 AND f.program_id = ANY($2::uuid[])
            ORDER BY f.created_at DESC LIMIT 50
          `,
          [participantId, programIds]
        ).then((r) => r.rows),
        null
      ),
    ]);

  const person = personRes.rows[0];
  if (!person) throw new NotFoundError("Student not found");
  const isMinor = person.is_minor === true;
  const courseTitle = new Map(enrollments.map((e) => [e.cohortId, e.courseTitle]));
  const attendance = Object.fromEntries(attendanceRes.rows.map((r) => [r.status, r.count]));

  return {
    student: {
      id: participantId,
      name: `${person.first_name} ${person.last_name}`.trim(),
      email: String(person.email),
      // A minor's phone is shown only through the audited reveal on the participants page.
      phone: isMinor || user.role === "mentor" ? null : (person.phone ?? null),
      country: person.country ?? null,
      school: person.school_or_institution ?? null,
      educationLevel: person.education_level ?? null,
      status: String(person.status),
      joinedAt: person.created_at,
      isMinor,
    },
    courses: enrollments,
    quizzes: quizRes.rows.map((q) => ({
      id: q.id,
      title: q.title,
      courseTitle: courseTitle.get(String(q.cohort_id)) ?? "",
      attempts: q.attempts,
      bestPercent: Number(q.best_percent ?? 0),
      passingScore: Number(q.passing_score ?? 0),
      passed: q.passed === true,
      lastAttemptAt: q.last_attempt_at,
    })),
    assignments: workRes.rows.map((a) => ({
      id: a.id,
      title: a.title,
      courseTitle: courseTitle.get(String(a.cohort_id)) ?? "",
      dueDate: a.due_date,
      maxScore: Number(a.max_score ?? 0),
      submittedAt: a.submitted_at ?? null,
      score: a.score === null || a.score === undefined ? null : Number(a.score),
      status: a.submitted_at
        ? String(a.status)
        : new Date(String(a.due_date)) < new Date()
          ? "overdue"
          : "not_started",
    })),
    attendance: {
      attended: (attendance.present ?? 0) + (attendance.late ?? 0),
      absent: attendance.absent ?? 0,
      excused: attendance.excused ?? 0,
    },
    certificates: certificateRes.rows.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      issuedAt: c.issued_at ?? null,
    })),
    activity: activityRes.rows.map((a) => ({
      kind: a.kind,
      title: a.title,
      happenedAt: a.happened_at,
    })),
    weeklyGoal: goal,
    /** Null until the follow-up notes table is installed. */
    notes:
      notes?.map((n) => ({
        id: n.id,
        note: n.note,
        programId: n.program_id,
        authorName: n.author_name,
        createdAt: n.created_at,
      })) ?? null,
  };
}

export async function addFollowUpNote(
  user: AuthenticatedRequestUser,
  participantId: string,
  input: { programId: string; note: string }
) {
  const { query } = getDeps();
  const enrollments = await loadVisibleStudent(query, user, participantId);
  if (!enrollments.some((e) => e.programId === input.programId)) {
    throw new ForbiddenError("This student is not in that program");
  }
  const saved = await orIfNotInstalled(
    query<{ id: string }>(
      `
        INSERT INTO student_follow_ups (participant_id, program_id, author_id, note)
        VALUES ($1, $2, $3, $4) RETURNING id
      `,
      [participantId, input.programId, user.id, input.note]
    ).then((r) => r.rows[0] ?? null),
    null
  );
  if (!saved) throw new ConflictError("Follow-up notes are not switched on yet.");
  return saved;
}

export async function sendProgressReminder(user: AuthenticatedRequestUser, participantId: string) {
  const { query } = getDeps();
  const enrollments = await loadVisibleStudent(query, user, participantId);
  const active = enrollments.filter((e) => e.status === "active" && !e.accessEnded);
  const course = active.find((e) => e.riskLevel) ?? active[0];
  if (!course) throw new ConflictError("This student has no active course.");

  const recent = await query(
    `
      SELECT 1 FROM notifications
      WHERE user_id = $1 AND category = $2 AND created_at > NOW() - INTERVAL '24 hours' LIMIT 1
    `,
    [participantId, REMINDER_CATEGORY]
  );
  if (recent.rows.length > 0) {
    throw new ConflictError("This student already got a reminder in the last 24 hours.");
  }
  await notifyUsers(query, [participantId], {
    title: "Continue your course",
    body: `Your "${course.courseTitle}" course is waiting for you. Open it to continue where you stopped, and message us if you need help.`,
    category: REMINDER_CATEGORY,
    link: `/applicant/my-courses/${course.cohortId}`,
  });
  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, 'progress_reminder_sent', 'learning', $2, 'Sent a course reminder', 'success')
    `,
    [user.id, participantId]
  );
  return { sent: true };
}
