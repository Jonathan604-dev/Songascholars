-- Columns that exist in the live database (added by migrations that were never
-- committed: 002_course_lessons_and_cover, 004_events_cover_image,
-- 005_user_avatar_url, ...) and are used by the application code. Recreating
-- them here lets a fresh database match production. Idempotent: no-op on live.
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS cover_image_url TEXT;
ALTER TABLE events        ADD COLUMN IF NOT EXISTS cover_image_url TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url      TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS field_of_study  TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS skills          TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS interests       TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS learning_goals  TEXT;
