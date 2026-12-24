// Saves in-app notifications and alerts the recipients in real time.
import type { QueryExecutor } from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import { logger } from "../utils/logger.js";
import { realtimeService } from "./realtime.service.js";

export interface NotificationInput {
  title: string;
  body: string;
  category: string;
  link?: string;
}

/** A failed notification is logged and never undoes the action that triggered it. */
export async function notifyUsers(
  query: QueryExecutor["query"],
  userIds: string[],
  input: NotificationInput
): Promise<void> {
  const recipients = Array.from(new Set(userIds));
  if (recipients.length === 0) return;
  try {
    await query(
      `
        INSERT INTO notifications (user_id, title, body, category, link)
        SELECT recipient, $2, $3, $4, $5
        FROM UNNEST($1::uuid[]) AS recipient
      `,
      [
        recipients,
        input.title.slice(0, 240),
        input.body.slice(0, 500),
        input.category,
        input.link ?? null,
      ]
    );
  } catch (err) {
    logger.error({ err, category: input.category }, "Failed to save notifications");
    return;
  }
  const rooms = recipients.map((id) => `user:${id}`);
  realtimeService.emitToRooms(rooms, SOCKET_EVENTS.NOTIFICATION_NEW, {
    category: input.category,
    title: input.title,
  });
  realtimeService.broadcastInvalidation({
    rooms,
    entity: "notifications",
    scope: "user",
  });
}

/**
 * Tells learners who asked to hear when a course opens. Does nothing while the course is not open.
 * Each request is removed as it is answered, so nobody is told twice. Emails without an account
 * stay on the list.
 */
export async function notifyCourseOpened(
  query: QueryExecutor["query"],
  courseId: string
): Promise<void> {
  try {
    const res = await query<{ user_id: string; title: string }>(
      `DELETE FROM opportunity_waitlist w
       USING users u, opportunities o
       WHERE w.opportunity_id = $1
         AND o.id = w.opportunity_id
         AND LOWER(u.email) = LOWER(w.email)
         AND o.status IN ('open', 'closing_soon')
         AND COALESCE(o.publish_status, 'published') = 'published'
         AND (o.opens_at IS NULL OR o.opens_at <= NOW())
       RETURNING u.id AS user_id, o.title`,
      [courseId]
    );
    const title = res.rows[0]?.title;
    if (!title) return;
    await notifyUsers(
      query,
      res.rows.map((r) => r.user_id),
      {
        title: "A course you asked about is open",
        body: `"${title}" is open now. You can join it from Browse Courses.`,
        category: "course",
        link: `/applicant/courses?q=${encodeURIComponent(title)}`,
      }
    );
  } catch (err) {
    logger.error({ err, courseId }, "Failed to tell learners that a course opened");
  }
}

export async function listCohortLearnerIds(
  query: QueryExecutor["query"],
  cohortId: string
): Promise<string[]> {
  const res = await query<{ id: string }>(
    "SELECT participant_id AS id FROM enrollments WHERE cohort_id = $1 AND status = 'active'",
    [cohortId]
  );
  return res.rows.map((r) => r.id);
}
