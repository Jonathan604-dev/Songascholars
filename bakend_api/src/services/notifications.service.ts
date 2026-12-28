// Saves in-app notifications and alerts the recipients in real time.
import type { QueryExecutor } from "../config/database.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import { logger } from "../utils/logger.js";
import { isMailConfigured, sendAlertEmail } from "./mail.service.js";
import { realtimeService } from "./realtime.service.js";

export interface NotificationInput {
  title: string;
  body: string;
  category: string;
  link?: string;
  /** Also sends an email, unless the person turned emails off. */
  email?: boolean;
}

const EMAILS_AT_ONCE = 5;

/** Sends in the background. Does nothing while no mail server is set up. */
export function emailUsers(
  query: QueryExecutor["query"],
  userIds: string[],
  input: { title: string; body: string; link?: string }
): void {
  if (userIds.length === 0 || !isMailConfigured()) return;
  void (async () => {
    const res = await query<{ email: string; first_name: string }>(
      `SELECT u.email, u.first_name FROM users u
       LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.id = ANY($1::uuid[]) AND u.status = 'active'
         AND COALESCE(p.email_digest_enabled, TRUE)`,
      [Array.from(new Set(userIds))]
    );
    for (let i = 0; i < res.rows.length; i += EMAILS_AT_ONCE) {
      await Promise.all(
        res.rows.slice(i, i + EMAILS_AT_ONCE).map((person) =>
          sendAlertEmail({
            to: person.email,
            firstName: person.first_name,
            title: input.title,
            body: input.body,
            link: input.link ?? "/",
          })
        )
      );
    }
  })().catch((err) => logger.error({ err }, "Failed to send alert emails"));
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
  if (input.email) emailUsers(query, recipients, input);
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
