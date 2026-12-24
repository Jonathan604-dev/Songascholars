// Shared queries for live classes (tables from sql/008_live_classes.sql).
import type { QueryExecutor } from "../config/database.js";
import { orIfNotInstalled } from "../utils/missing-table.js";

type Query = QueryExecutor["query"];

/** Start of a session as a real moment. Times are Kigali time; an unreadable time gives NULL. */
export function classStartSql(alias: string): string {
  return classTimeSql(alias, "start_time");
}

function classTimeSql(alias: string, column: "start_time" | "end_time"): string {
  return `(CASE WHEN ${alias}.${column} ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'
    THEN (${alias}.date + ${alias}.${column}::time) AT TIME ZONE 'Africa/Kigali' END)`;
}

/** End of a session. Without a readable end time the class lasts until the end of its day. */
export function classEndSql(alias: string): string {
  return `COALESCE(${classTimeSql(alias, "end_time")}, (${alias}.date + 1)::timestamp AT TIME ZONE 'Africa/Kigali')`;
}

/** Planned length of a session in minutes, or 0 when its times cannot be read. */
export function classMinutesSql(alias: string): string {
  return `GREATEST(0, COALESCE(EXTRACT(EPOCH FROM (${classTimeSql(alias, "end_time")} - ${classStartSql(alias)})) / 60, 0))::int`;
}

/** Places held by students who are still active in the classroom. */
export const BOOKED_COUNT_SQL = `(SELECT COUNT(*)::int FROM live_class_bookings b
  INNER JOIN enrollments e ON e.participant_id = b.participant_id
    AND e.cohort_id = ts.cohort_id AND e.status = 'active'
  WHERE b.session_id = ts.id)`;

export interface LearnerClassInfo {
  bookingOpen: boolean;
  seats: number | null;
  booked: number;
  mine: boolean;
  started: boolean;
  recordingUrl: string | null;
}

/** Booking and recording details for one student, by session id. Empty until 008 is applied. */
export async function loadLearnerClassInfo(
  query: Query,
  userId: string,
  sessionIds: string[]
): Promise<Map<string, LearnerClassInfo>> {
  if (sessionIds.length === 0) return new Map();
  const res = await orIfNotInstalled(
    query<Record<string, unknown>>(
      `SELECT ts.id, s.booking_open, s.seats, s.recording_url, ${BOOKED_COUNT_SQL} AS booked,
              EXISTS (SELECT 1 FROM live_class_bookings b
                      WHERE b.session_id = ts.id AND b.participant_id = $1) AS mine,
              COALESCE(${classStartSql("ts")} <= NOW(), FALSE) AS started
       FROM training_sessions ts
       INNER JOIN live_class_settings s ON s.session_id = ts.id
       WHERE ts.id = ANY($2::uuid[])`,
      [userId, sessionIds]
    ),
    null
  );
  return new Map(
    (res?.rows ?? []).map((r) => [
      String(r.id),
      {
        bookingOpen: Boolean(r.booking_open),
        seats: r.seats === null ? null : Number(r.seats),
        booked: Number(r.booked),
        mine: Boolean(r.mine),
        started: Boolean(r.started),
        recordingUrl: r.recording_url ? String(r.recording_url) : null,
      },
    ])
  );
}

/** The meeting link is only for students with a place when the class needs booking. */
export function canSeeMeetingLink(info: LearnerClassInfo | undefined): boolean {
  return !info?.bookingOpen || info.mine;
}
