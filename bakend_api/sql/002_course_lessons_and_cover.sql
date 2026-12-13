-- Migration 002: Add direct cover_image_url and structured online study lessons to opportunities (courses)
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS lessons JSONB NOT NULL DEFAULT '[]'::jsonb;
