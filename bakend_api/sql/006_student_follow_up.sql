-- Stage 2: weekly learning goals and staff follow-up notes.
-- Only adds two new tables. Safe to run more than once.

-- One goal per student. No row means the student has not chosen a goal.
CREATE TABLE IF NOT EXISTS student_weekly_goals (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  lessons_per_week SMALLINT NOT NULL CHECK (lessons_per_week BETWEEN 1 AND 20),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Private staff notes about a student. Each note belongs to one program, so
-- Girls Initiative staff never see Leadership Academy notes, and the reverse.
CREATE TABLE IF NOT EXISTS student_follow_ups (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id     UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  author_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  note           TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_follow_ups_participant
  ON student_follow_ups (participant_id, program_id, created_at DESC);
