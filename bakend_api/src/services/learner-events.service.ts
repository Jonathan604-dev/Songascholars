// Events inside the learner portal: the same events as on the website, with the learner's own place.
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { getDeps } from "./learning.service.js";
import { registerForPublicEvent } from "./public.service.js";
import { realtimeService } from "./realtime.service.js";

const TODAY = "(NOW() AT TIME ZONE 'Africa/Kigali')::date";
/** People who registered on the website before have a place under their email. */
const MINE = "(r.user_id = $1 OR LOWER(r.email) = LOWER($2))";

function assertLearner(user: AuthenticatedRequestUser) {
  if (user.role !== "applicant" && user.role !== "participant") {
    throw new ForbiddenError("Only learners can do this");
  }
}

export async function listLearnerEvents(user: AuthenticatedRequestUser) {
  assertLearner(user);
  const res = await getDeps().query<Record<string, unknown>>(
    `SELECT * FROM (
       SELECT e.id, e.title, e.category, e.description, e.date::text AS date, e.start_time, e.end_time,
              e.location, e.mode::text AS mode, e.capacity, e.status::text AS status,
              p.name AS program_name,
              (e.status = 'upcoming' AND e.date >= ${TODAY}) AS coming,
              (SELECT COUNT(*)::int FROM event_registrations r WHERE r.event_id = e.id) AS taken,
              EXISTS (SELECT 1 FROM event_registrations r WHERE r.event_id = e.id AND ${MINE}) AS mine
       FROM events e LEFT JOIN programs p ON p.id = e.program_id
     ) x
     WHERE coming OR mine
     ORDER BY coming DESC, CASE WHEN coming THEN date END ASC, date DESC
     LIMIT 100`,
    [user.id, user.email]
  );
  return {
    items: res.rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      category: String(r.category ?? ""),
      description: String(r.description ?? ""),
      date: String(r.date),
      startTime: String(r.start_time ?? ""),
      endTime: String(r.end_time ?? ""),
      location: String(r.location ?? ""),
      mode: String(r.mode ?? ""),
      programName: r.program_name ? String(r.program_name) : null,
      cancelled: r.status === "cancelled",
      coming: Boolean(r.coming),
      placesLeft: r.capacity === null ? null : Math.max(0, Number(r.capacity) - Number(r.taken)),
      mine: Boolean(r.mine),
    })),
  };
}

async function loadComingEvent(eventId: string) {
  const res = await getDeps().query<{ id: string; slug: string; coming: boolean }>(
    `SELECT id, slug, (status = 'upcoming' AND date >= ${TODAY}) AS coming FROM events WHERE id = $1`,
    [eventId]
  );
  const event = res.rows[0];
  if (!event) throw new NotFoundError("Event not found");
  if (!event.coming) throw new ConflictError("This event is over or was cancelled.");
  return event;
}

export async function joinEvent(user: AuthenticatedRequestUser, eventId: string) {
  assertLearner(user);
  const event = await loadComingEvent(eventId);
  const { query } = getDeps();
  const me = await query<{ first_name: string; last_name: string; phone: string | null }>(
    "SELECT first_name, last_name, phone FROM users WHERE id = $1",
    [user.id]
  );
  await registerForPublicEvent(
    event.slug,
    {
      name: `${me.rows[0]?.first_name ?? ""} ${me.rows[0]?.last_name ?? ""}`.trim() || user.email,
      email: user.email,
      phone: me.rows[0]?.phone ?? undefined,
    },
    user.id
  );
  return { mine: true };
}

export async function leaveEvent(user: AuthenticatedRequestUser, eventId: string) {
  assertLearner(user);
  const event = await loadComingEvent(eventId);
  await getDeps().query(
    `DELETE FROM event_registrations r WHERE r.event_id = $3 AND ${MINE}`,
    [user.id, user.email, event.id]
  );
  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:coordinator", "role:content_editor", "role:admin"],
    entity: "events",
    scope: "public",
    ids: [event.id],
    domainEvent: SOCKET_EVENTS.EVENT_UPDATED,
  });
  return { mine: false };
}
