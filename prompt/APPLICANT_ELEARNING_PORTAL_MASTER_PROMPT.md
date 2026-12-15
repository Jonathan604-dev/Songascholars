# COMPLETE MASTER BUILD PROMPT (PHASE-BY-PHASE)
# SONGA SCHOLARS FOUNDATION — APPLICANT / PARTICIPANT E-LEARNING PORTAL

> **How to use this prompt:** You can copy this entire file at once, OR run it **Phase by Phase (Phase 1 -> Phase 6)**. Every detail below is verified against the real `d:\WEBSITE INF\Songa-Academy` codebase (`public/` Next.js 16 frontend + `bakend_api/` Express 5 + pure `pg` + Neon PostgreSQL + Neon S3 + Socket.IO backend).

---

## 0. STRICT PROJECT RULES & ARCHITECTURE CONSTRAINTS

Act as a senior UI/UX designer, full-stack TypeScript architect, and PostgreSQL engineer working inside `d:\WEBSITE INF\Songa-Academy`.

**SCOPE:** Build and enhance ONLY the **Applicant / Participant E-Learning Portal** (`/applicant/*`) and its supporting backend endpoints in `bakend_api/`. Do NOT modify Super Admin, Coordinator (`Leadership Academy` / `Girls Initiative`), or Manager dashboards unless adding student-facing backend endpoints.

### Non-Negotiable Technical & Design Rules
1. **100% Live Neon PostgreSQL — ZERO Mock/Demo Data & ZERO Prisma:**
   - Use the existing Express 5 + TypeScript + pure `pg` backend (`bakend_api/`, `http://localhost:4000/api/v1`) and Neon PostgreSQL + Neon S3 storage.
   - `NEXT_PUBLIC_DEMO_MODE=false`. Never create mock datasets, simulated uploads, simulated support tickets, or "Reset Demo Data" buttons.
   - Every schema migration must be idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) using pure SQL (`pg`).
2. **Silent Real-Time Sync & High Speed:**
   - Use Socket.IO (`cache:invalidate`, `notification:new`, `learning:updated`, `application:updated`) running silently in the background.
   - Do **NOT** render `"Live · Real-time"` badges, `"Last synced"` banners, or manual `"Refresh"` buttons in the UI.
   - Use IndexedDB SWR + weak `ETag` (`304`) caching and clean **Skeleton loaders** on every page.
3. **Strict Brand Design System (No Gradients, No Emojis):**
   - **Original Logo:** Always use `/logo/Songa Scholars Foundation Logo.png` (`brandConfig.logos.officialPng`).
   - **Solid Colors Only (ZERO CSS gradients):**
     - Deep Navy: `#14265B` (sidebar, headings, primary dark buttons, active accents)
     - Burnt Orange: `#EF863E` / `#C26227` (active sidebar pill, primary CTAs, highlights)
     - Surface White: `#FFFFFF`, Light Canvas: `#F5F6FA`, Borders: `#E5E7EB`, Muted Text: `#64748B`
     - Status Colors: Success `#047857`, Warning `#B45309`, Danger `#B91C1C`, Info `#1D4ED8`
   - **Icons Only:** Use `lucide-react` icons exclusively — **ZERO emojis anywhere**.
   - **Statistics:** Use **counting-number KPI cards** and the **circular SVG overall progress donut ring** (NO bar charts).
   - **Full Light Mode & Dark Mode (`html.dark`):** Every page, card, modal, input, and border must look sharp in both Light Mode and Dark Mode (persisted in Neon `user_preferences.theme_mode`).
4. **Unified One-Account State Model:**
   - One account seamlessly supports both **Applicant** (before acceptance/enrollment: browse courses, apply, upload documents, track status) and **Participant** (after acceptance/enrollment: unlocked courses, interactive classroom, lessons, quizzes, assignments, live sessions, attendance, certificates, mentor messaging).
   - `DashboardRouteGuard` allows both `applicant` and `participant` roles on `/applicant/*`.
   - Strict anti-IDOR protection in `bakend_api/`: students can only access their own applications, enrolled cohorts, submissions, quiz attempts, notes, bookmarks, attendance, messages, and certificates.
5. **Exact Repository Paths (NO `src/` in frontend):**
   - Frontend root: `public/app/(dashboard)/applicant/*`, `public/features/student/*`, `public/components/*`, `public/lib/*`.
   - Backend root: `bakend_api/src/{routes,controllers,services,validators}/*`.

---

## 1. ORGANIZATION & PROGRAMS CONTEXT

- **Organization:** Songa Scholars Foundation (Kigali, Rwanda)
- **Tagline:** *Preparation Before Opportunity.*
- **Programs (fetched live from Neon `programs` & `opportunities`):**
  1. **Songa Leadership Academy** (Leadership Academy Bootcamp, Career Compass, Communication & Public Speaking, Career Readiness, Personal Development, Professional Skills)
  2. **Songa Girls Initiative** (Tech Sisters, Frontend/Backend Web Development, Programming Fundamentals, Girls' Scrunchies Business, Entrepreneurship, Digital Skills)

---

## 2. SIDEBAR & HEADER ARCHITECTURE (`public/components/layout/DashboardShell.tsx` & `roles.config.ts`)

### Deep Navy Sidebar (`#14265B`)
- Centered original logo (`/logo/Songa Scholars Foundation Logo.png`) in a white rounded badge + `"Songa Scholars Foundation"` + `"Preparation Before Opportunity."` in `#EF863E`.
- Active item highlighted in solid `#EF863E` with white bold text and icon.
- Collapsible desktop mode (with tooltips) + mobile slide-over drawer.
- Complete navigation items:
  1. `Dashboard` (`/applicant`)
  2. `My Courses` (`/applicant/my-courses`)
  3. `Browse Courses` (`/applicant/courses`)
  4. `Learning Path` (`/applicant/learning-path`)
  5. `Assessments` (`/applicant/assignments`)
  6. `Live Sessions` (`/applicant/sessions`)
  7. `My Applications` (`/applicant/applications`)
  8. `Attendance` (`/applicant/attendance`)
  9. `Certificates` (`/applicant/certificates`)
  10. `Announcements` (`/applicant/announcements`)
  11. `Messages` (`/applicant/messages` — with unread badge count)
  12. `My Profile` (`/applicant/profile`)
  13. `Settings` (`/applicant/settings`)
  14. `Support` (`/applicant/support`)
- Bottom `"Keep Learning!"` motivational card (`Trophy` icon, `"You're on the right path."`, solid `#EF863E` `"View Progress ->"` button -> `/applicant/learning-path`) + `Logout` button.

### Clean White Top Header (`bg-white border-b border-[#E5E7EB]`, Dark-Mode aware)
- Mobile menu toggle, global `"Search courses, resources..."` search bar (submits to `/applicant/courses?q=...`), notification bell dropdown with unread count, and user avatar + full name + role dropdown (`My Profile`, `Settings`, `Logout`).

---

## 3. PHASE-BY-PHASE IMPLEMENTATION PLAN

---

### PHASE 1: Backend E-Learning Schema & APIs (`bakend_api/`, pure `pg`)
Verify and complete all student E-Learning database tables and REST endpoints:

1. **Unified Student Workspace (`GET /api/v1/learning/student/workspace`, weak `ETag`):**
   - Returns counting stats, `programs`, `catalogCourses` (with `coverImage`, `eligibility`, `benefits`, `requirements`, `ageMin/Max`, `mode`, `deadline`), `enrolledCourses` (with `mentors`, `totalLessons`, `completedLessons`, `progressPercent`), `applications`, `sessions`, `materials` (with `moduleName`, `lessonOrder`, `description`, `durationMinutes`, `completed`, `bookmarked`), `assignments` (with `submission`, `score`, `feedback`), `quizzes` (with `questions`, `latestAttempt`, `attemptsCount`), `attendanceRecords`, `certificates`, `announcements`, `messages`, and `savedNotes`.
2. **Lesson Bookmarks & Personal Notes (NEW Neon tables):**
   - Auto-ensure:
     - `lesson_bookmarks (material_id UUID, participant_id UUID, created_at TIMESTAMPTZ, PRIMARY KEY (material_id, participant_id))`
     - `lesson_notes (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), material_id UUID, participant_id UUID, content TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE (material_id, participant_id))`
   - Endpoints (strictly guarded by `assertCohortAccess`):
     - `POST /api/v1/learning/materials/:id/bookmark` (toggle bookmark)
     - `PUT /api/v1/learning/materials/:id/notes` (`{ content }`, upsert personal note)
3. **Extended Quiz Question Types (`course_quizzes` & `quiz_attempts`):**
   - Support `questionType`: `"single_choice" | "true_false" | "multi_select" | "short_answer"` + optional `timeLimitMinutes` on `course_quizzes`.
   - Auto-grade `single_choice`, `true_false`, `multi_select`, and keyword-matched `short_answer` in `POST /api/v1/learning/quizzes/:id/attempt`.
4. **Student Application Detail (`GET /api/v1/applications/:id`):**
   - Verify applicant can fetch their own full application record including `personal_info`, `education_info`, `motivation`, `experience_info`, attached documents (with Neon S3 signed download URLs), visible review notes, and `application_status_history`.
5. **Student Profile Extended Fields (`users` / `user_preferences`):**
   - Support `skills TEXT[]`, `interests TEXT[]`, `learning_goals TEXT`, `field_of_study TEXT`, `bio TEXT`, and real Neon S3 avatar upload (`POST /api/v1/media/presign` -> `PATCH /api/v1/users/me/profile`).

**Phase 1 Verification:** Run `npm run typecheck` in `bakend_api/` (0 errors) and test `GET /api/v1/learning/student/workspace`, `POST /api/v1/learning/materials/:id/bookmark`, `PUT /api/v1/learning/materials/:id/notes`, and `POST /api/v1/learning/quizzes/:id/attempt` against live Neon PostgreSQL.

---

### PHASE 2: Dashboard, Course Catalog & Dedicated Course Details Page (`public/`)
1. **E-Learning Dashboard (`/applicant/page.tsx`):**
   - Solid `#14265B` Hero Welcome Banner (`Welcome back, {firstName}!`, solid `#EF863E` `Continue My Course ->` button, `"Education is the key to a brighter future."` quote box).
   - 4 Circular-Icon KPI Cards: **My Enrolled Courses**, **Completed Courses**, **Learning Hours**, **Certificates Earned**.
   - **My Learning Progress** (SVG circular donut ring + course-by-course horizontal progress bars) + **Upcoming Sessions** (date pills `APR 25` + `Join Session` buttons).
   - **My Courses** (3-column visual cards with progress bars & `Continue` / `Completed` states, or Recommended Open Courses if none enrolled yet) + **Recent Activities** timeline.
2. **Explore Courses Catalog (`/applicant/courses/page.tsx`):**
   - Reads `?q=` from the top header search bar automatically.
   - Filters: Program (`All`, `Songa Leadership Academy`, `Songa Girls Initiative`), Category, Mode (`In person`, `Online`, `Hybrid`), Status, and Sort (`Newest`, `Deadline Soon`, `Alphabetical`).
   - Course cards with flyer image, program badge, status badge, mode/location/deadline/age range, `View Details` link (`/applicant/courses/[id]`), and one-click `Apply to Start` modal (`POST /api/v1/applications` -> `PATCH` -> `POST /submit`).
3. **Dedicated Course Details Page (`/applicant/courses/[id]/page.tsx` — NEW):**
   - Full course hero banner with flyer, program badge, mode, location, deadline, and availability status.
   - Overview, Learning Objectives, Skills Gained badges, Eligibility & Requirements, expandable Module/Lesson Curriculum preview (locked until enrolled), and `Apply to Start` / `Open Classroom` CTA.

**Phase 2 Verification:** `npm run typecheck` (0 errors) + verify `/applicant`, `/applicant/courses`, and `/applicant/courses/[id]` return `200 OK`.

---

### PHASE 3: My Courses, Learning Path & 3-Column Interactive Classroom (`public/`)
1. **My Courses (`/applicant/my-courses/page.tsx`):**
   - Counting KPI strip (`Total Enrolled`, `In Progress`, `Not Started`, `Completed`, `Lessons Completed`, `Learning Hours`).
   - Tabs: `All`, `In Progress`, `Not Started`, `Completed`.
   - Course cards with progress bar, completed/total lessons, mentor names, `Continue Learning` button, and `View Certificate` shortcut when completed.
2. **Learning Path (`/applicant/learning-path/page.tsx`):**
   - Overall circular progress ring + step-by-step milestone timeline per enrolled course showing completed lessons, current next lesson, and final certificate milestone.
3. **3-Column Interactive Course Classroom (`/applicant/my-courses/[cohortId]/page.tsx`):**
   - **Header:** Course title, current module/lesson, live progress bar, `Exit Classroom` link.
   - **Left Column:** Collapsible Module/Lesson curriculum accordion with status icons (`Completed`, `Current`, `Bookmarked`, `Locked`).
   - **Center Column:**
     - Lesson Viewer supporting **Video** (YouTube/Vimeo embed + HTML5 MP4 player), **Text/Reading** (structured sections & key takeaways), **PDF/Slides** (inline preview + download), **Practical Exercise**, and **External Resource**.
     - Bottom controls: `Previous Lesson`, `Next Lesson`, `Save / Bookmark Lesson` (Neon `lesson_bookmarks`), and `Mark as Completed` (`POST /api/v1/learning/materials/:id/complete` — recalculates progress in Neon immediately; never auto-marks just on open).
   - **Right Column (Collapsible on mobile):**
     - **Personal Notes** editor auto-saved to Neon (`PUT /api/v1/learning/materials/:id/notes`) + **Saved/Bookmarked Lessons** quick jump list + **Lesson Resources**.
   - Tabs inside Classroom for **Live Sessions**, **Assignments**, **Quizzes**, and **Announcements & Mentor Q&A**.

**Phase 3 Verification:** `npm run typecheck` (0 errors) + test marking a lesson complete, bookmarking a lesson, and saving a personal note in Neon PostgreSQL.

---

### PHASE 4: My Applications (List + Live Detail) & Assessments / Quizzes (`public/`)
1. **My Applications (`/applicant/applications/page.tsx` & `/applicant/applications/[id]/page.tsx`):**
   - List page: 4 counting KPI cards (`Total Applications`, `Pending Review`, `Accepted`, `Enrolled`), searchable table, `View Details`, `Withdraw`, and `Open Classroom` shortcut.
   - Detail page (`/applicant/applications/[id]`): 100% live Neon `GET /api/v1/applications/:id` showing program info, reference number, submitted personal/education/motivation answers, attached Neon S3 documents, visible reviewer feedback notes, and full status timeline.
2. **Assessments & Quizzes (`/applicant/assignments/page.tsx`):**
   - 5 counting KPI cards (`Total Assessments`, `Pending`, `Submitted`, `Graded`, `Average Score %`).
   - Category tabs: `All`, `Assignments`, `Quizzes`.
   - **Quiz Runner Modal:** Supports Single Choice, True/False, Multi-Select, and Short Answer, with question progress indicator, optional countdown timer, answer review before submission, instant auto-grading via `POST /api/v1/learning/quizzes/:id/attempt`, score/pass-fail screen, and attempt history.
   - **Assignment Submission Modal:** Supports text response + real file upload to Neon S3 (`POST /api/v1/media/presign` -> `documentId`), showing status (`Pending`, `Submitted`, `Graded`) and mentor score + written feedback.

**Phase 4 Verification:** `npm run typecheck` (0 errors) + verify `/applicant/applications`, `/applicant/applications/[id]`, and `/applicant/assignments` return `200 OK`.

---

### PHASE 5: Schedule, Attendance, Certificates, Communication & Support (`public/`)
1. **Live Sessions & Schedule (`/applicant/sessions/page.tsx`):**
   - 4 counting KPI cards (`Total Sessions`, `Upcoming`, `Completed`, `Cancelled`).
   - **Month / Week / List** calendar views combining both **Live Training Sessions** (with clickable `Join Meeting` links) and **Assignment Deadlines**.
   - Course & Status filters + Search.
2. **My Attendance (`/applicant/attendance/page.tsx`):**
   - 5 counting KPI cards (`Total Records` + rate %, `Present`, `Late`, `Excused`, `Absent`), course filter, searchable table, and **Download Attendance PDF** (`downloadAttendancePdf`).
3. **Certificates (`/applicant/certificates/page.tsx`):**
   - 3 counting KPI cards (`Certificates Earned`, `Courses Completed`, `Pending Approval`).
   - Certificate cards with **Preview Certificate Modal** (branded Songa visual preview), **Print Certificate**, and **Download Official PDF Certificate** (`downloadCertificatePdf`) with verification code.
4. **Announcements (`/applicant/announcements/page.tsx`) & Messages (`/applicant/messages/page.tsx`):**
   - Searchable announcements feed with program/cohort badges.
   - Live Mentor Q&A messaging (`GET/POST /api/v1/learning/messages`, `PATCH /:id/read`) with unread indicators.
5. **Notifications (`/applicant/notifications`), My Profile (`/applicant/profile`), Settings (`/applicant/settings`) & Support (`/applicant/support`):**
   - Profile: Live Neon editing for Personal Info, Education, Field of Study, Skills, Interests, Learning Goals, Bio, Avatar upload, and Password Change.
   - Settings: Persistent **Light Mode / Dark Mode** (`theme_mode` in Neon), notification category toggles, compact tables, reduced motion, and Sign Out All Devices.
   - Support: Searchable **FAQ Accordion** (from Neon `public_site_content`) + **E-Learning Guide** + live `POST /api/v1/support/tickets` form.

**Phase 5 Verification:** `npm run typecheck` (0 errors) + verify all routes return `200 OK`.

---

### PHASE 6: End-to-End Verification & Quality Gate
Before reporting completion:
1. Run `npm run typecheck` in `bakend_api/` (must exit 0).
2. Run `npm run typecheck` in `public/` (must exit 0).
3. Verify zero emojis, zero CSS gradients, zero `"Demo"` / `"Simulated"` strings, zero `"Live · Real-time"` pills, and zero `"Refresh"` buttons in `/applicant/*`.
4. Test both **Light Mode** and **Dark Mode** across `/applicant/*`.
5. Run live HTTP verification against `http://localhost:4000/api/v1/learning/student/workspace` and confirm every route under `http://localhost:3000/applicant/*` returns HTTP `200 OK`.
