-- Administrators build courses, students continue videos where they stopped,
-- and everyone in a class hears before work is due.
-- Adds two small tables and widens what administrators may do. Safe to run more than once.

UPDATE role_permissions
SET actions = ARRAY(SELECT DISTINCT UNNEST(actions || ARRAY['create', 'edit', 'delete'])),
    updated_at = NOW()
WHERE role = 'admin' AND module IN ('materials', 'assignments', 'assessments');

UPDATE role_permissions
SET actions = ARRAY(SELECT DISTINCT UNNEST(actions || ARRAY['create', 'edit'])),
    updated_at = NOW()
WHERE role = 'admin' AND module = 'training';

-- Where a student stopped in a lesson video.
CREATE TABLE IF NOT EXISTS video_positions (
  material_id      UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  participant_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position_seconds INT NOT NULL CHECK (position_seconds >= 0),
  duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (material_id, participant_id)
);
CREATE INDEX IF NOT EXISTS idx_video_positions_participant ON video_positions (participant_id);

-- Reminders already sent. A new due date gives a new reminder.
CREATE TABLE IF NOT EXISTS due_reminders (
  item_id        UUID NOT NULL,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('day', 'soon')),
  due_at         TIMESTAMPTZ NOT NULL,
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (item_id, participant_id, kind, due_at)
);
