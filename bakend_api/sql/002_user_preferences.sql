-- Phase 11: Per-user notification & display preferences persistence.
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id                  UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  notification_preferences JSONB NOT NULL DEFAULT '{"Application":true,"Training":true,"Event":true,"System":true,"Message":true,"Finance":true}'::jsonb,
  compact_tables           BOOLEAN NOT NULL DEFAULT FALSE,
  reduced_motion           BOOLEAN NOT NULL DEFAULT FALSE,
  email_digest_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
