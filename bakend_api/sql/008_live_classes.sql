-- Stage 4: live class booking, reminders and recordings.
-- Only adds three new tables. Safe to run more than once.

-- Extra settings for a training session. Without a row, the session works as before.
CREATE TABLE IF NOT EXISTS live_class_settings (
  session_id    UUID PRIMARY KEY REFERENCES training_sessions(id) ON DELETE CASCADE,
  booking_open  BOOLEAN NOT NULL DEFAULT FALSE,
  seats         INT CHECK (seats > 0),
  recording_url TEXT,
  updated_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A student's place in a class. Giving up the place deletes the row.
CREATE TABLE IF NOT EXISTS live_class_bookings (
  session_id     UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, participant_id)
);
CREATE INDEX IF NOT EXISTS idx_live_class_bookings_participant
  ON live_class_bookings (participant_id);

-- Reminders already sent. The start time is part of the key, so a class that is
-- moved gets new reminders and the same reminder is never sent twice.
CREATE TABLE IF NOT EXISTS live_class_reminders (
  session_id UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('day', 'hour')),
  starts_at  TIMESTAMPTZ NOT NULL,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, kind, starts_at)
);
