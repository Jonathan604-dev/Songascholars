import type { QueryExecutor } from "../config/database.js";
import { COURSE_COHORT_ORDER_SQL, cohortCourseIdSql } from "./course-rules.js";

type Tx = Pick<QueryExecutor, "query">;

export interface CourseCohort {
  id: string;
  name: string;
  capacity: number;
  active_count: number;
  enrolled: boolean;
}

/** The class of a course: the one this learner is already in, or else the newest one. */
export async function findCourseCohort(
  tx: Tx,
  courseId: string,
  learnerId: string
): Promise<CourseCohort | null> {
  const res = await tx.query<CourseCohort>(
    `
      SELECT c.id, c.name, c.capacity,
             (SELECT COUNT(*)::int FROM enrollments e
              WHERE e.cohort_id = c.id AND e.status = 'active') AS active_count,
             EXISTS (
               SELECT 1 FROM enrollments me
               WHERE me.cohort_id = c.id AND me.participant_id = $2 AND me.status <> 'withdrawn'
             ) AS enrolled
      FROM cohorts c
      WHERE ${cohortCourseIdSql("c")} = $1::uuid
      ORDER BY enrolled DESC, ${COURSE_COHORT_ORDER_SQL}
      LIMIT 1
    `,
    [courseId, learnerId]
  );
  return res.rows[0] ?? null;
}

/** Gives a course without a class its own class instead of sharing one. */
export async function createCourseCohort(
  tx: Tx,
  course: {
    id: string;
    title: string;
    activity_id: string;
    location: string | null;
    course_meta_json: Record<string, unknown> | null;
  }
): Promise<{ id: string; name: string }> {
  const maxLearners = Number(course.course_meta_json?.maxLearners ?? 0);
  const res = await tx.query<{ id: string; name: string }>(
    `
      INSERT INTO cohorts (activity_id, name, start_date, end_date, location, capacity, status, opportunity_id)
      VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + INTERVAL '180 days', $3, $4, 'in_progress', $5)
      RETURNING id, name
    `,
    [
      course.activity_id,
      course.title,
      course.location || "Online / Kigali",
      maxLearners > 0 ? maxLearners : 500,
      course.id,
    ]
  );
  return res.rows[0]!;
}
