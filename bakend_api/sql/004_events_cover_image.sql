-- Migration 004: Add direct cover_image_url to events table for flyer/cover imagery
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT;
