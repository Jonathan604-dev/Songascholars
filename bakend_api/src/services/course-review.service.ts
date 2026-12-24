// Course approval: keeps the review record, writes the audit entry and tells the right people.
import type { QueryExecutor } from "../config/database.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import type { CourseReview, CourseReviewEvent } from "./course-rules.js";
import { notifyUsers } from "./notifications.service.js";

type Query = QueryExecutor["query"];

export async function buildCourseReview(
  query: Query,
  actor: AuthenticatedRequestUser,
  event: CourseReviewEvent,
  previous: CourseReview | null,
  note: string
): Promise<CourseReview> {
  const res = await query<{ name: string }>(
    "SELECT TRIM(CONCAT(first_name, ' ', last_name)) AS name FROM users WHERE id = $1",
    [actor.id]
  );
  const name = res.rows[0]?.name ?? "";
  const now = new Date().toISOString();
  if (event === "submitted") {
    return {
      status: event,
      // Kept so the reviewer can check their last comment was dealt with.
      note: previous?.status === "changes_requested" ? previous.note : "",
      submittedById: actor.id,
      submittedByName: name,
      submittedAt: now,
      reviewedById: null,
      reviewedByName: "",
      reviewedAt: null,
    };
  }
  const submission = {
    submittedById: previous?.submittedById ?? null,
    submittedByName: previous?.submittedByName ?? "",
    submittedAt: previous?.submittedAt ?? null,
  };
  if (event === "withdrawn") {
    return {
      status: event,
      note: "",
      ...submission,
      reviewedById: null,
      reviewedByName: "",
      reviewedAt: null,
    };
  }
  return {
    status: event,
    note: note.trim(),
    ...submission,
    reviewedById: actor.id,
    reviewedByName: name,
    reviewedAt: now,
  };
}

export async function writeCourseAudit(
  query: Query,
  actorId: string,
  action: string,
  courseId: string,
  description: string
): Promise<void> {
  await query(
    `
      INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
      VALUES ($1, $2, 'courses', $3, $4, 'success')
    `,
    [actorId, action, courseId, description]
  );
}

const REVIEW_PAGE: Record<string, string> = {
  manager: "/manager/course-reviews",
  admin: "/admin/course-reviews",
  super_admin: "/super-admin/course-reviews",
};

export async function notifyCourseReview(
  query: Query,
  actor: AuthenticatedRequestUser,
  event: CourseReviewEvent,
  course: { id: string; title: string; programId: string },
  review: CourseReview
): Promise<void> {
  if (event === "withdrawn") return;

  if (event === "submitted") {
    const res = await query<{ id: string; role: string }>(
      `
        SELECT u.id, u.role::text AS role
        FROM users u
        WHERE u.status = 'active' AND u.id <> $2
          AND (
            u.role IN ('admin', 'super_admin')
            OR (u.role = 'manager' AND EXISTS (
              SELECT 1 FROM program_staff_assignments s
              WHERE s.user_id = u.id AND s.program_id = $1
            ))
          )
      `,
      [course.programId, actor.id]
    );
    await Promise.all(
      Object.entries(REVIEW_PAGE).map(([role, link]) =>
        notifyUsers(
          query,
          res.rows.filter((r) => r.role === role).map((r) => r.id),
          {
            title: "Course waiting for your review",
            body: `${review.submittedByName || "A coordinator"} submitted "${course.title}".`,
            category: "course_review",
            link: `${link}?course=${course.id}`,
          }
        )
      )
    );
    return;
  }

  const res = await query<{ id: string }>(
    `
      SELECT u.id
      FROM users u
      WHERE u.status = 'active' AND u.id <> $2 AND u.role = 'coordinator'
        AND (u.id = $3::uuid OR EXISTS (
          SELECT 1 FROM program_staff_assignments s
          WHERE s.user_id = u.id AND s.program_id = $1
        ))
    `,
    [course.programId, actor.id, review.submittedById]
  );
  const note = review.note ? ` Comment: ${review.note}` : "";
  await notifyUsers(
    query,
    res.rows.map((r) => r.id),
    event === "approved"
      ? {
          title: "Course published",
          body: `"${course.title}" was approved and is now published.${note}`,
          category: "course_review",
          link: `/coordinator/programs?course=${course.id}`,
        }
      : {
          title: "Changes requested on your course",
          body: `"${course.title}" needs changes before it can be published.${note}`,
          category: "course_review",
          link: `/coordinator/programs?course=${course.id}`,
        }
  );
}
