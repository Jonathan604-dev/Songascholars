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
