// Reminds students about assignments and quizzes they have not done yet: a day before and
// again when only a few hours are left.
import type { QueryExecutor } from "../config/database.js";
import { QUIZ_IN_PROGRESS } from "./course-rules.js";
import { notifyUsers } from "./notifications.service.js";

type Query = QueryExecutor["query"];

/** Sends every reminder that is due and returns how many assignments and quizzes it covered. */
export async function sendDueWorkReminders(query: Query): Promise<number> {
  // The insert claims a reminder, so two servers never send the same one.
  const res = await query<{
    item_kind: "assignment" | "quiz";
    kind: "day" | "soon";
    title: string;
    due_label: string;
    recipients: string[];
  }>(
    `WITH due AS (
       SELECT a.id, 'assignment' AS item_kind, a.title, a.cohort_id, a.due_date AS due_at
       FROM assignments a
       WHERE a.due_date > NOW() AND a.due_date <= NOW() + INTERVAL '24 hours'
       UNION ALL
       SELECT q.id, 'quiz', q.title, q.cohort_id, q.available_until
       FROM course_quizzes q
       WHERE q.available_until > NOW() AND q.available_until <= NOW() + INTERVAL '24 hours'
         AND (q.available_from IS NULL OR q.available_from <= NOW())
     ),
     todo AS (
       SELECT due.*, e.participant_id,
              CASE WHEN due.due_at <= NOW() + INTERVAL '3 hours' THEN 'soon' ELSE 'day' END AS kind
       FROM due
       INNER JOIN enrollments e ON e.cohort_id = due.cohort_id AND e.status = 'active'
       WHERE NOT EXISTS (
               SELECT 1 FROM submissions s
               WHERE s.assignment_id = due.id AND s.participant_id = e.participant_id
                 AND s.status::text NOT IN ('not_started', 'draft', 'returned_for_revision')
             )
         AND NOT EXISTS (
               SELECT 1 FROM quiz_attempts qa
               WHERE qa.quiz_id = due.id AND qa.participant_id = e.participant_id
                 AND qa.grading_status <> $1
             )
     ),
     claimed AS (
       INSERT INTO due_reminders (item_id, participant_id, kind, due_at)
       SELECT id, participant_id, kind, due_at FROM todo
       ON CONFLICT DO NOTHING RETURNING item_id, participant_id, kind
     )
     SELECT t.item_kind, t.kind, t.title,
            TO_CHAR(t.due_at AT TIME ZONE 'Africa/Kigali', 'FMDD Mon, HH24:MI') AS due_label,
            ARRAY_AGG(t.participant_id::text) AS recipients
     FROM todo t
     INNER JOIN claimed c
       ON c.item_id = t.id AND c.participant_id = t.participant_id AND c.kind = t.kind
     GROUP BY t.id, t.item_kind, t.kind, t.title, t.due_at`,
    [QUIZ_IN_PROGRESS]
  );
  for (const item of res.rows) {
    await notifyUsers(query, item.recipients, {
      title: item.kind === "soon" ? `Due soon: ${item.title}` : `Due within a day: ${item.title}`,
      body: `Finish this ${item.item_kind} by ${item.due_label} (Kigali time).`,
      category: "Training",
      link: "/applicant/assignments",
      email: item.kind === "day",
    });
  }
  return res.rows.length;
}
