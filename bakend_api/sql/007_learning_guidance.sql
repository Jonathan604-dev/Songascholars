-- Stage 3: learning paths, question bank and starting test.
-- Only adds five new tables. Safe to run more than once.

-- A path is a list of courses in the order students should take them.
CREATE TABLE IF NOT EXISTS learning_paths (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id  UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_learning_paths_program ON learning_paths (program_id);

CREATE TABLE IF NOT EXISTS learning_path_courses (
  path_id        UUID NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  position       INT  NOT NULL,
  PRIMARY KEY (path_id, opportunity_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_path_courses_course
  ON learning_path_courses (opportunity_id);

-- Reusable quiz questions. A quiz keeps its own copy, so editing or deleting a
-- question here never changes a quiz that already uses it.
CREATE TABLE IF NOT EXISTS question_bank (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  topic         TEXT NOT NULL,
  question_json JSONB NOT NULL,
  created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_question_bank_program ON question_bank (program_id, topic);

-- One starting test per program. The two scores decide the suggested level.
CREATE TABLE IF NOT EXISTS placement_tests (
  program_id        UUID PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  title             TEXT NOT NULL,
  is_active         BOOLEAN NOT NULL DEFAULT FALSE,
  intermediate_from INT NOT NULL DEFAULT 40,
  advanced_from     INT NOT NULL DEFAULT 75,
  questions_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (intermediate_from BETWEEN 1 AND 99
         AND advanced_from BETWEEN 2 AND 100
         AND intermediate_from < advanced_from)
);

-- The latest result per student and program.
CREATE TABLE IF NOT EXISTS placement_results (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  percent    INT  NOT NULL CHECK (percent BETWEEN 0 AND 100),
  level      TEXT NOT NULL CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  taken_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, program_id)
);
CREATE INDEX IF NOT EXISTS idx_placement_results_program ON placement_results (program_id);
