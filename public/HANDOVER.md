# Songa Scholars Foundation — Handover Report (`HANDOVER.md`)

**Organization:** Songa Scholars Foundation · Kigali, Rwanda · `songascholars@gmail.com`  
**Philosophy:** *Preparation Before Opportunity*  
**Architecture:** Next.js 16 frontend (`public/`) + Express/PostgreSQL API (`bakend_api/`, Neon Postgres + S3). With `NEXT_PUBLIC_DEMO_MODE=false` every portal reads and writes through the API; with demo mode on, the original browser-only demo (`localStorage` key `songa-demo-v1`) still works. Sections 1–6 below describe the original frontend-only build; section 0 is the current live status.

---

## 0. Live Backend Integration Status (December 2026)

**How live mode works:** the Zustand store is a cache. `RealtimeSyncProvider` fills it from the API per signed-in role and re-syncs on socket invalidation and window focus; the `lib/services/*` functions call the API when `siteConfig.demoMode` is false and re-sync afterwards, so pages need no live/demo branching.

| Area | Loaded from | Writes |
|---|---|---|
| Public site | `/public/*` (programs, opportunities, events, news, shop, FAQ, bootstrap = CMS copy + approved testimonials) | registration, newsletter, contact, event RSVP, notify-me |
| Auth | `/auth/*` | register, email verification, forgot/reset password (emails need SMTP, see below) |
| Applicant & participant | `/applications`, `/learning`, `/media` | application wizard, submit/withdraw, documents, courses. Live participants use the `/applicant` portal |
| Mentor | `GET /learning/mentor/workspace` (scoped by `cohort_mentors`) | sessions, attendance, materials, assignments/grading, assessments, messages |
| Coordinator | `/programs/coordinator/*` | as before |
| Manager | coordinator workspace + budgets, evaluations, staff directory | decisions, enrolment, programs, cohorts, evaluations, certificates |
| Content editor | `/cms/*`, `/media/library` | site copy, articles, events, opportunities, testimonials, newsletter, contact inbox |
| Finance | `/finance/*` | transactions, receipts, approvals, budgets, products, sales |
| Admin / Super admin | everything above + `/admin/*` | users, staff assignments, settings, permission matrix |

**Not yet backed by the API in live mode** (the UI shows an error instead of pretending): adding media by URL (uploads go through presigned S3 in the editors), creating program activities, editing existing cohorts, resending verification emails (users can use *Forgot password*). The activity *description* edit in Content → Programs is not stored (only status/planned year). Newsletters are emailed to active subscribers once SMTP is set, each with an unsubscribe link (`/unsubscribe`); the sender gets a notification with the result.

**Before production:**
- Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` and `FRONTEND_URL` in `bakend_api/.env`. Without SMTP, verification and reset emails are skipped (logged as warnings) and newsletters are refused. Unsubscribe links are signed with `JWT_ACCESS_SECRET`: changing it breaks the links in emails already sent. Invited staff get a random password and set their own through *Forgot password*.
- `proxy.ts` and `DashboardRouteGuard` only gate navigation (the role cookie is client-set). Data is protected by the API (auth + RBAC on every route). Verifying the session in the proxy requires the API cookies to be readable by the frontend domain (shared parent domain).
- The live database's `schema_migrations` contains migrations not in `bakend_api/sql/` (cover images, avatar URL, coordinator approvals). Keep new migrations idempotent and add the missing columns to a repo migration before provisioning a fresh database.
- All frontend and backend unit tests pass. New live-integration tests are in `public/tests/unit/` (`staff-*`, `public-normalizers`, `live-application-adapter`) and `bakend_api/tests/` (`mail.service`, `mentor-workspace`, `newsletter-receipts`, `socket-rooms`).

---

### Admin course tools and new student tools

Needs database migration `bakend_api/sql/011_admin_courses_and_study_tools.sql` (`npm run db:migrate`). Until it runs, admins cannot change lessons, quizzes and assignments, video positions are not kept, and no reminders are sent before work is due. Everything else works.

**Admin and super admin** (the same pages as a coordinator, for all programs):
- Courses, quizzes and assignments, certificates, students who fall behind, learning reports, question bank, learning paths and the starting test.
- A course can only open when it has a class and lessons. New courses start as a draft. An admin's own course goes live as soon as it passes this check.
- **Add students**: paste a list or choose a CSV file, check it, then add up to 200 students to a class. Each student gets a link by email to choose a password.

**Students:**
- Videos continue where they stopped (YouTube, Vimeo and uploaded videos).
- Reminders one day and three hours before an assignment or quiz closes.
- Emails about application results, marks and certificates. They need the `SMTP_*` settings. Students can switch them off.
- `/certificates` lets anyone check a certificate by code. Every certificate has a QR code that opens this page, so `NEXT_PUBLIC_SITE_URL` must be the real address.
- Search inside lessons, courses that must be finished first, study streak and badges.
- **Phone app**: the website can be installed, and lessons opened before can be read without internet. Videos, quizzes and files need internet. `public/sw.js` keeps only pages and program files; lessons are in the browser database and are deleted when the student signs out.
- **Kinyarwanda**: Settings → Language changes all student pages. The words are in `lib/i18n/rw.ts` and **a native speaker must check them**. Show a text with `t("English text")`; without a translation it stays in English. Still in English on purpose: the application form, safety, consent and account-deletion texts, and the certificate. Lessons, notifications and emails are in the language they were written in.

**Not built:** paying with mobile money. It needs a decision to charge for courses and an account with a payment provider.

---

## 1. Completed Features per Phase (Phases 0–15)

| Phase | Scope | Key Routes & Modules |
|---|---|---|
| **0** | Project foundation, Tailwind brand tokens, layout scaffolding, logo wiring | `public/lib/config/`, `public/public/logo/Songa Scholars Foundation Logo.png`, `public/proxy.ts` |
| **1** | Domain types, centralized seed data, Zustand `useDemoStore`, formatters, RBAC `can()` | `public/types/`, `public/lib/mock-data/`, `public/lib/permissions/`, `public/lib/store/` |
| **2** | Complete public website (Home, About, Programs + sub-brand pages, Opportunities, Events, News, Get Involved, Scrunchies Shop, Contact, FAQ, Legal templates) | `public/app/(public)/*` |
| **3** | Auth & demo login, registration with ages 15–17 guardian consent & minor checks, role switcher, dashboard shell, shared notification/profile/settings pages | `public/app/(auth)/*`, `public/components/layout/DashboardShell.tsx`, `SharedPages.tsx` |
| **4** | Applicant Portal: overview, 6-step application wizard, drafts & status tracker, documents, opportunities, profile & support | `public/app/(dashboard)/applicant/*`, `features/applications/` |
| **5** | Participant Portal: cohort hub, program view, schedule calendar, resources completion tracking, assignments submission, attendance, certificates preview, feedback | `public/app/(dashboard)/participant/*`, `features/participants/` |
| **6** | Mentor / Trainer Portal: sessions management, batch attendance taking, materials, assignment grading, holistic competency assessments, participant messaging, cohort reports | `public/app/(dashboard)/mentor/*`, `features/mentors/` |
| **7** | Program Coordinator Portal: scoped intake review/recommendations, cohort enrollment of accepted applicants, mentor assignments, attendance monitoring, announcements, events | `public/app/(dashboard)/coordinator/*`, `features/coordinators/` |
| **8** | Program Manager Portal: multi-program supervision, coordinator oversight, bulk application decisions, explicit confirmation launch of 2027 planned activities, program budgets (read-only), evaluation | `public/app/(dashboard)/manager/*`, `features/managers/` |
| **9** | Content Editor / Communications CMS: pages copy, banners, program/2027 status, articles CMS, events & RSVPs CSV, opportunities CMS, safeguarding-enforced testimonials, media library, simulated newsletter, contact inbox | `public/app/(dashboard)/content/*`, `lib/services/cms.service.ts` |
| **10** | Finance Officer Portal: demo RWF dashboard & 12-month charts, fiscal-year overview, income/expenses with approval state, combined ledger, program budgets (80%/100% alerts), scrunchies business inventory/sales/expenses tracker, reports & print view, simulated documents | `public/app/(dashboard)/finance/*`, `lib/services/finance.service.ts` |
| **11** | Administrator Portal: user directory & simulated invites (Super Admin isolated & protected), read-only role matrix, staff/program/cohort assignment, applications oversight, participants, events, opportunities, content, messages, org reports, system activity log, admin preferences | `public/app/(dashboard)/admin/*`, `features/oversight/*`, `lib/services/admin.service.ts` |
| **12** | Super Administrator Portal: governance overview, full user/Super Admin management (typed confirmation + last-Super-Admin guard), live editable permission matrix & workflow toggles, organization identity & brand preview, system settings (demo), Zod-validated JSON export/import/reset | `public/app/(dashboard)/super-admin/*`, `features/oversight/backup-schema.ts` |
| **13** | Cross-portal state consistency: preference-filtered notifications & deep-links, audit trails on CSV exports and profile actions, global pagination defaults, cross-portal integration tests | `NotificationDropdown.tsx`, `csv.ts`, `DataTable.tsx`, `phase13-consistency.test.ts` |
| **14** | SEO, Performance & Deployment: `buildPublicMetadata` across all public pages, dynamic `#14265B` PNG `opengraph-image.tsx`, `sitemap.ts`, `robots.ts` (`noindex` on auth/portals), `NGO` JSON-LD on `/`, `.env.example`, `README.md` | `public/lib/seo/metadata.ts`, `app/sitemap.ts`, `app/robots.ts`, `app/opengraph-image.tsx` |
| **15** | QA Audit & Handover: exhaustive route/link verification, honesty & safeguarding checks, TypeScript/ESLint/Vitest/Next build suite, `HANDOVER.md` | `phase15-qa-audit.test.ts`, `public/HANDOVER.md` |

---

## 2. Responsive & Verification Coverage

- **Responsive Design:** All public pages, `DashboardShell` (collapsible desktop sidebar + mobile drawer sheet), `DataTable` (responsive horizontal scrolling and mobile card rendering), dialogs, charts (`ResponsiveContainer`), and multi-step forms are built with Tailwind responsive breakpoints (`sm`, `md`, `lg`) and minimum touch targets.
- **Screenshots:** Visual screenshots were **not** generated automatically during CLI execution because Playwright/Chromium binaries are not installed in `package.json`; responsive layout behavior should be visually spot-checked in browser DevTools across `375px`, `768px`, and `1280px` before public release.
- **Automated Verification Checks:** Verified via `npx next typegen`, `tsc --noEmit`, `eslint`, `vitest run` (all unit, route integrity, permission, safeguarding, consistency, and end-to-end simulation suites), and production `next build`.

---

## 3. Demo Accounts & How to Reset Data

All fictional demo accounts are seeded in `public/lib/mock-data/users.ts`. In memory (`DEMO_PASSWORD`), demo accounts share the client-side demo passphrase (`SongaDemo!2027` — never persisted in `localStorage`) and can also be switched with one click via the **Demo Role Switcher** when `NEXT_PUBLIC_DEMO_MODE=true`.

| Role | Name | Demo Email | Primary Assignment |
|---|---|---|---|
| `applicant` | Aline Uwase | `applicant@demo.songa.test` | 2 sample applications |
| `participant` | Eric Mugisha | `participant@demo.songa.test` | Leadership Academy Bootcamp cohort |
| `participant` | Diane Ingabire | `techsister@demo.songa.test` | Tech Sisters cohort |
| `mentor` | Jean Habimana | `mentor@demo.songa.test` | Bootcamp & Career Compass trainer |
| `coordinator` | Claudine Mukamana | `coordinator@demo.songa.test` | Leadership Academy coordinator |
| `manager` | Patrick Niyonzima | `manager@demo.songa.test` | Supervises both Songa programs |
| `content_editor` | Grace Uwimana | `content@demo.songa.test` | Website CMS & communications |
| `finance` | Samuel Kayitare | `finance@demo.songa.test` | Finance & Scrunchies tracking |
| `admin` | Olivier Nshimiyimana | `admin@demo.songa.test` | Platform Administrator |
| `super_admin` | Demo Super Admin | `superadmin@demo.songa.test` | Full system governance |

### How to Reset Demo Data
1. Sign in or switch to **Super Administrator** (`/super-admin/backup`), click **Reset Demo Data**, type `RESET DEMO`, and confirm; **or**
2. Open browser DevTools → Application → Local Storage and delete the `songa-demo-v1` and `songa-demo-session` keys, then refresh.

---

## 4. Known Frontend-Only Limitations

- **No Persistent Server Database:** All changes exist only in the active browser's `localStorage` (`songa-demo-v1`). Opening an incognito window or switching devices starts from seed defaults unless exported/imported as JSON via `/super-admin/backup`.
- **Simulated Communications & Payments:** Newsletter campaigns, staff invites, verification resends, contact replies, and account deletion requests do **not** dispatch real emails or SMS messages (`mailto:songascholars@gmail.com` is provided for manual fallback). Scrunchies Shop does not process real online card or mobile-money payments.
- **Simulated File Storage:** Uploaded application documents, assignment attachments, receipts, and Media Library metadata store file properties locally without uploading files to cloud object storage.
- **Fictional Demonstration Figures:** Finance transactions, budgets, sample cohorts, events, and opportunity counts are demonstration records clearly labeled in the UI.
- **Client-Side Auth Boundary:** `proxy.ts` and `DashboardRouteGuard` enforce role navigation strictly on the client/edge demo cookie for UX demonstration, not cryptographic server authorization.

---

## 5. Open Items Songa Must Supply (Before Public Launch)

Referencing Section 30 of the specification:

| # | Item Needed from Songa | Current State in Build |
|---|---|---|
| 1 | Official SVG/PNG logo variants (light & dark) | `Songa Scholars Foundation Logo.png` wired into `<Logo />` and OG image |
| 2 | Confirmation of orange (`#EF863E`) vs. onboarding gold accent | Warm Orange `#EF863E` / Brand Blue `#14265B` active |
| 3 | Official LinkedIn URLs (Foundation, Girls Initiative, Leadership Academy) | Flagged `"Link coming soon"` (`#`) |
| 4 | Official Instagram handles/URLs (Foundation, Girls Initiative, Leadership Academy) | Flagged `"Link coming soon"` (`#`) |
| 5 | Phone / WhatsApp contact number (optional) | Not displayed |
| 6 | Kigali street address / office location (optional) | Displays `"Kigali, Rwanda"` only |
| 7 | Consent-cleared real program photography | Labeled placeholder/demo assets in Media Library |
| 8 | Verified founding history, leadership team, and board roster (optional) | Sections hidden via `featureFlags` until supplied |
| 9 | Real testimonials with written consent & verification | Safeguarded queue; unverified/minor quotes blocked |
| 10 | Live opportunities, upcoming 2027 event dates, and news articles | Sample/2027 planned entries labeled |
| 11 | Official program fee policy | Flagged to confirm in FAQ |
| 12 | Finalized Tech Sisters curriculum syllabus | Labeled `"Typical curriculum – to be confirmed"` |
| 13 | Finalized Core Values one-line descriptions | Flagged `"Proposed – confirm with Songa"` |
| 14 | Board-approved Privacy Notice, Terms of Use, Safeguarding, and Accessibility texts | Active template notice banner displayed on legal pages |
| 15 | Confirmed Scrunchies catalog names, colours, and RWF pricing | Sample catalog entries in Shop & Finance |
| 16 | Production domain name | Configurable via `NEXT_PUBLIC_SITE_URL` |
| 17 | NGO/Foundation registration number (if required publicly) | Omitted until supplied |

---

## 6. Steps Before Connecting a Real Backend

1. **Provision Backend & Database:** Select a managed PostgreSQL/Supabase/API backend and define schemas mirroring `public/types/index.ts`.
2. **Real Authentication & Sessions:** Replace `authService` (`public/lib/services/auth.service.ts`) and `proxy.ts` with signed HTTP-only sessions, email verification tokens, strong password hashing (Argon2/bcrypt), and mandatory MFA for staff, Admin, and Super Admin roles.
3. **Server-Side RBAC:** Replicate `can()` (`public/lib/permissions/`) and `permissionMatrix` on every backend API endpoint and database row-level policy — never rely solely on UI guards.
4. **Object Storage & Scanning:** Replace `FileUploadSimulated` and `/finance/documents` metadata stubs with signed uploads to private cloud storage + antivirus/MIME verification, with strict access controls for minor consent forms.
5. **Transactional Email Provider:** Connect Resend, Postmark, or SES to power contact confirmations, application status alerts, staff invites, and newsletter opt-in/unsubscribe flows.
6. **Legal, Data Protection & Safeguarding Sign-Off:** Complete Rwanda Data Protection and Privacy Law compliance review and obtain leadership sign-off on Privacy Notice, Terms of Use, and Youth/Minor Safeguarding policies.
7. **Backups, Monitoring & Error Tracking:** Enable automated encrypted server database backups, structured logs, uptime alerts, and consent-based analytics.
8. **Payment Integration (If Enabling Online Shop/Donations):** Integrate MTN MoMo, Airtel Money, or card checkout via an accredited payment gateway before collecting funds online.

---

## Hosting: website on Vercel, API on Render

**Vercel** (root directory `public`, default Next.js settings). Values are built in, so redeploy after a change:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_DEMO_MODE` | `false` |
| `NEXT_PUBLIC_SITE_URL` | website address |
| `NEXT_PUBLIC_API_BASE_URL` | API address + `/api/v1` |
| `NEXT_PUBLIC_SOCKET_URL` | API address |

**Render** (root directory `bakend_api`, health check `/health`):

- Build command: `npm ci --include=dev && npm run build` (without `--include=dev`, TypeScript is missing when `NODE_ENV=production`)
- Start command: `npm start`
- Everything in `bakend_api/.env.example`, with these values:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` | website address, no `/` at the end |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `none` when the domains differ; `lax` with `www.` and `api.` on one own domain |
| `SMTP_*`, `EMAIL_FROM` | email account |

- Leave `PORT`, `BACKEND_PUBLIC_URL` and `TRUST_PROXY_HOPS` empty; Render's values are used.
- File uploads: run `npm run s3:configure-cors` once with the live `FRONTEND_URL`. `CORS_ALLOWED_ORIGINS` can also list `http://localhost:3000`.
- iPhones (Safari) block cookies between different domains, so sign-in there needs one own domain for both.
