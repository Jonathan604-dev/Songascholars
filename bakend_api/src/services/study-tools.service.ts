// Saved video positions, streaks and badges.
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ForbiddenError, NotFoundError } from "../utils/errors.js";
import { installed, orIfNotInstalled } from "../utils/missing-table.js";
import { QUIZ_IN_PROGRESS } from "./course-rules.js";
import { assertCohortAccess, getDeps } from "./learning.service.js";
import { studyBadges, studyStreak } from "./study-habits.js";

const noRows = { rows: [] as never[] };

function assertLearner(user: AuthenticatedRequestUser) {
  if (user.role !== "applicant" && user.role !== "participant") {
    throw new ForbiddenError("Only learners can do this");
  }
}

export async function saveVideoPosition(
  user: AuthenticatedRequestUser,
  lessonId: string,
  input: { positionSeconds: number; durationSeconds: number }
) {
  assertLearner(user);
  const { query } = getDeps();
  const lesson = await query<{ cohort_id: string }>(
    "SELECT cohort_id FROM learning_materials WHERE id = $1",
    [lessonId]
  );
  if (!lesson.rows[0]) throw new NotFoundError("Lesson not found");
  await assertCohortAccess(user, lesson.rows[0].cohort_id);
  await installed(
    query(
      `INSERT INTO video_positions (material_id, participant_id, position_seconds, duration_seconds)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (material_id, participant_id) DO UPDATE
         SET position_seconds = EXCLUDED.position_seconds,
             duration_seconds = EXCLUDED.duration_seconds,
             updated_at = NOW()`,
      [lessonId, user.id, input.positionSeconds, input.durationSeconds]
    )
  );
  return { saved: true };
}

export async function getMyStudyTools(user: AuthenticatedRequestUser) {
  assertLearner(user);
  const { query } = getDeps();
  const [positions, facts, days] = await Promise.all([
    orIfNotInstalled(
      query<{ material_id: string; position_seconds: number; duration_seconds: number }>(
        `SELECT material_id, position_seconds, duration_seconds
         FROM video_positions WHERE participant_id = $1`,
        [user.id]
      ),
      noRows
    ),
    query<Record<string, number>>(
      `SELECT
         (SELECT COUNT(*)::int FROM material_completions WHERE participant_id = $1) AS lessons,
         (SELECT COUNT(DISTINCT quiz_id)::int FROM quiz_attempts
          WHERE participant_id = $1 AND passed AND grading_status <> $2) AS passed,
         (SELECT COUNT(DISTINCT quiz_id)::int FROM quiz_attempts
          WHERE participant_id = $1 AND max_score > 0 AND score >= max_score
            AND grading_status <> $2) AS perfect,
         (SELECT COUNT(*)::int FROM submissions
          WHERE participant_id = $1 AND submitted_at IS NOT NULL) AS work,
         (SELECT COUNT(*)::int FROM enrollments
          WHERE participant_id = $1 AND status = 'completed') AS courses`,
      [user.id, QUIZ_IN_PROGRESS]
    ),
    query<{ day: string; today: string }>(
      `SELECT DISTINCT TO_CHAR(t.at AT TIME ZONE 'Africa/Kigali', 'YYYY-MM-DD') AS day,
              TO_CHAR(NOW() AT TIME ZONE 'Africa/Kigali', 'YYYY-MM-DD') AS today
       FROM (
         SELECT completed_at AS at FROM material_completions WHERE participant_id = $1
         UNION ALL
         SELECT submitted_at FROM quiz_attempts WHERE participant_id = $1 AND grading_status <> $2
         UNION ALL
         SELECT submitted_at FROM submissions WHERE participant_id = $1 AND submitted_at IS NOT NULL
       ) t`,
      [user.id, QUIZ_IN_PROGRESS]
    ),
  ]);
  const learned = days.rows.map((r) => r.day);
  const streak = studyStreak(learned, days.rows[0]?.today ?? new Date().toISOString().slice(0, 10));
  const f = facts.rows[0] ?? {};
  return {
    videoPositions: positions.rows.map((r) => ({
      lessonId: r.material_id,
      positionSeconds: Number(r.position_seconds),
      durationSeconds: Number(r.duration_seconds),
    })),
    streak,
    badges: studyBadges(
      {
        days: learned,
        lessonsDone: Number(f.lessons ?? 0),
        quizzesPassed: Number(f.passed ?? 0),
        perfectQuizzes: Number(f.perfect ?? 0),
        workHandedIn: Number(f.work ?? 0),
        coursesFinished: Number(f.courses ?? 0),
      },
      streak.longest
    ),
  };
}
