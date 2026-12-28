// Courses a student must finish before joining another one.
import type { QueryExecutor } from "../config/database.js";
import { ValidationError } from "../utils/errors.js";
import { cohortCourseIdSql } from "./course-rules.js";

type Query = QueryExecutor["query"];
export interface RequiredCourse {
  id: string;
  title: string;
  done: boolean;
}

export function requiredCourseIds(meta: Record<string, unknown> | null | undefined): string[] {
  const ids = meta?.requiredCourseIds;
  return Array.isArray(ids) ? ids.map(String) : [];
}

/** A deleted course is left out, so it can never keep a student from joining. */
export async function loadRequiredCourses(
  query: Query,
  userId: string,
  ids: string[]
): Promise<RequiredCourse[]> {
  if (ids.length === 0) return [];
  const res = await query<RequiredCourse>(
    `SELECT o.id, o.title,
            EXISTS (
              SELECT 1 FROM enrollments e INNER JOIN cohorts c ON c.id = e.cohort_id
              WHERE e.participant_id = $2 AND e.status = 'completed'
                AND ${cohortCourseIdSql("c")} = o.id
            ) AS done
     FROM opportunities o WHERE o.id = ANY($1::uuid[]) ORDER BY o.title`,
    [ids, userId]
  );
  return res.rows;
}

export async function assertRequiredCoursesDone(
  query: Query,
  userId: string,
  meta: Record<string, unknown> | null | undefined
): Promise<void> {
  const missing = (await loadRequiredCourses(query, userId, requiredCourseIds(meta))).filter(
    (c) => !c.done
  );
  if (missing.length > 0) {
    throw new ValidationError(
      `Finish ${missing.map((c) => `"${c.title}"`).join(" and ")} first. Then you can join this course.`
    );
  }
}

/** Two courses that wait for each other could never be joined. */
export async function assertNoRequirementLoop(
  query: Query,
  courseId: string,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  const loop = await query<{ title: string }>(
    `WITH RECURSIVE needed(id) AS (
       SELECT UNNEST($1::uuid[])
       UNION
       SELECT r.value::uuid FROM needed n
       INNER JOIN opportunities o ON o.id = n.id
       CROSS JOIN LATERAL jsonb_array_elements_text(
         COALESCE(o.course_meta_json->'requiredCourseIds', '[]'::jsonb)) AS r(value)
     )
     SELECT o.title FROM needed n INNER JOIN opportunities o ON o.id = n.id WHERE n.id = $2`,
    [ids, courseId]
  );
  if (loop.rows.length > 0) {
    throw new ValidationError(
      "These required courses need this course themselves, so nobody could join. Choose other courses."
    );
  }
}
