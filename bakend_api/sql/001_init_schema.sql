-- Phase 1: Songa Scholars Foundation — Neon PostgreSQL Schema & Safeguarding Constraints
-- Pure PostgreSQL DDL (parameterized `pg` driver, no ORM).
-- Covers all 45 relational tables, enums, foreign keys, indexes, and CHECK constraints.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUMS (idempotent creation)
-- ============================================================================

DO $$ BEGIN CREATE TYPE role_key AS ENUM (
  'applicant', 'participant', 'mentor', 'coordinator', 'manager',
  'content_editor', 'finance', 'admin', 'super_admin'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE user_status AS ENUM (
  'active', 'pending_verification', 'deactivated'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE permission_module AS ENUM (
  'programs', 'opportunities', 'applications', 'participants', 'training',
  'attendance', 'materials', 'assignments', 'assessments', 'certificates',
  'events', 'content', 'media', 'newsletter', 'messages', 'finance',
  'budgets', 'shop', 'reports', 'users', 'roles', 'staff', 'settings', 'audit'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE permission_scope AS ENUM (
  'own', 'assigned', 'all'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE assignment_role AS ENUM (
  'manager', 'coordinator', 'mentor'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE program_status AS ENUM (
  'active', 'paused', 'archived'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE activity_status AS ENUM (
  'active', 'planned', 'completed'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE activity_type AS ENUM (
  'bootcamp', 'school_sessions', 'course', 'training', 'social_enterprise'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE cohort_status AS ENUM (
  'upcoming', 'in_progress', 'completed'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE gender_focus AS ENUM (
  'all', 'female'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE delivery_mode AS ENUM (
  'in_person', 'online', 'hybrid'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE opportunity_status AS ENUM (
  'draft', 'open', 'closing_soon', 'closed', 'coming_soon'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE application_status AS ENUM (
  'draft', 'submitted', 'under_review', 'information_required',
  'accepted', 'waitlisted', 'rejected', 'enrolled', 'withdrawn'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE application_recommendation AS ENUM (
  'accept', 'reject', 'waitlist'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE upload_status AS ENUM (
  'pending', 'uploaded', 'verified', 'rejected'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE enrollment_status AS ENUM (
  'active', 'completed', 'withdrawn'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE training_session_status AS ENUM (
  'scheduled', 'completed', 'cancelled', 'rescheduled'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE attendance_status AS ENUM (
  'present', 'absent', 'late', 'excused'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE submission_status AS ENUM (
  'not_started', 'submitted', 'late', 'graded'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE certificate_status AS ENUM (
  'pending', 'approved', 'issued'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE announcement_audience AS ENUM (
  'all_participants', 'cohort', 'staff'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE event_mode AS ENUM (
  'in_person', 'online'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE event_status AS ENUM (
  'upcoming', 'past', 'cancelled'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE article_status AS ENUM (
  'draft', 'scheduled', 'published', 'archived'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE testimonial_status AS ENUM (
  'pending', 'approved', 'hidden'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE media_source AS ENUM (
  'stock', 'songa'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE contact_topic AS ENUM (
  'General', 'Programs', 'Partnership', 'Volunteering',
  'Media', 'Stories', 'Scrunchies Order', 'Support'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE contact_message_status AS ENUM (
  'new', 'in_progress', 'replied', 'closed'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE newsletter_status AS ENUM (
  'subscribed', 'unsubscribed'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE transaction_type AS ENUM (
  'income', 'expense'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE approval_status AS ENUM (
  'pending', 'approved'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE product_status AS ENUM (
  'available', 'out_of_stock'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE sale_channel AS ENUM (
  'Event', 'Direct', 'Online enquiry'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE evaluation_status AS ENUM (
  'draft', 'final'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE audit_status AS ENUM (
  'success', 'failed'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 1. IDENTITY, AUTH & SECURITY TABLES (7)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name            VARCHAR(120) NOT NULL,
  last_name             VARCHAR(120) NOT NULL,
  email                 VARCHAR(255) NOT NULL UNIQUE,
  phone                 VARCHAR(40),
  country               VARCHAR(100) NOT NULL DEFAULT 'Rwanda',
  date_of_birth         DATE,
  role                  role_key NOT NULL DEFAULT 'applicant',
  status                user_status NOT NULL DEFAULT 'pending_verification',
  password_hash         TEXT NOT NULL,
  avatar_media_id       UUID,
  education_level       VARCHAR(120),
  school_or_institution VARCHAR(200),
  bio                   TEXT,
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until          TIMESTAMPTZ,
  last_login_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_lowercase_email CHECK (email = lower(email))
);

CREATE TABLE IF NOT EXISTS media_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name   VARCHAR(255) NOT NULL,
  s3_bucket   VARCHAR(120) NOT NULL,
  s3_key      VARCHAR(512) NOT NULL UNIQUE,
  url         TEXT NOT NULL,
  alt         VARCHAR(500) NOT NULL,
  category    VARCHAR(80) NOT NULL,
  size_bytes  INT NOT NULL,
  mime_type   VARCHAR(120) NOT NULL,
  source      media_source NOT NULL DEFAULT 'songa',
  attribution VARCHAR(255),
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_media_items_alt_min_length CHECK (char_length(btrim(alt)) >= 3)
);

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS fk_users_avatar_media;
ALTER TABLE users
  ADD CONSTRAINT fk_users_avatar_media
  FOREIGN KEY (avatar_media_id) REFERENCES media_items(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS guardian_consents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guardian_name  VARCHAR(200) NOT NULL,
  relationship   VARCHAR(100) NOT NULL,
  guardian_phone VARCHAR(40) NOT NULL,
  guardian_email VARCHAR(255),
  consent_given  BOOLEAN NOT NULL DEFAULT FALSE,
  consent_date   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(128) NOT NULL UNIQUE,
  family_id   UUID NOT NULL,
  ip_address  VARCHAR(64),
  user_agent  TEXT,
  remember_me BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role       role_key NOT NULL,
  module     permission_module NOT NULL,
  actions    TEXT[] NOT NULL DEFAULT '{}',
  scope      permission_scope NOT NULL DEFAULT 'own',
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (role, module)
);

-- ============================================================================
-- 2. PROGRAMS, ACTIVITIES, COHORTS & OPPORTUNITIES (7 including staff assignments)
-- ============================================================================

CREATE TABLE IF NOT EXISTS programs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        VARCHAR(120) NOT NULL UNIQUE,
  name        VARCHAR(200) NOT NULL,
  short_name  VARCHAR(120) NOT NULL,
  audience    VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  mission     TEXT NOT NULL,
  status      program_status NOT NULL DEFAULT 'active',
  manager_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS program_staff_assignments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id      UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  assignment_role assignment_role NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, program_id, assignment_role)
);

CREATE TABLE IF NOT EXISTS program_activities (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id   UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  name         VARCHAR(200) NOT NULL,
  description  TEXT NOT NULL,
  status       activity_status NOT NULL DEFAULT 'active',
  planned_year INT,
  type         activity_type NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, name)
);

CREATE TABLE IF NOT EXISTS cohorts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES program_activities(id) ON DELETE CASCADE,
  name        VARCHAR(200) NOT NULL,
  start_date  TIMESTAMPTZ NOT NULL,
  end_date    TIMESTAMPTZ NOT NULL,
  location    VARCHAR(200) NOT NULL,
  capacity    INT NOT NULL,
  status      cohort_status NOT NULL DEFAULT 'upcoming',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_cohorts_positive_capacity CHECK (capacity > 0)
);

CREATE TABLE IF NOT EXISTS cohort_mentors (
  cohort_id   UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  mentor_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (cohort_id, mentor_id)
);

CREATE TABLE IF NOT EXISTS opportunities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           VARCHAR(180) NOT NULL UNIQUE,
  title          VARCHAR(240) NOT NULL,
  program_id     UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  activity_id    UUID NOT NULL REFERENCES program_activities(id) ON DELETE CASCADE,
  category       VARCHAR(80) NOT NULL,
  summary        TEXT NOT NULL,
  description    TEXT NOT NULL,
  eligibility    JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits       JSONB NOT NULL DEFAULT '[]'::jsonb,
  requirements   JSONB NOT NULL DEFAULT '[]'::jsonb,
  age_min        INT NOT NULL DEFAULT 15,
  age_max        INT NOT NULL DEFAULT 35,
  gender_focus   gender_focus NOT NULL DEFAULT 'all',
  location       VARCHAR(200) NOT NULL,
  mode           delivery_mode NOT NULL DEFAULT 'in_person',
  opens_at       TIMESTAMPTZ NOT NULL,
  deadline       TIMESTAMPTZ NOT NULL,
  start_date     TIMESTAMPTZ,
  status         opportunity_status NOT NULL DEFAULT 'draft',
  cover_media_id UUID REFERENCES media_items(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_opportunities_age_bounds CHECK (age_min >= 15 AND age_max <= 35 AND age_min <= age_max)
);

CREATE TABLE IF NOT EXISTS opportunity_waitlist (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  email          VARCHAR(255) NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (opportunity_id, email)
);

-- ============================================================================
-- 3. APPLICATIONS & REVIEW WORKFLOW (4)
-- ============================================================================

CREATE TABLE IF NOT EXISTS applications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference            VARCHAR(40) NOT NULL UNIQUE,
  applicant_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opportunity_id       UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  program_id           UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  status               application_status NOT NULL DEFAULT 'draft',
  current_step         INT NOT NULL DEFAULT 1,
  personal_info        JSONB NOT NULL DEFAULT '{}'::jsonb,
  education_info       JSONB NOT NULL DEFAULT '{}'::jsonb,
  motivation           JSONB NOT NULL DEFAULT '{}'::jsonb,
  experience_info      JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommendation       application_recommendation,
  declaration_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_review_notes (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id       UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  author_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role          role_key NOT NULL,
  note                 TEXT NOT NULL,
  visible_to_applicant BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_status_history (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  changed_by_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_status    application_status,
  to_status      application_status NOT NULL,
  note           TEXT,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. LEARNING DELIVERY (12)
-- ============================================================================

CREATE TABLE IF NOT EXISTS enrollments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id        UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  status           enrollment_status NOT NULL DEFAULT 'active',
  progress_percent INT NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_id, cohort_id),
  CONSTRAINT chk_enrollments_progress_bounds CHECK (progress_percent >= 0 AND progress_percent <= 100)
);

CREATE TABLE IF NOT EXISTS training_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id         UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title             VARCHAR(240) NOT NULL,
  date              DATE NOT NULL,
  start_time        VARCHAR(16) NOT NULL,
  end_time          VARCHAR(16) NOT NULL,
  location          VARCHAR(200),
  meeting_link      TEXT,
  trainer_id        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status            training_session_status NOT NULL DEFAULT 'scheduled',
  reschedule_reason TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status         attendance_status NOT NULL DEFAULT 'present',
  note           TEXT,
  marked_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, participant_id)
);

CREATE TABLE IF NOT EXISTS learning_materials (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title     VARCHAR(240) NOT NULL,
  type      VARCHAR(40) NOT NULL,
  category  VARCHAR(80) NOT NULL,
  url       TEXT,
  media_id  UUID REFERENCES media_items(id) ON DELETE SET NULL,
  added_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  added_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS material_completions (
  material_id    UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (material_id, participant_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id   UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title       VARCHAR(240) NOT NULL,
  description TEXT NOT NULL,
  due_date    TIMESTAMPTZ NOT NULL,
  max_score   INT NOT NULL DEFAULT 100,
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id  UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status         submission_status NOT NULL DEFAULT 'not_started',
  submitted_at   TIMESTAMPTZ,
  text_response  TEXT,
  score          INT,
  feedback       TEXT,
  graded_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  graded_at      TIMESTAMPTZ,
  UNIQUE (assignment_id, participant_id)
);

CREATE TABLE IF NOT EXISTS assessments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id      UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  evaluator_id   UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  date           DATE NOT NULL,
  scores         JSONB NOT NULL,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS certificates (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id         UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  title             VARCHAR(240) NOT NULL,
  issued_at         TIMESTAMPTZ,
  status            certificate_status NOT NULL DEFAULT 'pending',
  verification_code VARCHAR(80) UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS announcements (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id   UUID REFERENCES programs(id) ON DELETE SET NULL,
  cohort_id    UUID REFERENCES cohorts(id) ON DELETE SET NULL,
  title        VARCHAR(240) NOT NULL,
  body         TEXT NOT NULL,
  author_id    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  audience     announcement_audience NOT NULL DEFAULT 'cohort',
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS session_feedback (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id      UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  session_id     UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  rating         INT NOT NULL,
  went_well      TEXT NOT NULL,
  could_improve  TEXT NOT NULL,
  anonymous      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_session_feedback_rating_bounds CHECK (rating >= 1 AND rating <= 5)
);

CREATE TABLE IF NOT EXISTS direct_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject      VARCHAR(240) NOT NULL,
  body         TEXT NOT NULL,
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. PUBLIC CMS, EVENTS, NEWS, TESTIMONIALS & OUTREACH (7 + media_items above)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public_site_content (
  id             VARCHAR(40) PRIMARY KEY DEFAULT 'default',
  content_json   JSONB NOT NULL,
  last_edited_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           VARCHAR(180) NOT NULL UNIQUE,
  title          VARCHAR(240) NOT NULL,
  category       VARCHAR(80) NOT NULL,
  description    TEXT NOT NULL,
  date           DATE NOT NULL,
  start_time     VARCHAR(16) NOT NULL,
  end_time       VARCHAR(16) NOT NULL,
  location       VARCHAR(200) NOT NULL,
  mode           event_mode NOT NULL DEFAULT 'in_person',
  capacity       INT,
  status         event_status NOT NULL DEFAULT 'upcoming',
  program_id     UUID REFERENCES programs(id) ON DELETE SET NULL,
  cover_media_id UUID REFERENCES media_items(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  name       VARCHAR(200) NOT NULL,
  email      VARCHAR(255) NOT NULL,
  phone      VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, email)
);

CREATE TABLE IF NOT EXISTS articles (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                VARCHAR(180) NOT NULL UNIQUE,
  title               VARCHAR(240) NOT NULL,
  excerpt             TEXT NOT NULL,
  body                TEXT NOT NULL,
  category            VARCHAR(80) NOT NULL,
  cover_media_id      UUID REFERENCES media_items(id) ON DELETE SET NULL,
  author_id           UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  author_public_title VARCHAR(160),
  status              article_status NOT NULL DEFAULT 'draft',
  publish_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS testimonials (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_name      VARCHAR(200) NOT NULL,
  role             VARCHAR(160),
  quote            TEXT NOT NULL,
  program_id       UUID REFERENCES programs(id) ON DELETE SET NULL,
  consent_recorded BOOLEAN NOT NULL DEFAULT FALSE,
  verified         BOOLEAN NOT NULL DEFAULT FALSE,
  is_minor         BOOLEAN NOT NULL DEFAULT FALSE,
  status           testimonial_status NOT NULL DEFAULT 'pending',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_testimonials_safeguarding
    CHECK (NOT (status = 'approved' AND (is_minor = true OR consent_recorded = false OR verified = false)))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           VARCHAR(200) NOT NULL,
  email          VARCHAR(255) NOT NULL,
  phone          VARCHAR(40),
  subject        VARCHAR(240) NOT NULL,
  message        TEXT NOT NULL,
  topic          contact_topic NOT NULL DEFAULT 'General',
  status         contact_message_status NOT NULL DEFAULT 'new',
  assigned_to    UUID REFERENCES users(id) ON DELETE SET NULL,
  internal_notes TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               VARCHAR(255) NOT NULL UNIQUE,
  status              newsletter_status NOT NULL DEFAULT 'subscribed',
  consent_recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unsubscribed_at     TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. FINANCE, BUDGETS, SCRUNCHIES ENTERPRISE & GOVERNANCE (8 + uploaded_documents)
-- ============================================================================

CREATE TABLE IF NOT EXISTS transactions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            transaction_type NOT NULL,
  category        VARCHAR(120) NOT NULL,
  amount_rwf      BIGINT NOT NULL,
  date            DATE NOT NULL,
  program_id      UUID REFERENCES programs(id) ON DELETE SET NULL,
  reference       VARCHAR(80) NOT NULL UNIQUE,
  payee_or_source VARCHAR(200),
  approval_status approval_status NOT NULL DEFAULT 'pending',
  description     TEXT NOT NULL,
  recorded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_transactions_positive_amount CHECK (amount_rwf > 0)
);

CREATE TABLE IF NOT EXISTS uploaded_documents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  submission_id  UUID REFERENCES submissions(id) ON DELETE SET NULL,
  s3_bucket      VARCHAR(120) NOT NULL,
  s3_key         VARCHAR(512) NOT NULL UNIQUE,
  file_name      VARCHAR(255) NOT NULL,
  size_bytes     INT NOT NULL,
  mime_type      VARCHAR(120) NOT NULL,
  category       VARCHAR(80) NOT NULL,
  upload_status  upload_status NOT NULL DEFAULT 'pending',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budgets (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  year          INT NOT NULL,
  allocated_rwf BIGINT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, year),
  CONSTRAINT chk_budgets_non_negative CHECK (allocated_rwf >= 0)
);

CREATE TABLE IF NOT EXISTS products (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(200) NOT NULL,
  colour     VARCHAR(100) NOT NULL,
  price_rwf  INT NOT NULL,
  stock      INT NOT NULL DEFAULT 0,
  status     product_status NOT NULL DEFAULT 'available',
  media_id   UUID REFERENCES media_items(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_products_positive_price CHECK (price_rwf > 0),
  CONSTRAINT chk_products_non_negative_stock CHECK (stock >= 0)
);

CREATE TABLE IF NOT EXISTS sales (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id     UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity       INT NOT NULL,
  unit_price_rwf INT NOT NULL,
  date           DATE NOT NULL,
  channel        sale_channel NOT NULL DEFAULT 'Direct',
  recorded_by    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sales_positive_values CHECK (quantity > 0 AND unit_price_rwf > 0)
);

CREATE TABLE IF NOT EXISTS program_evaluations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id        UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  activity_id       UUID REFERENCES program_activities(id) ON DELETE SET NULL,
  objectives        JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  indicators        JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes             TEXT,
  recommendations   TEXT,
  status            evaluation_status NOT NULL DEFAULT 'draft',
  updated_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(240) NOT NULL,
  body       TEXT NOT NULL,
  category   VARCHAR(60) NOT NULL,
  read_at    TIMESTAMPTZ,
  link       VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(120) NOT NULL,
  module      VARCHAR(80) NOT NULL,
  target_id   VARCHAR(120),
  ip_address  VARCHAR(64),
  user_agent  TEXT,
  description TEXT NOT NULL,
  status      audit_status NOT NULL DEFAULT 'success',
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  id                                    VARCHAR(40) PRIMARY KEY DEFAULT 'default',
  organization_contact_email            VARCHAR(255) NOT NULL DEFAULT 'songascholars@gmail.com',
  coordinators_can_approve_applications BOOLEAN NOT NULL DEFAULT FALSE,
  default_page_size                     INT NOT NULL DEFAULT 20,
  application_reminder_days             INT NOT NULL DEFAULT 7,
  password_min_length                   INT NOT NULL DEFAULT 10,
  session_length_days                   INT NOT NULL DEFAULT 30,
  lockout_attempts                      INT NOT NULL DEFAULT 5,
  updated_by                            UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at                            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES (foreign keys, slugs, emails, statuses, created_at, composite lookups)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_user_id ON guardian_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_family_id ON user_sessions(family_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions(role);
CREATE INDEX IF NOT EXISTS idx_program_staff_assignments_user_id ON program_staff_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_program_staff_assignments_program_id ON program_staff_assignments(program_id);
CREATE INDEX IF NOT EXISTS idx_programs_slug ON programs(slug);
CREATE INDEX IF NOT EXISTS idx_programs_status ON programs(status);
CREATE INDEX IF NOT EXISTS idx_program_activities_program_id ON program_activities(program_id);
CREATE INDEX IF NOT EXISTS idx_cohorts_activity_id ON cohorts(activity_id);
CREATE INDEX IF NOT EXISTS idx_cohort_mentors_mentor_id ON cohort_mentors(mentor_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_slug ON opportunities(slug);
CREATE INDEX IF NOT EXISTS idx_opportunities_program_id ON opportunities(program_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_status ON opportunities(status);
CREATE INDEX IF NOT EXISTS idx_opportunities_created_at ON opportunities(created_at);
CREATE INDEX IF NOT EXISTS idx_opportunity_waitlist_opportunity_id ON opportunity_waitlist(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_applications_applicant_id ON applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_applications_opportunity_id ON applications(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_applications_program_status ON applications(program_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON applications(created_at);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_owner_id ON uploaded_documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_application_id ON uploaded_documents(application_id);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_transaction_id ON uploaded_documents(transaction_id);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_submission_id ON uploaded_documents(submission_id);
CREATE INDEX IF NOT EXISTS idx_application_review_notes_application_id ON application_review_notes(application_id);
CREATE INDEX IF NOT EXISTS idx_application_status_history_application_id ON application_status_history(application_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_participant_id ON enrollments(participant_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_cohort_id ON enrollments(cohort_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_cohort_id ON training_sessions(cohort_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_trainer_id ON training_sessions(trainer_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_session_id ON attendance_records(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_participant_id ON attendance_records(participant_id);
CREATE INDEX IF NOT EXISTS idx_learning_materials_cohort_id ON learning_materials(cohort_id);
CREATE INDEX IF NOT EXISTS idx_material_completions_participant_id ON material_completions(participant_id);
CREATE INDEX IF NOT EXISTS idx_assignments_cohort_id ON assignments(cohort_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_participant_id ON submissions(participant_id);
CREATE INDEX IF NOT EXISTS idx_assessments_participant_id ON assessments(participant_id);
CREATE INDEX IF NOT EXISTS idx_assessments_cohort_id ON assessments(cohort_id);
CREATE INDEX IF NOT EXISTS idx_certificates_participant_id ON certificates(participant_id);
CREATE INDEX IF NOT EXISTS idx_certificates_cohort_id ON certificates(cohort_id);
CREATE INDEX IF NOT EXISTS idx_announcements_program_id ON announcements(program_id);
CREATE INDEX IF NOT EXISTS idx_announcements_cohort_id ON announcements(cohort_id);
CREATE INDEX IF NOT EXISTS idx_session_feedback_cohort_id ON session_feedback(cohort_id);
CREATE INDEX IF NOT EXISTS idx_session_feedback_session_id ON session_feedback(session_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_sender_id ON direct_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_recipient_read ON direct_messages(recipient_id, read_at);
CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_event_registrations_event_id ON event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_articles_slug ON articles(slug);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status);
CREATE INDEX IF NOT EXISTS idx_testimonials_status ON testimonials(status);
CREATE INDEX IF NOT EXISTS idx_media_items_uploaded_by ON media_items(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON contact_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_status ON newsletter_subscribers(status);
CREATE INDEX IF NOT EXISTS idx_transactions_program_id ON transactions(program_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_budgets_program_id ON budgets(program_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_sales_product_id ON sales(product_id);
CREATE INDEX IF NOT EXISTS idx_program_evaluations_program_id ON program_evaluations(program_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
