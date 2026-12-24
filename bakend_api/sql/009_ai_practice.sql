-- Stage 5: AI practice and lesson helper.
-- Only adds five new tables. Safe to run more than once. Everything starts switched off.

CREATE TABLE IF NOT EXISTS ai_program_settings (
  program_id    UUID PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  enabled       BOOLEAN NOT NULL DEFAULT FALSE,
  allow_minors  BOOLEAN NOT NULL DEFAULT FALSE,
  daily_limit   INT NOT NULL DEFAULT 30 CHECK (daily_limit BETWEEN 1 AND 500),
  monthly_limit INT NOT NULL DEFAULT 3000 CHECK (monthly_limit BETWEEN 1 AND 1000000),
  updated_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS practice_scenarios (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  situation     TEXT NOT NULL,
  ai_role       TEXT NOT NULL,
  opening_line  TEXT NOT NULL,
  criteria_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_practice_scenarios_program ON practice_scenarios (program_id);

-- concern is set when a student may be in danger, so staff can follow up.
CREATE TABLE IF NOT EXISTS ai_conversations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id          UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL CHECK (kind IN ('practice', 'helper')),
  scenario_id         UUID REFERENCES practice_scenarios(id) ON DELETE SET NULL,
  lesson_id           UUID REFERENCES learning_materials(id) ON DELETE SET NULL,
  title               TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'finished')),
  feedback_json       JSONB,
  concern             BOOLEAN NOT NULL DEFAULT FALSE,
  concern_reviewed_at TIMESTAMPTZ,
  concern_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON ai_conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_concern ON ai_conversations (program_id) WHERE concern;

CREATE TABLE IF NOT EXISTS ai_messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('student', 'ai')),
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages (conversation_id, id);

-- One row per student, program and day. Used for the limits and to estimate cost.
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id    UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  day           DATE NOT NULL,
  messages      INT NOT NULL DEFAULT 0,
  input_tokens  BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, program_id, day)
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_program_day ON ai_usage (program_id, day);
