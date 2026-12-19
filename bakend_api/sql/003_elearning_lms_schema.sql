-- 003: E-learning / course LMS schema.
-- Consolidates DDL that previously ran lazily at request time inside
-- learning.service.ts (ensureELearningSchema), programs.service.ts
-- (ensureCourseLmsColumns) and applications.service.ts (ensureUserPreferencesTable).
-- Every statement is idempotent so it is safe on databases where the runtime
-- code already created these objects.

-- ---------------------------------------------------------------------------
-- User preferences: theme mode (table itself created in 002)
-- ---------------------------------------------------------------------------
ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS theme_mode TEXT NOT NULL DEFAULT 'light';

-- ---------------------------------------------------------------------------
-- Course catalog metadata on opportunities
-- ---------------------------------------------------------------------------
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS publish_status   TEXT  NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS course_meta_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Course chapters (modules) per cohort
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_chapters (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id           UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT,
  cover_image_url     TEXT,
  learning_objectives TEXT[] NOT NULL DEFAULT '{}'::text[],
  chapter_order       INT NOT NULL DEFAULT 1,
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_chapters_cohort_order
  ON course_chapters (cohort_id, chapter_order, created_at);

-- ---------------------------------------------------------------------------
-- Lessons (learning_materials) extended for the LMS
-- ---------------------------------------------------------------------------
ALTER TABLE learning_materials
  ADD COLUMN IF NOT EXISTS chapter_id             UUID REFERENCES course_chapters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS module_name            TEXT NOT NULL DEFAULT 'Module 1',
  ADD COLUMN IF NOT EXISTS lesson_order           INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS description            TEXT,
  ADD COLUMN IF NOT EXISTS content_markdown       TEXT,
  ADD COLUMN IF NOT EXISTS video_thumbnail_url    TEXT,
  ADD COLUMN IF NOT EXISTS video_transcript       TEXT,
  ADD COLUMN IF NOT EXISTS video_captions_url     TEXT,
  ADD COLUMN IF NOT EXISTS practical_instructions TEXT,
  ADD COLUMN IF NOT EXISTS learning_objectives    TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS is_locked              BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS duration_minutes       INT;

-- ---------------------------------------------------------------------------
-- Lesson resources (attachments)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lesson_resources (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id      UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  media_id       UUID REFERENCES media_items(id) ON DELETE SET NULL,
  document_id    UUID REFERENCES uploaded_documents(id) ON DELETE SET NULL,
  file_name      TEXT NOT NULL,
  description    TEXT,
  file_type      TEXT NOT NULL,
  size_bytes     BIGINT NOT NULL DEFAULT 0,
  url            TEXT,
  allow_download BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lesson_resources_lesson
  ON lesson_resources (lesson_id, created_at);

-- ---------------------------------------------------------------------------
-- Quizzes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_quizzes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id      UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT,
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  passing_score  INT NOT NULL DEFAULT 70,
  created_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE course_quizzes
  ADD COLUMN IF NOT EXISTS chapter_id               UUID REFERENCES course_chapters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lesson_id                UUID REFERENCES learning_materials(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS instructions             TEXT,
  ADD COLUMN IF NOT EXISTS time_limit_minutes       INT,
  ADD COLUMN IF NOT EXISTS total_marks              NUMERIC(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_attempts             INT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS available_from           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS available_until          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS randomize_questions      BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS show_results_immediately BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allow_answer_review      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id        UUID NOT NULL REFERENCES course_quizzes(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answers_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  score          INT NOT NULL DEFAULT 0,
  max_score      INT NOT NULL DEFAULT 0,
  passed         BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE quiz_attempts
  ADD COLUMN IF NOT EXISTS attempt_number INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS percentage     INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grading_status TEXT NOT NULL DEFAULT 'auto_graded',
  ADD COLUMN IF NOT EXISTS graded_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS graded_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS feedback       TEXT;

-- ---------------------------------------------------------------------------
-- Assignments & submissions extended for the LMS
-- ---------------------------------------------------------------------------
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS chapter_id         UUID REFERENCES course_chapters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lesson_id          UUID REFERENCES learning_materials(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS instructions       TEXT,
  ADD COLUMN IF NOT EXISTS assignment_type    TEXT NOT NULL DEFAULT 'written',
  ADD COLUMN IF NOT EXISTS passing_score      INT NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS submission_format  TEXT NOT NULL DEFAULT 'text_or_file',
  ADD COLUMN IF NOT EXISTS allowed_file_types TEXT[] NOT NULL DEFAULT ARRAY['pdf','docx','pptx','zip','png','jpg']::text[],
  ADD COLUMN IF NOT EXISTS max_file_size_mb   INT NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS starter_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS max_attempts       INT NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS late_policy        TEXT NOT NULL DEFAULT 'allow_with_flag',
  ADD COLUMN IF NOT EXISTS rubric_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS resource_url       TEXT;

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS attempt_number       INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_late              BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS feedback_document_id UUID REFERENCES uploaded_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rubric_scores_json   JSONB NOT NULL DEFAULT '{}'::jsonb;

-- New enum values are not used inside this migration, so adding them within
-- the runner's transaction is allowed (PostgreSQL 12+).
ALTER TYPE submission_status ADD VALUE IF NOT EXISTS 'under_review';
ALTER TYPE submission_status ADD VALUE IF NOT EXISTS 'returned_for_revision';

-- ---------------------------------------------------------------------------
-- Learner bookmarks & notes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lesson_bookmarks (
  material_id    UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (material_id, participant_id)
);

CREATE TABLE IF NOT EXISTS lesson_notes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id    UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content        TEXT NOT NULL DEFAULT '',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (material_id, participant_id)
);
