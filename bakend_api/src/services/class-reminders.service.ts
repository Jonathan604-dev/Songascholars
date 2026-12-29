// Reminds students about live classes (one day and one hour before) and about work that is due.
import { getPool, type QueryExecutor } from "../config/database.js";
import { dayText } from "../utils/dates.js";
import { logger } from "../utils/logger.js";
import { orIfNotInstalled } from "../utils/missing-table.js";
import { sendDueWorkReminders } from "./due-reminders.service.js";
import { classStartSql } from "./live-class-data.js";
import { notifyUsers } from "./notifications.service.js";

type Query = QueryExecutor["query"];

const MINUTE = 60_000;
/** Longest sleep. New or moved classes wake the job earlier through pokeClassReminders. */
const MAX_SLEEP_MS = 60 * MINUTE;

const UPCOMING_SQL = `
  SELECT ts.id, ts.cohort_id, ts.title, ts.date::text AS date, ts.start_time, ts.end_time,
         ${classStartSql("ts")} AS starts_at
  FROM training_sessions ts
  WHERE ts.status IN ('scheduled', 'rescheduled')
    AND ts.date BETWEEN CURRENT_DATE - 1 AND CURRENT_DATE + 3`;

/** Sends every reminder that is due and returns how many classes were reminded. */
export async function sendDueClassReminders(query: Query): Promise<number> {
  // The insert claims a reminder, so two servers never send the same one.
  const due = await query<{
    id: string;
    title: string;
    date: string;
    start_time: string;
    end_time: string;
    kind: "day" | "hour";
    recipients: string[];
  }>(
    `WITH upcoming AS (${UPCOMING_SQL}),
     due AS (
       SELECT u.*, k.kind FROM upcoming u
       INNER JOIN (VALUES ('day', INTERVAL '20 hours', INTERVAL '24 hours'),
                          ('hour', INTERVAL '0', INTERVAL '1 hour')) AS k(kind, earliest, latest)
         ON u.starts_at > NOW() + k.earliest AND u.starts_at <= NOW() + k.latest
     ),
     claimed AS (
       INSERT INTO live_class_reminders (session_id, kind, starts_at)
       SELECT id, kind, starts_at FROM due
       ON CONFLICT DO NOTHING RETURNING session_id, kind
     )
     SELECT due.id, due.title, due.date, due.start_time, due.end_time, due.kind,
            ARRAY(
              SELECT e.participant_id::text FROM enrollments e
              WHERE e.cohort_id = due.cohort_id AND e.status = 'active'
                AND (NOT EXISTS (SELECT 1 FROM live_class_settings s
                                 WHERE s.session_id = due.id AND s.booking_open)
                     OR EXISTS (SELECT 1 FROM live_class_bookings b
                                WHERE b.session_id = due.id AND b.participant_id = e.participant_id))
            ) AS recipients
     FROM claimed INNER JOIN due ON due.id = claimed.session_id AND due.kind = claimed.kind`
  );
  for (const cls of due.rows) {
    await notifyUsers(query, cls.recipients, {
      title: cls.kind === "hour" ? `Starting soon: ${cls.title}` : `Reminder: ${cls.title}`,
      body: `${dayText(cls.date)}, ${cls.start_time} to ${cls.end_time}. Open Live Classes to join.`,
      category: "Training",
      link: "/applicant/sessions",
    });
  }
  return due.rows.length;
}

/** Milliseconds until the next reminder is due, at most one hour. */
export async function nextReminderDelay(query: Query): Promise<number> {
  const res = await query<{ ms: number | null }>(
    `SELECT (EXTRACT(EPOCH FROM MIN(t.due_at) - NOW()) * 1000)::float AS ms
     FROM (${UPCOMING_SQL}) u
     CROSS JOIN LATERAL (VALUES (u.starts_at - INTERVAL '24 hours'),
                                (u.starts_at - INTERVAL '1 hour')) AS t(due_at)
     WHERE t.due_at > NOW()`
  );
  const ms = res.rows[0]?.ms;
  if (ms === null || ms === undefined) return MAX_SLEEP_MS;
  return Math.min(MAX_SLEEP_MS, Math.max(1_000, Number(ms) + 1_000));
}

let timer: NodeJS.Timeout | null = null;
let started = false;
let running = false;
let pokedWhileRunning = false;

function schedule(ms: number): void {
  if (!started) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void run(), ms);
  timer.unref();
}

async function run(): Promise<void> {
  if (running) return;
  running = true;
  let delay = MAX_SLEEP_MS;
  try {
    const query: Query = (text, params) => getPool().query(text, params ? [...params] : undefined);
    // Each part does nothing until its SQL file (011 and 008) is applied.
    const work = await orIfNotInstalled(sendDueWorkReminders(query), 0);
    if (work) logger.info({ items: work }, "Sent reminders for work that is due");
    const sent = await orIfNotInstalled(sendDueClassReminders(query), null);
    if (sent !== null) delay = await nextReminderDelay(query);
    if (sent) logger.info({ classes: sent }, "Sent live class reminders");
  } catch (err) {
    logger.error({ err }, "Live class reminders failed; trying again later");
    delay = 10 * MINUTE;
  } finally {
    running = false;
    schedule(pokedWhileRunning ? 2_000 : delay);
    pokedWhileRunning = false;
  }
}

/** Called once by the server. The database is only read when a reminder may be due. */
export function startClassReminders(): void {
  started = true;
  schedule(10_000);
}

export function stopClassReminders(): void {
  started = false;
  if (timer) clearTimeout(timer);
  timer = null;
}

/** Call after a class is added or moved, so a reminder that is due sooner is not missed. */
export function pokeClassReminders(): void {
  if (running) pokedWhileRunning = true;
  else schedule(2_000);
}
