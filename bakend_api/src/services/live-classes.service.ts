// Booking a place in a live class, and the recording afterwards.
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { installed, orIfNotInstalled } from "../utils/missing-table.js";
import { pokeClassReminders } from "./class-reminders.service.js";
import { assertCohortAccess, getDeps } from "./learning.service.js";
import { BOOKED_COUNT_SQL, classStartSql } from "./live-class-data.js";
import { listCohortLearnerIds, notifyUsers } from "./notifications.service.js";
import { realtimeService } from "./realtime.service.js";

interface ClassRow {
  id: string;
  cohort_id: string;
  title: string;
  status: string;
  started: boolean;
}

const isLearner = (user: AuthenticatedRequestUser) =>
  user.role === "applicant" || user.role === "participant";

async function loadClass(user: AuthenticatedRequestUser, sessionId: string): Promise<ClassRow> {
  const res = await getDeps().query<ClassRow>(
    `SELECT ts.id, ts.cohort_id, ts.title, ts.status::text AS status,
            COALESCE(${classStartSql("ts")} <= NOW(), FALSE) AS started
     FROM training_sessions ts WHERE ts.id = $1`,
    [sessionId]
  );
  const row = res.rows[0];
  if (!row) throw new NotFoundError("Training session not found");
  await assertCohortAccess(user, row.cohort_id);
  return row;
}

function announce(cls: ClassRow): void {
  realtimeService.broadcastInvalidation({
    rooms: [`cohort:${cls.cohort_id}`],
    entity: "learning",
    scope: "cohort",
    ids: [cls.id],
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------
export async function getLiveClass(user: AuthenticatedRequestUser, sessionId: string) {
  if (isLearner(user)) throw new ForbiddenError("This page is for staff");
  const cls = await loadClass(user, sessionId);
  const { query } = getDeps();
  const loaded = await orIfNotInstalled(
    Promise.all([
      query<{ booking_open: boolean; seats: number | null; recording_url: string | null }>(
        "SELECT booking_open, seats, recording_url FROM live_class_settings WHERE session_id = $1",
        [cls.id]
      ),
      query<{ id: string; name: string; created_at: string }>(
        `SELECT u.id, CONCAT(u.first_name, ' ', u.last_name) AS name, b.created_at
         FROM live_class_bookings b
         INNER JOIN users u ON u.id = b.participant_id
         INNER JOIN enrollments e ON e.participant_id = b.participant_id
           AND e.cohort_id = $2 AND e.status = 'active'
         WHERE b.session_id = $1 ORDER BY b.created_at`,
        [cls.id, cls.cohort_id]
      ),
    ]),
    null
  );
  const settings = loaded?.[0].rows[0];
  return {
    available: loaded !== null,
    bookingOpen: settings?.booking_open ?? false,
    seats: settings?.seats ?? null,
    recordingUrl: settings?.recording_url ?? null,
    students: (loaded?.[1].rows ?? []).map((s) => ({
      id: s.id,
      name: s.name.trim(),
      bookedAt: s.created_at,
    })),
  };
}

export interface LiveClassInput {
  bookingOpen: boolean;
  seats: number | null;
  recordingUrl: string | null;
}

export async function saveLiveClass(
  user: AuthenticatedRequestUser,
  sessionId: string,
  input: LiveClassInput
) {
  if (isLearner(user)) throw new ForbiddenError("This page is for staff");
  const cls = await loadClass(user, sessionId);
  const { query, transaction } = getDeps();
  const before = await installed(
    transaction(async (tx) => {
      // The row lock keeps the seat check correct while students are booking.
      await tx.query(
        "INSERT INTO live_class_settings (session_id) VALUES ($1) ON CONFLICT DO NOTHING",
        [cls.id]
      );
      const current = await tx.query<{ booking_open: boolean; recording_url: string | null }>(
        "SELECT booking_open, recording_url FROM live_class_settings WHERE session_id = $1 FOR UPDATE",
        [cls.id]
      );
      if (input.bookingOpen && input.seats !== null) {
        const count = await tx.query<{ booked: number }>(
          `SELECT ${BOOKED_COUNT_SQL} AS booked FROM training_sessions ts WHERE ts.id = $1`,
          [cls.id]
        );
        const booked = Number(count.rows[0]?.booked ?? 0);
        if (input.seats < booked) {
          throw new ValidationError(`${booked} students already have a place. Allow at least ${booked}.`);
        }
      }
      await tx.query(
        `UPDATE live_class_settings
         SET booking_open = $2, seats = $3, recording_url = $4, updated_by = $5, updated_at = NOW()
         WHERE session_id = $1`,
        [cls.id, input.bookingOpen, input.seats, input.recordingUrl, user.id]
      );
      return current.rows[0];
    })
  );
  announce(cls);
  pokeClassReminders();

  const link = "/applicant/sessions";
  const upcoming = !cls.started && (cls.status === "scheduled" || cls.status === "rescheduled");
  if (input.bookingOpen && !before?.booking_open && upcoming) {
    await notifyUsers(query, await listCohortLearnerIds(query, cls.cohort_id), {
      title: `Book your place: ${cls.title}`,
      body: "This live class needs a booking. Open Live Sessions to book.",
      category: "Training",
      link,
    });
  }
  if (input.recordingUrl && !before?.recording_url) {
    await notifyUsers(query, await listCohortLearnerIds(query, cls.cohort_id), {
      title: `Recording ready: ${cls.title}`,
      body: "Open Live Sessions to watch it.",
      category: "Training",
      link,
    });
  }
  return { id: cls.id };
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------
async function loadBookableClass(user: AuthenticatedRequestUser, sessionId: string) {
  if (!isLearner(user)) throw new ForbiddenError("Only students can book a place");
  const cls = await loadClass(user, sessionId);
  if (cls.status !== "scheduled" && cls.status !== "rescheduled") {
    throw new ConflictError("This class is not open for booking.");
  }
  if (cls.started) throw new ConflictError("This class has already started.");
  return cls;
}

export async function bookPlace(user: AuthenticatedRequestUser, sessionId: string) {
  const cls = await loadBookableClass(user, sessionId);
  await installed(
    getDeps().transaction(async (tx) => {
      const enrolled = await tx.query(
        `SELECT 1 FROM enrollments
         WHERE participant_id = $1 AND cohort_id = $2 AND status = 'active'`,
        [user.id, cls.cohort_id]
      );
      if (enrolled.rows.length === 0) {
        throw new ForbiddenError("Only active students of this course can book a place");
      }
      // Bookings for one class wait for each other here, so the last seat goes to one student.
      const settings = await tx.query<{ booking_open: boolean; seats: number | null }>(
        "SELECT booking_open, seats FROM live_class_settings WHERE session_id = $1 FOR UPDATE",
        [cls.id]
      );
      const setting = settings.rows[0];
      if (!setting?.booking_open) throw new ConflictError("This class does not need a booking.");
      const state = await tx.query<{ booked: number; mine: boolean }>(
        `SELECT ${BOOKED_COUNT_SQL} AS booked,
                EXISTS (SELECT 1 FROM live_class_bookings b
                        WHERE b.session_id = ts.id AND b.participant_id = $2) AS mine
         FROM training_sessions ts WHERE ts.id = $1`,
        [cls.id, user.id]
      );
      if (state.rows[0]?.mine) return;
      if (setting.seats !== null && Number(state.rows[0]?.booked ?? 0) >= setting.seats) {
        throw new ConflictError("This class is full.");
      }
      await tx.query(
        "INSERT INTO live_class_bookings (session_id, participant_id) VALUES ($1, $2)",
        [cls.id, user.id]
      );
    })
  );
  announce(cls);
  return { id: cls.id, booked: true };
}

export async function cancelPlace(user: AuthenticatedRequestUser, sessionId: string) {
  const cls = await loadBookableClass(user, sessionId);
  await installed(
    getDeps().query(
      "DELETE FROM live_class_bookings WHERE session_id = $1 AND participant_id = $2",
      [cls.id, user.id]
    )
  );
  announce(cls);
  return { id: cls.id, booked: false };
}
