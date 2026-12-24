// Numbers for the top of the staff home page. Each one matches the page its card opens.
import type { AuthenticatedRequestUser } from "../types/index.js";
import { orIfNotInstalled } from "../utils/missing-table.js";
import { managedPrograms } from "./guidance.service.js";
import { listAdminCertificatesQueue } from "./learning.service.js";
import { classStartSql } from "./live-class-data.js";
import { getDeps } from "./programs.service.js";
import { listStudentsFallingBehind } from "./student-progress.service.js";

const KIGALI_DAY = "(NOW() AT TIME ZONE 'Africa/Kigali')::date";
/** Joins cohort `c` to its program and keeps only the programs in $1; null means all. */
const IN_PROGRAMS = `INNER JOIN program_activities pa ON pa.id = c.activity_id
  WHERE ($1::uuid[] IS NULL OR pa.program_id = ANY($1::uuid[]))`;

export async function getStaffDashboard(user: AuthenticatedRequestUser) {
  const programs = managedPrograms(user);
  const { query } = getDeps();
  const [students, certificates, counts, classes, chats] = await Promise.all([
    listStudentsFallingBehind(user),
    listAdminCertificatesQueue(user),
    query<Record<string, number>>(
      `SELECT
         (SELECT COUNT(*)::int FROM submissions s
          INNER JOIN assignments a ON a.id = s.assignment_id
          INNER JOIN cohorts c ON c.id = a.cohort_id ${IN_PROGRAMS}
            AND s.status::text IN ('submitted', 'late', 'under_review')) AS assignments,
         (SELECT COUNT(*)::int FROM quiz_attempts qa
          INNER JOIN course_quizzes q ON q.id = qa.quiz_id
          INNER JOIN cohorts c ON c.id = q.cohort_id ${IN_PROGRAMS}
            AND qa.grading_status = 'pending_manual') AS quizzes,
         (SELECT COUNT(*)::int FROM enrollments e
          INNER JOIN cohorts c ON c.id = e.cohort_id ${IN_PROGRAMS}
            AND e.status = 'completed') AS completions,
         (SELECT COUNT(*)::int FROM material_completions mc
          INNER JOIN learning_materials m ON m.id = mc.material_id
          INNER JOIN cohorts c ON c.id = m.cohort_id ${IN_PROGRAMS}
            AND (mc.completed_at AT TIME ZONE 'Africa/Kigali')::date = ${KIGALI_DAY}) AS lessons_today`,
      [programs]
    ),
    // A class whose time cannot be read still counts for its day.
    query<{ total: number; today: number }>(
      `SELECT COUNT(*)::int AS total,
              (COUNT(*) FILTER (WHERE ts.date = ${KIGALI_DAY}))::int AS today
       FROM training_sessions ts
       INNER JOIN cohorts c ON c.id = ts.cohort_id ${IN_PROGRAMS}
         AND ts.status IN ('scheduled', 'rescheduled')
         AND ts.date BETWEEN ${KIGALI_DAY} AND ${KIGALI_DAY} + 6
         AND COALESCE(${classStartSql("ts")} >= NOW(), TRUE)`,
      [programs]
    ),
    orIfNotInstalled(
      query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM ai_conversations
         WHERE concern AND concern_reviewed_at IS NULL
           AND ($1::uuid[] IS NULL OR program_id = ANY($1::uuid[]))`,
        [programs]
      ).then((r) => Number(r.rows[0]?.total ?? 0)),
      null
    ),
  ]);
  const people = (items: typeof students.items) => new Set(items.map((i) => i.participantId)).size;
  const n = counts.rows[0] ?? {};
  return {
    activeStudents: students.activeStudents,
    lessonsToday: Number(n.lessons_today ?? 0),
    fallingBehind: people(students.items),
    needHelpFirst: people(students.items.filter((i) => i.riskLevel === "high")),
    assignmentsToMark: Number(n.assignments ?? 0),
    quizzesToMark: Number(n.quizzes ?? 0),
    classesNext7Days: Number(classes.rows[0]?.total ?? 0),
    classesToday: Number(classes.rows[0]?.today ?? 0),
    completions: Number(n.completions ?? 0),
    certificatesToApprove: certificates.stats.pendingApproval,
    /** Null until the AI practice tables are installed. */
    chatsToCheck: chats,
  };
}
