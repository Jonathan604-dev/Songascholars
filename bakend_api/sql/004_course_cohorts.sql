-- Link a cohort to the course (opportunity) it delivers. Previously a course
-- found its lessons through any cohort of the same program activity, so two
-- courses in one activity shared (and overwrote) each other's curriculum.
-- Unlinked cohorts keep the old activity-based fallback. Idempotent.
ALTER TABLE cohorts
  ADD COLUMN IF NOT EXISTS opportunity_id UUID REFERENCES opportunities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cohorts_opportunity_id ON cohorts (opportunity_id);
