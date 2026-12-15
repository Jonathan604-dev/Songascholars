# MASTER DEVELOPMENT PROMPT: MY COURSES & ADMIN COURSE MANAGEMENT SYSTEM (LMS)
# SONGA SCHOLARS FOUNDATION — VERIFIED FULL-STACK EDITION

> **How to use this prompt:** Copy this entire file at once, OR run it **Phase by Phase (Phase 1 -> Phase 12)**. Every section is verified against the real `d:\WEBSITE INF\Songa-Academy` repository (`public/` Next.js 16 + TypeScript + Tailwind + Zustand + Socket.IO, and `bakend_api/` Express 5 + pure `pg` + Zod + Neon PostgreSQL + Neon S3 + Socket.IO).

---

## 0. STRICT PROJECT RULES & SYSTEM CONSTRAINTS

Act as a senior UI/UX designer, full-stack TypeScript architect, and PostgreSQL engineer working inside `d:\WEBSITE INF\Songa-Academy`.

1. **100% Live Neon PostgreSQL & Neon S3 — ZERO Mock/Demo Data & ZERO Prisma:**
   - Backend is `bakend_api/` (`http://localhost:4000/api/v1`) using Express 5, TypeScript, pure `pg` (NO Prisma anywhere), Zod validation, Neon PostgreSQL, Neon S3 presigned uploads, and Socket.IO.
   - Frontend is `public/` (`http://localhost:3000`) with `NEXT_PUBLIC_DEMO_MODE=false`.
   - Never use mock data, localStorage-only persistence, simulated file uploads, or "Reset Demo Data" buttons. All courses, chapters, lessons, videos, downloadable materials, quizzes, assignments, submissions, grades, notes, bookmarks, analytics, and certificates MUST persist in Neon PostgreSQL + Neon S3.
2. **Strict Multi-Portal Isolation:**
   - **Songa Girls Initiative Admin Portal** (`/girls-initiative/programs` — sidebar label: **Courses**) can ONLY create, edit, publish, and view analytics for courses belonging to **Songa Girls Initiative**.
   - **Songa Leadership Academy Admin Portal** (`/leadership-academy/programs` — sidebar label: **Courses**) can ONLY create, edit, publish, and view analytics for courses belonging to **Songa Leadership Academy**.
   - **Applicant / Participant E-Learning Portal** (`/applicant/*` — unified single-account model supporting both `applicant` and `participant` states) displays published courses in **Browse Courses** (`/applicant/courses`) and unlocked enrolled courses in **My Courses** (`/applicant/my-courses`) and **Course Classroom** (`/applicant/my-courses/[cohortId]`).
   - Enforce strict backend `WHERE program_id = ANY($1::uuid[])` for coordinators and `assertCohortAccess` (anti-IDOR) for learners.
3. **Strict Brand Design System & UX Rules:**
   - **Original Logo:** `/logo/Songa Scholars Foundation Logo.png` (`brandConfig.logos.officialPng`).
   - **Solid Brand Colors Only (ZERO CSS gradients):**
     - Deep Navy: `#14265B` (sidebar, headings, dark buttons)
     - Burnt Orange: `#EF863E` / `#C26227` (primary CTAs, active highlights)
     - Surface White: `#FFFFFF`, Canvas: `#F5F6FA`, Borders: `#E5E7EB`, Muted Text: `#64748B`
     - Semantic: Success `#047857`, Warning `#B45309`, Danger `#B91C1C`, Info `#1D4ED8`
   - **Icons Only:** Use `lucide-react` icons — **ZERO emojis anywhere**.
   - **Counting Statistics:** Use **counting-number KPI cards** and **SVG circular progress donut rings** (NO bar charts).
   - **Silent Real-Time Sync & High Speed:** Socket.IO (`cache:invalidate`, `learning:updated`, `notification:new`) runs silently in the background with IndexedDB SWR + weak `ETag` (`304`) caching and **Skeleton loaders**. Do **NOT** render `"Live · Real-time"` pills or manual `"Refresh"` buttons in the UI.
   - **Full Light Mode & Dark Mode (`html.dark`):** Every page, card, editor, modal, and input must work cleanly in both Light Mode and Dark Mode.
4. **Exact Repository Paths (NO `src/` folder in `public/`):**
   - Admin Course Management: `public/app/(dashboard)/coordinator/programs/*` (re-exported by `/girls-initiative/programs` and `/leadership-academy/programs`).
   - Learner E-Learning: `public/app/(dashboard)/applicant/{courses,my-courses,learning-path,assignments,sessions,attendance,certificates,announcements,messages}/*`.
   - Backend: `bakend_api/src/{routes,controllers,services,validators}/*`.

---

## 1. PROJECT OBJECTIVE

Build a complete, end-to-end **Course Authoring, Publishing & E-Learning Management System (LMS)** for **Songa Scholars Foundation** (Kigali, Rwanda — *Preparation Before Opportunity.*).

Program Admins (`Songa Girls Initiative` and `Songa Leadership Academy`) must be able to build a complete course from start to finish:
- Course metadata, cover flyer, settings, and completion rules.
- Unlimited ordered **Chapters / Modules** (create, edit, delete, drag-and-drop reorder).
- Unlimited ordered **Lessons** inside each chapter (Video, Text/Reading, PDF/Document, Presentation/Slides, Practical Exercise, External Resource, Mixed Content).
- **Video Upload & Streaming** (Neon S3 presigned upload for MP4/WebM + YouTube/Vimeo external URLs, thumbnails, duration, captions/transcripts, pre-publish preview).
- **Downloadable Learning Resources** (PDF, DOCX, PPTX, images, code, ZIP stored in Neon S3 with download permissions).
- **Quiz & Examination Builder** (6 question types, marks, explanations, timer, attempts, randomization, auto-grading + manual short-answer grading).
- **Assignment Management System** (rubrics, late policy, allowed file types, Neon S3 student submissions, assessor grading, feedback attachments, resubmission requests).
- **Course Structure Preview & Publishing Workflow** (`Draft` -> `Under Review` -> `Published` -> `Unpublished` -> `Archived`), preserving existing learner progress when editing a published course.
- **Course-Level Analytics** (enrollment, active, completed, not started, average completion %, quiz scores, assignment submission rates).

Learners (`Applicant / Participant` unified account) automatically receive published course content inside **Browse Courses**, **My Courses**, **Interactive 3-Column Learning Classroom**, **Assessments**, **Learning Path**, and **Certificates** — with zero hardcoded chapters, lessons, quizzes, or assignments.

---

## 2. RELATIONAL DATABASE SCHEMA (NEON POSTGRESQL, PURE `pg` — ZERO PRISMA)

All tables MUST be normalized and auto-ensured via idempotent SQL migrations (`CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`):

1. **`cohorts` & `opportunities` (Course Master & Settings):**
   - Link courses cleanly to `programs(id)` and `program_activities(id)`.
   - Extended course metadata columns: `subtitle TEXT`, `level TEXT DEFAULT 'beginner'`, `language TEXT DEFAULT 'English'`, `estimated_hours INT DEFAULT 0`, `instructor_id UUID REFERENCES users(id)`, `tags TEXT[] DEFAULT '{}'`, `prerequisites TEXT[] DEFAULT '{}'`, `learning_objectives TEXT[] DEFAULT '{}'`, `skills TEXT[] DEFAULT '{}'`, `target_audience TEXT`, `is_free BOOLEAN DEFAULT TRUE`, `price_amount NUMERIC(12,2) DEFAULT 0`, `access_duration_days INT`, `certificate_enabled BOOLEAN DEFAULT TRUE`, `allow_downloads BOOLEAN DEFAULT TRUE`, `allow_quiz_retakes BOOLEAN DEFAULT TRUE`, `publish_status TEXT DEFAULT 'draft'` (`draft | under_review | published | unpublished | archived`), `completion_rules_json JSONB DEFAULT '{"requireAllLessons":true,"requireQuizzes":true,"requireAssignments":true,"minOverallScore":70}'::jsonb`.
2. **`course_chapters`:**
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE`, `title TEXT NOT NULL`, `description TEXT`, `cover_media_id UUID REFERENCES media_items(id)`, `learning_objectives TEXT[] DEFAULT '{}'`, `chapter_order INT NOT NULL DEFAULT 1`, `created_at TIMESTAMPTZ DEFAULT NOW()`, `updated_at TIMESTAMPTZ DEFAULT NOW()`.
3. **`learning_materials` (Lessons inside Chapters):**
   - `id`, `cohort_id`, `chapter_id UUID REFERENCES course_chapters(id) ON DELETE SET NULL`, `module_name TEXT DEFAULT 'Chapter 1'`, `lesson_order INT DEFAULT 1`, `title`, `description`, `type` (`video | text | pdf | slides | practical | link | mixed`), `content_markdown TEXT`, `url`, `media_id`, `video_thumbnail_url TEXT`, `video_transcript TEXT`, `video_captions_url TEXT`, `duration_minutes INT`, `practical_instructions TEXT`, `is_locked BOOLEAN DEFAULT FALSE`, `added_by`, `added_at`.
4. **`lesson_resources` (Downloadable Materials per Lesson):**
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `lesson_id UUID NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE`, `media_id UUID REFERENCES media_items(id)`, `file_name TEXT NOT NULL`, `description TEXT`, `file_type TEXT NOT NULL`, `size_bytes BIGINT NOT NULL DEFAULT 0`, `url TEXT`, `allow_download BOOLEAN DEFAULT TRUE`, `uploaded_by UUID REFERENCES users(id)`, `created_at TIMESTAMPTZ DEFAULT NOW()`.
5. **`material_completions`, `lesson_bookmarks`, `lesson_notes`:**
   - Individual per-learner completion timestamps, bookmarks, and personal notes per lesson.
6. **`course_quizzes` & `quiz_attempts`:**
   - `course_quizzes`: `id`, `cohort_id`, `chapter_id`, `lesson_id`, `title`, `description`, `instructions`, `time_limit_minutes`, `total_marks`, `passing_score`, `max_attempts`, `available_from`, `available_until`, `randomize_questions BOOLEAN`, `show_results_immediately BOOLEAN`, `allow_answer_review BOOLEAN`, `questions_json JSONB` (supports `multiple_choice`, `multi_select`, `true_false`, `short_answer`, `fill_blank`, `matching`, each with `marks`, `explanation`, `imageUrl`, `difficulty`), `created_by`, `created_at`.
   - `quiz_attempts`: `id`, `quiz_id`, `participant_id`, `attempt_number INT`, `answers_json JSONB`, `score NUMERIC(8,2)`, `max_score NUMERIC(8,2)`, `percentage INT`, `passed BOOLEAN`, `grading_status TEXT DEFAULT 'auto_graded'` (`auto_graded | pending_manual | graded`), `graded_by UUID`, `feedback TEXT`, `submitted_at`.
7. **`assignments` & `submissions`:**
   - `assignments`: `id`, `cohort_id`, `chapter_id`, `lesson_id`, `title`, `description`, `instructions`, `assignment_type` (`written | practical | coding | research | file_upload | presentation | group`), `max_score`, `passing_score`, `due_date`, `submission_format`, `allowed_file_types TEXT[]`, `max_file_size_mb INT DEFAULT 10`, `max_attempts INT DEFAULT 1`, `late_policy TEXT DEFAULT 'allow_with_flag'`, `rubric_json JSONB`, `resource_url TEXT`, `created_by`, `created_at`.
   - `submissions`: `id`, `assignment_id`, `participant_id`, `attempt_number INT DEFAULT 1`, `text_response TEXT`, `document_id UUID REFERENCES uploaded_documents(id)`, `score NUMERIC(8,2)`, `feedback TEXT`, `feedback_document_id UUID REFERENCES uploaded_documents(id)`, `status` (`not_started | in_progress | submitted | under_review | graded | returned_for_revision`), `is_late BOOLEAN DEFAULT FALSE`, `submitted_at`, `graded_at`, `graded_by UUID`.
8. **`certificates`:**
   - `id`, `participant_id`, `cohort_id`, `verification_code`, `status` (`eligible | approved | issued`), `final_score NUMERIC(5,2)`, `issued_at`, `approved_by`, `created_at`.

---

## 3. REQUIRED 12-PHASE IMPLEMENTATION PLAN

Each phase MUST end with `npm run typecheck` (0 errors in `bakend_api/` and `public/`) and live HTTP/API verification against Neon PostgreSQL.

### PHASE 1: Admin Course Management Dashboard & Full Course Creation Form — `[DONE]`
- [x] **Backend:** Extended `POST/PATCH /api/v1/programs/opportunities` & `cohorts` + `GET /api/v1/programs/coordinator/courses/summary` (strictly scoped to `assignedProgramIds`, auto-ensured `publish_status` & `course_meta_json` in Neon PostgreSQL).
- [x] **Frontend (`/girls-initiative/programs` & `/leadership-academy/programs`, sidebar label: `Courses`):**
  - [x] 8 counting-number KPI cards: **Total Courses**, **Published**, **Drafts**, **Under Review**, **Archived**, **Total Enrolled Learners**, **Average Completion %**, **Total Assessments**.
  - [x] Multi-section **Create / Edit Course** modal (`CourseEditorModal`): Basic Info (Title, Subtitle, Description, Cover Flyer, Category, Program auto-locked, Level, Language, Duration, Estimated Hours, Instructor, Tags, Requirements, Learning Objectives, Skills, Prerequisites, Target Audience) & Settings (Free/Paid, Enrollment Availability, Max Learners, Start/End Dates, Access Duration, Certificate Toggle, Completion Rules, Allow Material Downloads, Allow Quiz Retakes, Save Draft vs. Publish).
  - [x] Verified `npm run typecheck` (0 errors) + live Neon API + `200 OK` on both coordinator routes.

### PHASE 2: Chapter & Module Builder — `[DONE]`
- [x] **Backend:** Normalized `course_chapters` table + `chapter_id` FK on `learning_materials`; mounted `GET/POST /api/v1/learning/chapters`, `PATCH/DELETE /api/v1/learning/chapters/:id`, and transactional `PATCH /api/v1/learning/chapters/reorder` (`{ cohortId, orderedIds }`) with strict `assertCohortAccess` (403 cross-portal isolation) + coordinator RBAC permissions.
- [x] **Frontend:** Interactive **Chapter & Module Builder** (`ChapterBuilderModal`) — add unlimited chapters (`Chapter 1`, `Chapter 2`, ...), title, description, cover image, learning objectives, expand/collapse, edit, delete, and drag-and-drop / up-down reorder persisted directly to Neon.
- [x] Verified `npm run typecheck` (0 errors) + live Neon CRUD/reorder/403 isolation + `200 OK` routes.

### PHASE 3: Lesson Builder & Video Management — `[DONE]`
- [x] **Backend:** Extended `learning_materials` schema (`content_markdown`, `video_thumbnail_url`, `video_transcript`, `video_captions_url`, `practical_instructions`, `learning_objectives`, `is_locked`); mounted `POST/PATCH/DELETE /api/v1/learning/materials`, `POST /api/v1/learning/materials/:id/duplicate`, `PATCH /api/v1/learning/materials/reorder`, and Neon S3 presigned video upload (`POST /api/v1/media/presign-upload` supporting MP4/WebM/OGG up to 250 MB — never storing raw video blobs in PostgreSQL).
- [x] **Frontend:** Full **Lesson & Video Builder** (`LessonEditorModal`) wired into `ChapterBuilderModal` — add, edit, duplicate, delete, and reorder lessons inside any chapter across all 7 lesson types (`Video`, `Text`, `PDF/Document`, `Presentation/Slides`, `Practical Exercise`, `External Resource`, `Mixed Content`), with direct Neon S3 video upload OR YouTube/Vimeo/MP4 URL, thumbnail, duration, captions/transcript, and live pre-publish video preview.
- [x] Verified `npm run typecheck` (0 errors) + live Neon Lesson CRUD, duplicate, reorder, & S3 video presign.

### PHASE 4: Learning Materials & Downloadable Resource Management — `[DONE]`
- [x] **Backend:** Auto-ensured normalized `lesson_resources` table (`id`, `lesson_id`, `media_id`, `document_id`, `file_name`, `description`, `file_type`, `size_bytes`, `url`, `allow_download`, `uploaded_by`, `created_at`); mounted `GET/POST /api/v1/learning/lessons/:id/resources`, `PATCH/DELETE /api/v1/learning/resources/:id` backed by Neon S3 (`PDF`, `DOCX`, `PPTX`, images, code, `ZIP`) with strict `assertCohortAccess` (403 cross-portal isolation) and `resource_count` on `listMaterials`.
- [x] **Frontend:** Built reusable `LessonResourcesManager` wired into `LessonEditorModal` (**Tab 4: Downloadable Files**) and 1-click **Files** button on every lesson row in `ChapterBuilderModal` — supports direct Neon S3 uploads + external links, file name, description, file type badge, file size, upload date, per-file download permission toggle, download/open, and delete.
- [x] Verified `npm run typecheck` (0 errors) + live Neon resource CRUD, S3 presign, download toggle, 403 isolation, & `200 OK` routes.

### PHASE 5: Quiz & Examination Builder — `[DONE]`
- [x] **Backend:** Extended `course_quizzes` (`chapter_id`, `lesson_id`, `instructions`, `time_limit_minutes`, `total_marks`, `max_attempts`, `available_from`, `available_until`, `randomize_questions`, `show_results_immediately`, `allow_answer_review`) and `quiz_attempts` (`attempt_number`, `percentage`, `grading_status`, `graded_by`, `graded_at`, `feedback`) for all 6 question types (`Multiple Choice`, `Multiple Select`, `True/False`, `Short Answer`, `Fill in the Blanks`, `Matching`) with auto-grading + manual grading (`PATCH /api/v1/learning/quiz-attempts/:id/grade`), `PATCH/DELETE /api/v1/learning/quizzes/:id`, and `GET /api/v1/learning/quizzes/:id/results`.
- [x] **Frontend:** Built full Admin **QuizBuilderModal** (wired into `ChapterBuilderModal`) with Quiz Settings, 6-type Question Builder (add/edit/duplicate/reorder/delete questions, marks, explanations, difficulty, optional image), and **Quiz Results & Manual Grading** view.
- [x] Verified `npm run typecheck` (0 errors) + live Neon 6-type quiz creation, auto-grading (`9/12 pending_manual`), manual grading (`12/12 passed=True`), 403 cross-portal isolation, & `200 OK` routes.

### PHASE 6: Assignment Creation, Submission & Assessor Grading — `[DONE]`
- [x] **Backend:** Extended `assignments` (`chapter_id`, `lesson_id`, `instructions`, `assignment_type`, `passing_score`, `submission_format`, `allowed_file_types`, `max_file_size_mb`, `max_attempts`, `late_policy`, `rubric_json`, `resource_url`) and `submissions` (`attempt_number`, `is_late`, `feedback_document_id`, `rubric_scores_json` + `submission_status` enum values `under_review`, `returned_for_revision`); mounted `PATCH/DELETE /api/v1/learning/assignments/:id`, enriched `GET /api/v1/learning/assignments/:id/submissions` (with Neon S3 attached documents), enforced late/attempt rules on `POST /api/v1/learning/assignments/:id/submit`, and extended `PATCH /api/v1/learning/submissions/:id/grade` (rubric scores, feedback document, `graded | returned_for_revision`).
- [x] **Frontend:** Built **AssignmentBuilderModal** (wired into `ChapterBuilderModal`) with full 7-type Assignment Builder + Rubric Builder and **Assessor Grading Queue** (view submissions, download attached Neon S3 files, auto-sum rubric scoring, attach Neon S3 feedback files, Approve & Grade or Request Resubmission, Late badges).
- [x] Verified `npm run typecheck` (0 errors) + live Neon assignment CRUD, submission, `returned_for_revision`, rubric grading (`92/100`), 403 cross-portal isolation, & `200 OK` routes.

### PHASE 7: Course Structure Preview, Validation & Publishing Workflow — `[DONE]`
- [x] **Backend:** Mounted `GET /api/v1/programs/courses/:id/structure` (hierarchical Chapter -> Lessons -> Quizzes -> Assignments tree + live 3-point Pre-Publish Validation Checklist) and `PATCH /api/v1/programs/courses/:id/publish-status` enforcing pre-publish validation before `published` and handling all 5 workflow states (`draft | under_review | published | unpublished | archived`) while preserving existing learner enrollments, progress, and submissions; tightened `getStudentWorkspace` catalog query to strictly hide non-published courses.
- [x] **Frontend:** Built **CourseStructurePreviewModal** (wired via **Preview** button on every Course card in `/girls-initiative/programs` & `/leadership-academy/programs`) displaying course banner, 5 counting stats, Pre-Publish Validation Checklist, full hierarchical Module -> Lesson -> Quiz -> Assignment tree, and workflow action buttons (`Save as Draft`, `Submit for Review`, `Publish Course`, `Unpublish`, `Archive`).
- [x] Verified `npm run typecheck` (0 errors) + live Neon structure preview, status transitions, 403 cross-portal isolation, & `200 OK` routes.

### PHASE 8: Applicant / Participant — My Courses Interface (`/applicant/my-courses`) — `[DONE]`
- [x] **Backend (`getStudentWorkspace`):** Enriched `enrolledCourses` with real cover flyer (`coverImage`), chapter count (`totalChapters`), `nextLessonId` & `nextLessonTitle` (next incomplete lesson), `completedMinutes` & `totalMinutes` (real Learning Hours), calculated progress (`completed / total`), and linked `certificateId` / `certificateStatus`.
- [x] **Frontend (`/applicant/my-courses`):** Rebuilt live Neon **My Courses** dashboard with 6 counting-number KPI cards (**Total Enrolled**, **In Progress**, **Not Started**, **Completed**, **Lessons Done**, **Learning Hours**), **Continue Learning** spotlight jumping directly to `/applicant/my-courses/[cohortId]?lesson=[nextLessonId]`, status filter tabs (`All Courses`, `In Progress`, `Not Started`, `Completed`) + live search, responsive 3-column course cards with cover image, real progress bars, and **View Certificate** on completed courses.
- [x] Verified `npm run typecheck` (0 errors) + `200 OK` on `/applicant/my-courses` and `/applicant`.

### PHASE 9: 3-Column Interactive Learning Classroom (`/applicant/my-courses/[cohortId]`) — `[DONE]`
- [x] **Backend:** Mounted `POST /api/v1/learning/materials/:id/bookmark` (toggles `lesson_bookmarks`) and `PUT /api/v1/learning/materials/:id/note` (upserts `lesson_notes`) with strict `assertCohortAccess`; enriched `getStudentWorkspace` with `chapters`, lesson markdown/transcript/captions/practical instructions/objectives/lock status, `bookmarked`, `personalNote`, and downloadable `lesson_resources`.
- [x] **Frontend (`/applicant/my-courses/[cohortId]`):**
  - [x] **Left Sidebar:** Course curriculum with expandable Chapters -> Lessons, completion checkmarks, active highlight, sequential lock indicators, and quick Quiz/Assignment links.
  - [x] **Center Main Area:** Video player (YouTube/Vimeo embed or HTML5 `<video controls>` with poster & captions), written reading notes, practical exercise instructions, learning objectives, collapsible video transcript, `Previous`, `Next`, `Save Lesson` (bookmark), and `Mark as Completed` (never auto-completes on open; updates Neon & broadcasts via Socket.IO).
  - [x] **Right Panel:** Tabbed **Notes** (auto-saved to Neon `lesson_notes`), **Files** (downloadable `lesson_resources` + Saved Lessons quick-jump), and **Tasks** (inline Quiz Runner, Assignment Submission, and Live Sessions).
- [x] Verified `npm run typecheck` (0 errors) + live Neon bookmark toggle, personal note save, & `200 OK` on `/applicant/my-courses/[cohortId]`.

### PHASE 10: Certificates & Automated Completion Rules (`/applicant/certificates`) — `[DONE]`
- [x] **Backend:** Built `evaluateCourseCompletionRules` (`POST /api/v1/learning/cohorts/:cohortId/evaluate-completion` and auto-hooked on `completeMaterial`) evaluating required lessons, passing quizzes, submitted assignments, and minimum overall score (`completionRules`) -> auto-marks `enrollments.status = 'completed'` & auto-issues unique `SONGA-YYYY-XXXXXXXX` certificate; mounted public read-only verification endpoint `GET /api/v1/public/certificates/verify/:code`.
- [x] **Frontend (`/applicant/certificates`):** Upgraded with 3 counting-number KPI cards (**Certificates Earned**, **Courses Completed**, **Enrolled Courses**), **Official Songa Scholars Foundation Certificate Preview Modal** (official logo, Navy/Orange certificate frame, authorized signature line, verification ID), **Print Certificate**, **Download PDF Certificate**, **Copy Code**, live **Check Eligibility & Claim** completion rules evaluator, and **Public Certificate Verification Checker**.
- [x] Verified `npm run typecheck` (0 errors) + live Neon completion evaluator (`checks=4`), public verification endpoint, & `200 OK` on `/applicant/certificates`.

### PHASE 11: Course Analytics & Reporting (Admin Portal) — `[DONE]`
- [x] **Backend:** Mounted `GET /api/v1/programs/coordinator/courses/analytics?cohortId=...&from=...&to=...` (strictly scoped to coordinator's assigned program with weak ETag caching) returning all 7 counting-number KPIs (`totalEnrolled`, `activeLearners`, `completedLearners`, `notStartedLearners`, `averageCompletionPercent`, `averageQuizScorePercent`, `assignmentSubmissionRatePercent`), per-course breakdown table, and cohort filter options.
- [x] **Frontend:** Built reusable **CourseAnalyticsPanel** (wired into both **Courses** `/girls-initiative/programs` & `/leadership-academy/programs` and **Program Reports** `/girls-initiative/reports` & `/leadership-academy/reports`) with 7 counting-number KPI cards, course + date range filters, course performance breakdown table, **CSV Export**, and **Print / PDF** export.
- [x] Verified `npm run typecheck` (0 errors) + live Neon portal-isolated analytics across both Girls' Initiative & Leadership Academy + `200 OK` on all 4 routes.

### PHASE 12: Responsive Polish, Dark Mode, End-to-End Testing & Verification — `[DONE]`
- [x] Verified desktop, tablet, and mobile responsiveness + Light Mode & Dark Mode (`html.dark`) across Admin (`Girls Initiative` & `Leadership Academy`) and Student (`/applicant/*`) portals.
- [x] Ran `npm run typecheck` (`tsc --noEmit`) in both `bakend_api/` and `public/` (both exited 0).
- [x] Verified full E2E lifecycle on live Neon PostgreSQL: Chapter -> Video Lesson -> Downloadable PDF Resource -> Quiz -> Practical Assignment -> Course Structure Preview -> Analytics -> clean teardown (`exit 0`).
- [x] Confirmed **0 CSS gradients**, **0 `"Live · Real-time"` badges**, **0 Prisma references**, **0 emojis**, strict cross-portal `403` isolation, and **17/17 Admin & Learner routes returning HTTP `200 OK`**.
