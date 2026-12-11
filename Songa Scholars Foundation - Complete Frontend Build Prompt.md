co# SONGA SCHOLARS FOUNDATION
## Complete Frontend Development Specification and Build Prompt (Version 2.0)

> This document is the single source of truth for building the Songa Scholars Foundation web platform. It merges the original frontend build prompt with the official "An Introduction for New Team Members" onboarding document. It also adds the missing details: routes, data models, demo accounts, permissions, status rules, safeguarding for minors, approved website copy, SEO, testing and acceptance criteria.
>
> Paste the whole document into your AI coding assistant, or work through it phase by phase. Every phase ends with a checklist that must pass before the next phase starts.

---

## TABLE OF CONTENTS

0. Master instruction
1. Organization facts (verified source content)
2. Brand identity and design system
3. Technology stack and project rules
4. Frontend-only restrictions and honesty rules
5. Global quality standards
6. Information architecture and complete route map
7. User roles, demo accounts and permission matrix
8. Data models (TypeScript types)
9. Status workflows
10. Mock data rules
11. Safeguarding, privacy and minors
12. Approved website copy
13. Phase 0: Project initialization and design system
14. Phase 1: Public website
15. Phase 2: Authentication and registration
16. Phase 3: Shared dashboard architecture
17. Phase 4: Applicant portal
18. Phase 5: Participant portal
19. Phase 6: Mentor / Trainer portal
20. Phase 7: Program Coordinator portal
21. Phase 8: Program Manager portal
22. Phase 9: Content Editor / Communications portal
23. Phase 10: Finance Officer portal
24. Phase 11: Administrator portal
25. Phase 12: Super Administrator portal
26. Phase 13: Shared features and integrations
27. Phase 14: SEO, performance and deployment readiness
28. Phase 15: Final quality assurance and handover report
29. Final development rules
30. Open items the organization must supply

---

# 0. MASTER INSTRUCTION – APPLY TO ALL PHASES

You are a senior frontend engineer, UI/UX designer and software architect. Build a modern, premium, responsive, accessible and fully interactive web platform for **Songa Scholars Foundation**, a youth development organization based in Kigali, Rwanda.

The platform must include:

1. A public organizational website.
2. Authentication and registration interfaces.
3. An applicant portal.
4. A participant portal.
5. A mentor / trainer portal.
6. Program coordinator and program manager dashboards.
7. A content editor / communications dashboard.
8. A finance officer dashboard.
9. An administrator dashboard.
10. A super administrator dashboard.

Work through the phases in order. Do not skip phases. At the end of every phase, run the phase checklist, fix all failures, and keep the architecture ready for the next phase.

When anything in this document is unclear, choose the option that is (a) honest to the organization's real facts, (b) safest for young users, and (c) easiest to connect to a real backend later.

---

# 1. ORGANIZATION FACTS (VERIFIED SOURCE CONTENT)

Use these facts exactly. Do not add achievements, statistics, founding dates, partner names, team members, testimonials or awards that are not listed here.

### 1.1 Identity

| Field | Value |
|---|---|
| Organization name | Songa Scholars Foundation |
| Short name | Songa |
| Location | Kigali, Rwanda |
| Official email | songascholars@gmail.com |
| Philosophy | Preparation Before Opportunity |
| Sub-brands | Songa Leadership Academy; Songa Girls Initiative |

### 1.2 What is Songa Scholars Foundation?

Songa Scholars Foundation prepares young Africans for lives of purpose, service, and impact by developing their skills, character, and leadership.

### 1.3 Why does Songa exist? (The problem)

Many young Africans have the potential to succeed but lack awareness of opportunities, adequate preparation, mentorship, guidance, skills, and networks to pursue them. Songa exists to bridge this gap by preparing young people to recognize, pursue, and maximize opportunities.

The six gaps Songa addresses (use for icons/cards on the About page):

1. Awareness of opportunities
2. Adequate preparation
3. Mentorship
4. Guidance
5. Skills
6. Networks

The three outcomes Songa prepares young people for:

1. **Recognize** opportunities
2. **Pursue** opportunities
3. **Maximize** opportunities

### 1.4 Who does Songa serve?

Young Africans aged **15–35**, particularly those from humble backgrounds, who are willing to learn, grow, and prepare for meaningful opportunities and lives of impact.

### 1.5 Vision

A generation of prepared young Africans who lead with integrity, serve with compassion, solve meaningful problems, and create opportunities that transform their communities and the continent.

### 1.6 Mission

To prepare young Africans to navigate life and opportunities.

### 1.7 Core values (in this order)

1. Hope
2. Integrity
3. Service
4. Collaboration
5. Excellence

### 1.8 Philosophy

**Preparation Before Opportunity.**

Songa believes in learning, taking ownership, serving others, working together, and multiplying impact by helping others grow.

The five philosophy principles (use as a list or icon row):

1. Learning
2. Taking ownership
3. Serving others
4. Working together
5. Multiplying impact by helping others grow

### 1.9 Programs

Songa addresses the problem through two main programs.

#### Program A: Songa Leadership Academy

- **Audience:** Young men and women.
- **Description:** Songa Leadership Academy is Songa Scholars Foundation's program for both young men and women. It prepares young Africans to develop their leadership abilities, personal skills, and readiness to pursue meaningful opportunities.
- **Mission:** Preparing young Africans to lead with clarity, confidence and purpose.
- **Activities:**

| Activity | Description | Status |
|---|---|---|
| Leadership Academy Bootcamp | Leadership and personal development | Active |
| Career Compass | Career guidance sessions in secondary schools | Active |
| Communication and Public Speaking Course | Communication and public speaking skills | Planned for 2027 |
| Career Readiness Program | Preparing young people for the world of work | Planned for 2027 |

#### Program B: Songa Girls Initiative

- **Audience:** Girls and young women.
- **Description:** Songa Girls Initiative focuses specifically on girls and young women, recognizing the unique challenges they face in accessing opportunities. It equips them with practical skills and confidence to create their own opportunities.
- **Mission:** Equipping young women with the skills and confidence to create their own opportunities.
- **Activities:**

| Activity | Description | Status |
|---|---|---|
| Tech Sisters | Front-end and back-end web development training | Active |
| Girls' Scrunchies Business | A side project supporting Songa's financial sustainability | Active (social enterprise) |

**Rule:** Never show the two 2027 activities as currently running. Always label them "Planned for 2027" or "Coming in 2027" and offer a "Notify me" (simulated) action instead of "Apply".

### 1.10 Social media

Songa has six official accounts:

| Platform | Accounts |
|---|---|
| LinkedIn | Songa Scholars Foundation; Songa Girls Initiative; Songa Leadership Academy |
| Instagram | Songa Scholars Foundation; Songa Girls Initiative; Songa Leadership Academy |

The exact URLs and handles are not in the source documents. Store them in the brand configuration as clearly marked `TODO` values (see Section 30). Until real URLs exist, link to `#` and render a tooltip "Link coming soon". Never guess a handle.

---

# 2. BRAND IDENTITY AND DESIGN SYSTEM

### 2.1 Official colors

Use only these three primary brand colors:

| Token | Hex | Use |
|---|---|---|
| `brand-blue` (Dark Blue) | `#14265B` | Dominant brand color: header, footer, sidebars, headings, hero overlays |
| `brand-orange` (Orange) | `#EF863E` | Accent: primary buttons, active states, important icons, highlights, underlines |
| `brand-white` (White) | `#FFFFFF` | Primary content background, text on dark blue |

Supporting neutrals:

| Token | Hex | Use |
|---|---|---|
| `bg-light` | `#F5F6FA` | Section backgrounds, cards on white, table stripes |
| `border` | `#E5E7EB` | Borders, dividers |
| `text-muted` | `#64748B` | Secondary text, captions, placeholders |
| `text-main` | `#1E293B` | Body text |

Derived shades (allowed because they are tints of the brand colors, not new colors):

| Token | Hex | Use |
|---|---|---|
| `brand-blue-900` | `#0E1B42` | Hover on dark blue, footer bottom bar |
| `brand-blue-700` | `#1F3A7A` | Active sidebar item background, chart series 2 |
| `brand-blue-100` | `#E6EAF4` | Light blue tint backgrounds, selected rows |
| `brand-orange-600` | `#D9702A` | Orange hover/pressed |
| `brand-orange-100` | `#FDEEE3` | Orange tint backgrounds, highlight boxes |

Status colors (functional only, used in badges, alerts and toasts, never as decoration):

| Token | Hex | Meaning |
|---|---|---|
| `success` | `#15803D` | Accepted, Completed, Present, Paid |
| `warning` | `#B45309` | Pending, Information Required, Late |
| `danger` | `#B91C1C` | Rejected, Overdue, Absent, Error |
| `info` | `#1D4ED8` | Under Review, Scheduled |
| `neutral` | `#64748B` | Draft, Withdrawn, Archived |

Contrast rules:

- White text on `#14265B` passes WCAG AA for all sizes. Use freely.
- White text on `#EF863E` does **not** reach 4.5:1 for small text. Orange buttons use **dark blue text (`#14265B`)** for normal-size labels, or white text only at 18px bold or larger. Test every combination with a contrast checker.
- Orange text on white is only allowed for large headings (24px+) or decorative elements, never for body text or links.
- Links in body text use `#14265B` with an orange underline.

> Note: the onboarding PDF uses a gold accent (around `#C9A227`). The official palette in this specification uses orange `#EF863E`. Orange is the accent for the website. If the organization confirms gold instead, change one token in `brand.config.ts`; nothing else should need to change.

### 2.2 Logo

The current logo (from the onboarding document) is:

- A diamond (a square rotated 45°) with rounded corners, drawn as an outline.
- Inside it, a flowing script letter "S".
- A wordmark beside it: "Songa Scholars" on the first line and "Foundation" on the second line, separated by a thin rule.

Implementation:

- Create `public/logo/` with `songa-logo-full.svg`, `songa-logo-full-white.svg`, `songa-mark.svg` and `songa-mark-white.svg`.
- Until the official vector files are supplied, build a simple placeholder SVG that follows the description above (outline diamond + "S" + wordmark), and mark it in the code as `PLACEHOLDER – replace with official logo`.
- Provide a `<Logo variant="full | mark" tone="dark | light" />` component.
- Sub-brand lockups: "Songa Leadership Academy" and "Songa Girls Initiative" use the same mark with the program name as the wordmark.
- Favicon and app icons: generate from `songa-mark.svg` (16, 32, 180, 192, 512 px).

### 2.3 Typography

| Role | Font | Notes |
|---|---|---|
| Headings | `Merriweather` or `Source Serif 4` (serif, Google Fonts) | Echoes the serif headings in the onboarding document |
| Body and UI | `Lato` or `Inter` (sans-serif, Google Fonts) | Lato matches the onboarding document |
| Numbers in dashboards | Body font with `tabular-nums` | Keeps tables aligned |

Load fonts with `next/font/google` (no layout shift).

Type scale (rem): 0.75 / 0.875 / 1 / 1.125 / 1.25 / 1.5 / 1.875 / 2.25 / 3 / 3.75. Body text 16px minimum on the public site, 14px minimum in dashboards. Line height 1.6 for body, 1.2 for headings.

### 2.4 Layout, spacing, shape and motion

- Spacing scale: Tailwind default (4px base).
- Container: max width 1280px public site; dashboards fluid with 24px padding (16px on mobile).
- Border radius: 8px inputs and buttons, 12px cards, 16px large feature panels, full for avatars and pills.
- Shadows: `sm` for cards, `md` for dropdowns, `lg` for dialogs only.
- Signature motif: a short orange rule (48px × 3px) under section eyebrows and headings. A numbered square badge (dark blue square, orange number), as used in the onboarding document, for numbered sections.
- Motion: 150–250ms ease-out transitions. Respect `prefers-reduced-motion` (no auto-playing carousels or parallax when it is set).
- Icons: Lucide React, 1.5px stroke, 20px default in UI, 24–32px in feature cards.

### 2.5 Photography and imagery

- Use photographs of African youth in learning, leadership and technology settings.
- Until the organization supplies its own photographs, use free-licensed stock images (for example Unsplash or Pexels) and store attribution in `lib/mock-data/media.ts`. Mark every stock image in the media library as `Stock – replace with Songa photo`.
- Never present stock photographs as photos of Songa participants or events. Do not caption stock photos with participant names.
- Every image needs meaningful `alt` text. Use `next/image` with explicit sizes.
- Use dark blue gradient overlays (`#14265B` at 60–80%) on hero images so text keeps its contrast.

### 2.6 Voice and tone

- Professional, warm, hopeful and clear. Plain English suitable for readers aged 15+.
- Address the reader as "you". Speak of the organization as "Songa" or "we".
- Avoid charity clichés and pity language. Focus on preparation, potential and agency.
- Use British/international English spelling consistently (for example "organisation" or "organization": choose **"organization"** and keep it everywhere, as the source documents do).

---

# 3. TECHNOLOGY STACK AND PROJECT RULES

### 3.1 Stack

- Next.js (current stable) with App Router and React Server Components where useful.
- React and TypeScript in `strict` mode.
- Tailwind CSS with the tokens from Section 2 in the theme.
- shadcn/ui components, re-themed to the brand tokens.
- Lucide React icons.
- React Hook Form + Zod (with `@hookform/resolvers`).
- Recharts for analytics.
- TanStack Table for data tables.
- Sonner for toast notifications.
- Zustand for global client state (auth session, demo role, notifications, mock data store), with the `persist` middleware for localStorage.
- `date-fns` (with `date-fns-tz`) for dates in the `Africa/Kigali` time zone.
- `clsx` + `tailwind-merge` (the shadcn `cn` helper).
- Testing: Vitest + React Testing Library for components; Playwright for end-to-end flows.
- Linting: ESLint (Next.js config) + Prettier. Use `tsc --noEmit` in CI.

Use current stable compatible versions. Do not add other UI libraries.

### 3.2 Locale and formatting

| Item | Rule |
|---|---|
| Language | English (UK/international). Structure all strings so Kinyarwanda and French can be added later (keep copy in `lib/content/` files, not hard-coded deep in components). |
| Time zone | `Africa/Kigali` (UTC+2) |
| Date format | `12 Mar 2027`; with time `12 Mar 2027, 14:00` (24-hour) |
| Currency | Rwandan Franc, shown as `RWF 25,000` (no decimals). Optionally show USD in finance reports as a secondary column. |
| Phone | Default country code `+250` (Rwanda). Allow any country with a searchable country-code picker. |
| Countries | Full list of African countries first (Rwanda pre-selected), then "Other". |

### 3.3 Folder structure

```
app/
  (public)/                 # Public website, shared public layout
    page.tsx                # Home
    about/
    programs/
      leadership-academy/
      girls-initiative/
    opportunities/
      [slug]/
    events/
      [slug]/
    news/
      [slug]/
    get-involved/
    shop/                   # Scrunchies showcase (no payments)
    contact/
    faq/
    privacy/
    terms/
    safeguarding/
    accessibility/
  (auth)/                   # Auth layout
    login/
    register/
    forgot-password/
    reset-password/
    verify-email/
    account-confirmed/
  (dashboard)/              # Shared dashboard layout
    applicant/
    participant/
    mentor/
    coordinator/
    manager/
    content/
    finance/
    admin/
    super-admin/
  access-denied/
  not-found.tsx
  error.tsx
  loading.tsx
  sitemap.ts
  robots.ts
components/
  ui/                       # shadcn primitives
  layout/                   # PublicHeader, PublicFooter, DashboardSidebar, DashboardHeader
  public/                   # Hero, ProgramCard, ValueCard, EventCard, ArticleCard...
  dashboard/                # StatCard, ChartCard, ActivityFeed, widgets
  forms/                    # FormField, multi-step wizard, file upload (simulated)
  shared/                   # Logo, Breadcrumbs, EmptyState, LoadingState, DemoBanner...
features/
  auth/
  programs/
  opportunities/
  applications/
  participants/
  training/
  attendance/
  assignments/
  certificates/
  events/
  content/
  newsletter/
  messages/
  finance/
  shop/
  reports/
  users/
  audit/
  settings/
lib/
  config/
    brand.config.ts         # Name, colors, contacts, socials, logo paths
    site.config.ts          # Navigation, footer links, SEO defaults
    roles.config.ts         # Role definitions + dashboard navigation per role
  mock-data/                # One file per entity, all linked by IDs
  services/                 # Mock service functions with async signatures
  permissions/              # Permission matrix + can() helper + <Can> component
  validations/              # Zod schemas
  content/                  # Approved public copy (Section 12)
  store/                    # Zustand stores
  utils/                    # Formatters (date, currency, phone), csv export
hooks/
types/
public/
  images/
  icons/
  logo/
tests/
  unit/
  e2e/
```

### 3.4 Service layer pattern (backend-ready)

Every data access goes through a service in `lib/services/`, never directly to mock files from components.

```ts
// lib/services/applications.service.ts
export interface ApplicationsService {
  list(params: ListParams & { applicantId?: string; programId?: string; status?: ApplicationStatus[] }): Promise<Paginated<Application>>;
  get(id: string): Promise<Application | null>;
  createDraft(input: ApplicationDraftInput): Promise<Application>;
  updateDraft(id: string, input: Partial<ApplicationDraftInput>): Promise<Application>;
  submit(id: string): Promise<Application>;
  changeStatus(id: string, status: ApplicationStatus, note?: string): Promise<Application>;
  withdraw(id: string): Promise<Application>;
}
```

- Mock implementations add a 300–700ms simulated delay so loading states are visible.
- Add an optional `?simulateError=1` developer flag (or a toggle in the dev role switcher) that makes services throw, so error states can be tested.
- A single `lib/services/index.ts` exports the active implementation. Swapping to a real API later means replacing one file per service.

---

# 4. FRONTEND-ONLY RESTRICTIONS AND HONESTY RULES

This project is strictly frontend-only. Do not create:

- Backend servers or API routes that store data.
- Database connections.
- Real authentication services.
- Real API integrations.
- Real email or SMS delivery.
- Real payment processing.
- Real file storage (uploads are simulated: keep file name, size and type only).

Use realistic mock data, simulated authentication, mock service functions and browser localStorage.

Honesty rules:

1. Show a slim, dismissible **"Demonstration platform – data is simulated"** banner in all dashboards, and a small "Demo" badge next to simulated figures.
2. Success messages must be honest. Write "Application saved in this demo" or "Submission simulated", never "Email sent to the coordinator".
3. The contact form, newsletter signup and event registration on the public site must say clearly that the demo does not send messages, and show the real email address `songascholars@gmail.com` as the way to reach Songa today.
4. The role switcher and permission system must be labelled "Demo permission simulation – not production security".
5. Never claim real certification, real backups, real security settings or real financial records.
6. No invented organizational achievements, statistics, testimonials, partners, donors, awards, staff names or leadership identities on the **public** website. Dashboards may use clearly fictional sample people (see Section 10).

---

# 5. GLOBAL QUALITY STANDARDS

- Responsive: mobile 320–767px, tablet 768–1023px, desktop 1024px+. Test at 320, 375, 768, 1024, 1280 and 1440px.
- Accessible to WCAG 2.2 AA: semantic HTML, landmarks, one `h1` per page, labelled form fields, visible focus rings (orange 2px outline with offset), skip-to-content link, keyboard-operable menus, dialogs that trap focus and return it on close, `aria-live` for toasts and form errors, no information carried by colour alone.
- Reusable components; no duplicated markup for the same pattern.
- Consistent layouts, breadcrumbs on every page except the home page and the dashboard home pages.
- Search, filters, sorting and pagination wherever lists can exceed 10 items.
- Every button and form works (simulated where needed). No dead links, no `href="#"` except the documented social-link placeholders.
- Loading (skeletons), empty and error states for every data view.
- Confirmation dialogs for every destructive or irreversible action.
- Professional English, realistic organizational language, no lorem ipsum.
- Print-friendly styles for reports, certificates and application previews.

---

# 6. INFORMATION ARCHITECTURE AND COMPLETE ROUTE MAP

### 6.1 Public website

| Route | Page |
|---|---|
| `/` | Home |
| `/about` | About Us |
| `/programs` | Our Programs (overview) |
| `/programs/leadership-academy` | Songa Leadership Academy |
| `/programs/girls-initiative` | Songa Girls Initiative |
| `/opportunities` | Opportunities listing |
| `/opportunities/[slug]` | Opportunity detail |
| `/events` | Events (upcoming and past) |
| `/events/[slug]` | Event detail and registration |
| `/news` | News & Stories |
| `/news/[slug]` | Article detail |
| `/get-involved` | Volunteer, mentor, partner, support (all simulated forms) |
| `/shop` | Girls' Scrunchies showcase (order enquiry by email, no payments) |
| `/contact` | Contact Us |
| `/faq` | Frequently asked questions |
| `/privacy` | Privacy notice |
| `/terms` | Terms of use |
| `/safeguarding` | Safeguarding and child protection statement |
| `/accessibility` | Accessibility statement |

Header navigation: Home · About Us · Our Programs (dropdown: Overview, Leadership Academy, Girls Initiative) · Opportunities · Events · News & Stories · Contact Us · **Login** (secondary) · **Apply Now** (orange primary).

Footer columns: About Songa (logo, one-line purpose, Kigali, email) · Explore (About, Programs, Opportunities, Events, News) · Get Involved (Volunteer, Mentor, Partner, Shop, Contact) · Legal (Privacy, Terms, Safeguarding, Accessibility) · Follow Us (LinkedIn ×3, Instagram ×3, grouped by account) · Newsletter signup (simulated) · Bottom bar: "© {current year} Songa Scholars Foundation. All rights reserved." and "Kigali, Rwanda".

### 6.2 Authentication

`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/account-confirmed`, `/access-denied`, plus the global `not-found` and `error` pages.

### 6.3 Dashboards (prefix per role)

| Role | Base route |
|---|---|
| Applicant | `/applicant` |
| Participant | `/participant` |
| Mentor / Trainer | `/mentor` |
| Program Coordinator | `/coordinator` |
| Program Manager | `/manager` |
| Content Editor | `/content` |
| Finance Officer | `/finance` |
| Administrator | `/admin` |
| Super Administrator | `/super-admin` |

Each sidebar item in Phases 4–12 becomes a route under its base, for example `/applicant/applications`, `/applicant/applications/[id]`, `/applicant/applications/new`. Shared routes inside every dashboard: `/{base}/notifications`, `/{base}/profile`, `/{base}/settings`.

A route guard (middleware + client guard) redirects:

- Not logged in → `/login?next={path}`.
- Logged in but wrong role → `/access-denied`.
- Logged in user visiting `/login` → their own dashboard.

---

# 7. USER ROLES, DEMO ACCOUNTS AND PERMISSION MATRIX

### 7.1 Roles

| # | Role | Key | Summary |
|---|---|---|---|
| 1 | Visitor | `visitor` | Public site only, no account |
| 2 | Applicant | `applicant` | Registers, applies for opportunities |
| 3 | Participant / Beneficiary | `participant` | Accesses enrolled programs and learning |
| 4 | Mentor / Trainer | `mentor` | Delivers training and mentorship |
| 5 | Program Coordinator | `coordinator` | Runs day-to-day operations of assigned programs |
| 6 | Program Manager | `manager` | Supervises programs, approves applications, reviews reports |
| 7 | Content Editor / Communications Officer | `content_editor` | Manages public website content |
| 8 | Finance Officer | `finance` | Manages financial records and reports |
| 9 | Administrator | `admin` | Manages platform operations and authorized users |
| 10 | Super Administrator | `super_admin` | Highest privileges, roles, settings, audit |

A user has exactly one active role in the demo. An applicant who is accepted and enrolled becomes a participant (show this transition in the demo: status `Enrolled` switches the account role to `participant` and shows a welcome toast).

### 7.2 Demo accounts

Show these on the login page inside a collapsible "Demo accounts" panel with a one-click "Fill" button for each. All use the same demo password `SongaDemo!2027`, which is defined once in `lib/mock-data/users.ts`, compared in memory and **never** written to localStorage.

| Role | Email | Display name (fictional) | Assignment |
|---|---|---|---|
| Applicant | applicant@demo.songa.test | Aline Uwase | 2 applications |
| Participant | participant@demo.songa.test | Eric Mugisha | Enrolled in Leadership Academy Bootcamp cohort |
| Participant (Tech Sisters) | techsister@demo.songa.test | Diane Ingabire | Enrolled in Tech Sisters cohort |
| Mentor / Trainer | mentor@demo.songa.test | Jean Habimana | Trainer for Bootcamp and Career Compass |
| Program Coordinator | coordinator@demo.songa.test | Claudine Mukamana | Coordinates Leadership Academy |
| Program Manager | manager@demo.songa.test | Patrick Niyonzima | Manages both programs |
| Content Editor | content@demo.songa.test | Grace Uwimana | Communications |
| Finance Officer | finance@demo.songa.test | Samuel Kayitare | Finance |
| Administrator | admin@demo.songa.test | Olivier Nshimiyimana | Platform admin |
| Super Administrator | superadmin@demo.songa.test | Demo Super Admin | All access |

Use the reserved `.test` domain so no real inbox can be addressed. Every demo profile shows a "Fictional demo person" tag.

### 7.3 Development role switcher

- Floating button bottom-left in dashboards, labelled "Demo: switch role", visible only when `NEXT_PUBLIC_DEMO_MODE=true`.
- Opens a sheet listing the ten roles; selecting one logs in as that demo user and redirects to the correct dashboard.
- Also contains: "Reset demo data" (with confirmation), "Simulate API errors" toggle, "Simulate slow network" toggle.

### 7.4 Permission model

Permissions are `module:action` strings. Actions: `view`, `create`, `edit`, `delete`, `approve`, `export`, `manage`.

Modules: `programs`, `opportunities`, `applications`, `participants`, `training`, `attendance`, `materials`, `assignments`, `assessments`, `certificates`, `events`, `content`, `media`, `newsletter`, `messages`, `finance`, `budgets`, `shop`, `reports`, `users`, `roles`, `staff`, `settings`, `audit`.

Scopes: `own` (records belonging to the user), `assigned` (programs/participants assigned to the user), `all`.

Default matrix (V = view, C = create, E = edit, D = delete, A = approve, X = export, M = manage; scope in brackets):

| Module | Applicant | Participant | Mentor | Coordinator | Manager | Content | Finance | Admin | Super Admin |
|---|---|---|---|---|---|---|---|---|---|
| programs | V | V (own) | V (assigned) | V (assigned) | V C E (assigned) | V E (public text) | V | V C E D | all |
| opportunities | V | V | V | V C E (assigned) | V C E A | V C E | – | V C E D | all |
| applications | V C E (own drafts) | – | – | V E, recommend (assigned) | V A X (assigned) | – | – | V A X | all |
| participants | – | V (own) | V (assigned) | V E (assigned) | V X (assigned) | – | – | V E X | all |
| training / attendance | – | V (own) | V C E (assigned) | V C E (assigned) | V X | – | – | V | all |
| materials / assignments / assessments | – | V, submit (own) | V C E D (assigned) | V (assigned) | V | – | – | V | all |
| certificates | – | V (own) | – | V (assigned) | A (assigned) | – | – | V A | all |
| events | V | V | V | V C E (assigned) | V C E | V C E D | – | V C E D | all |
| content / media / newsletter | – | – | – | – | – | V C E D A | – | V | all |
| messages (contact) | – | – | – | – | – | V E | – | V E | all |
| finance / budgets | – | – | – | – | V (budgets, assigned) | – | V C E X | V | all |
| shop (scrunchies) | – | – | – | – | – | V E (public listing) | V C E X | V | all |
| reports | – | – | V (assigned) | V X (assigned) | V X | V (content) | V X (finance) | V X | all |
| users | – | – | – | – | – | – | – | V C E, activate/deactivate | all |
| roles | – | – | – | – | – | – | – | V, assign up to Admin | M |
| staff | – | – | – | V (assigned mentors) | V E (coordinators) | – | – | V C E | all |
| settings | own profile | own profile | own profile | own profile | own profile | own profile | own profile | platform (limited) | M |
| audit | – | – | – | – | – | – | – | V | V X |

Rules:

- Coordinators **recommend**; they cannot give final approval unless the Super Administrator turns on the demo setting "Coordinators may approve applications".
- Final acceptance or rejection: Program Manager (assigned programs), Administrator or Super Administrator.
- An Administrator cannot assign the Super Administrator role to anyone, including themselves, and cannot edit or deactivate a Super Administrator.
- The last active Super Administrator cannot be deactivated or demoted.
- Implement `can(user, "applications:approve", record?)`, a `<Can permission="...">` component and a `usePermission()` hook. Hide actions the user cannot perform; if a URL is opened directly, show `/access-denied`.

---

# 8. DATA MODELS (TYPESCRIPT TYPES)

Create these in `types/`. All IDs are strings with a prefix (`usr_`, `prg_`, `act_`, `opp_`, `app_`...). All dates are ISO strings.

```ts
type RoleKey = "applicant" | "participant" | "mentor" | "coordinator" | "manager" | "content_editor" | "finance" | "admin" | "super_admin";

interface User {
  id: string; firstName: string; lastName: string; email: string;
  phone?: string; country: string; dateOfBirth?: string;
  role: RoleKey; status: "active" | "pending_verification" | "deactivated";
  avatarUrl?: string; isDemo: true; createdAt: string; lastLoginAt?: string;
  guardian?: GuardianConsent;           // required if under 18
  assignedProgramIds?: string[];        // staff
}

interface GuardianConsent {
  guardianName: string; relationship: string; guardianPhone: string; guardianEmail?: string;
  consentGiven: boolean; consentDate?: string;
}

interface Program {
  id: string; slug: "leadership-academy" | "girls-initiative" | string;
  name: string; shortName: string; audience: string; description: string; mission: string;
  status: "active" | "paused" | "archived"; managerId?: string; coordinatorIds: string[];
  activityIds: string[];
}

interface ProgramActivity {
  id: string; programId: string; name: string; description: string;
  status: "active" | "planned" | "completed"; plannedYear?: number;  // 2027 plans
  type: "bootcamp" | "school_sessions" | "course" | "training" | "social_enterprise";
}

interface Cohort {
  id: string; activityId: string; name: string; startDate: string; endDate: string;
  location: string; capacity: number; mentorIds: string[]; participantIds: string[];
  status: "upcoming" | "in_progress" | "completed";
}

interface Opportunity {
  id: string; slug: string; title: string; programId: string; activityId: string;
  category: "Training" | "Bootcamp" | "Mentorship" | "School Session" | "Volunteer" | "Course";
  summary: string; description: string; eligibility: string[]; benefits: string[];
  requirements: string[]; ageMin: number; ageMax: number; genderFocus?: "female" | "all";
  location: string; mode: "in_person" | "online" | "hybrid";
  opensAt: string; deadline: string; startDate?: string;
  status: "draft" | "open" | "closing_soon" | "closed" | "coming_soon";
  isDemo: true; coverImage?: string;
}

interface Application {
  id: string; reference: string;        // e.g. SSF-2027-0001
  applicantId: string; opportunityId: string; programId: string;
  status: ApplicationStatus; currentStep: number;
  personal: {...}; education: {...}; motivation: string; experience: {...};
  documents: UploadedDocument[];
  reviewNotes: ReviewNote[]; recommendation?: "accept" | "reject" | "waitlist";
  submittedAt?: string; updatedAt: string; history: StatusChange[];
}

type ApplicationStatus = "draft" | "submitted" | "under_review" | "information_required" |
  "accepted" | "rejected" | "waitlisted" | "withdrawn" | "enrolled";

interface UploadedDocument {
  id: string; ownerId: string; name: string; sizeBytes: number; mimeType: string;
  category: "ID / Passport" | "Academic Transcript" | "Recommendation Letter" | "CV" | "Guardian Consent" | "Other";
  uploadStatus: "uploading" | "uploaded" | "failed"; uploadedAt: string; simulated: true;
}

interface Enrollment { id: string; participantId: string; cohortId: string; status: "active" | "completed" | "withdrawn"; progressPercent: number; }
interface TrainingSession { id: string; cohortId: string; title: string; date: string; startTime: string; endTime: string; location?: string; meetingLink?: string; trainerId: string; status: "scheduled" | "completed" | "cancelled" | "rescheduled"; }
interface AttendanceRecord { id: string; sessionId: string; participantId: string; status: "present" | "absent" | "late" | "excused"; note?: string; }
interface LearningMaterial { id: string; cohortId: string; title: string; type: "pdf" | "video" | "slides" | "document" | "link"; category: string; url?: string; addedBy: string; addedAt: string; }
interface Assignment { id: string; cohortId: string; title: string; description: string; dueDate: string; maxScore?: number; createdBy: string; }
interface Submission { id: string; assignmentId: string; participantId: string; status: "not_started" | "submitted" | "late" | "graded"; submittedAt?: string; score?: number; feedback?: string; }
interface Certificate { id: string; participantId: string; cohortId: string; title: string; issuedAt?: string; status: "pending" | "approved" | "issued"; isDemo: true; }
interface Event { id: string; slug: string; title: string; category: "Bootcamp" | "Career Compass" | "Tech Sisters" | "Workshop" | "Community" | "Info Session"; description: string; date: string; startTime: string; endTime: string; location: string; mode: "in_person" | "online"; capacity?: number; registrations: number; status: "upcoming" | "past" | "cancelled"; programId?: string; isDemo: true; }
interface EventRegistration { id: string; eventId: string; name: string; email: string; phone?: string; createdAt: string; }
interface Article { id: string; slug: string; title: string; excerpt: string; body: string; category: "Announcements" | "Programs" | "Opportunities" | "Stories" | "Tech Sisters" | "Leadership"; coverImage?: string; authorId: string; status: "draft" | "scheduled" | "published" | "archived"; publishAt?: string; isDemo: true; }
interface Testimonial { id: string; personName: string; role?: string; quote: string; programId?: string; consentRecorded: boolean; verified: boolean; status: "pending" | "approved" | "hidden"; }
interface MediaItem { id: string; fileName: string; url: string; alt: string; category: string; sizeBytes: number; uploadedAt: string; source: "stock" | "songa"; attribution?: string; }
interface ContactMessage { id: string; name: string; email: string; subject: string; message: string; topic: "General" | "Programs" | "Partnership" | "Volunteering" | "Media" | "Scrunchies Order"; status: "new" | "in_progress" | "replied" | "closed"; createdAt: string; assignedTo?: string; }
interface NewsletterSubscriber { id: string; email: string; subscribedAt: string; status: "subscribed" | "unsubscribed"; }
interface Transaction { id: string; type: "income" | "expense"; category: string; amountRwf: number; date: string; programId?: string; reference?: string; description: string; attachments: UploadedDocument[]; recordedBy: string; isDemo: true; }
interface Budget { id: string; programId: string; year: number; allocatedRwf: number; }
interface Product { id: string; name: string; colour: string; priceRwf: number; stock: number; status: "available" | "out_of_stock"; image?: string; }
interface Sale { id: string; productId: string; quantity: number; unitPriceRwf: number; date: string; channel: "Event" | "Direct" | "Online enquiry"; }
interface Notification { id: string; userId: string; title: string; body: string; category: "Application" | "Training" | "Event" | "System" | "Message" | "Finance"; read: boolean; createdAt: string; link?: string; }
interface AuditLog { id: string; userId: string; action: string; module: string; timestamp: string; description: string; status: "success" | "failed"; }
interface Announcement { id: string; programId?: string; cohortId?: string; title: string; body: string; authorId: string; publishedAt: string; audience: "all_participants" | "cohort" | "staff"; }
```

---

# 9. STATUS WORKFLOWS

### 9.1 Application status machine

| From | To | Who |
|---|---|---|
| (new) | Draft | Applicant |
| Draft | Submitted | Applicant |
| Draft | (deleted) | Applicant, with confirmation |
| Submitted | Under Review | Coordinator, Manager, Admin |
| Under Review | Information Required | Coordinator, Manager, Admin |
| Information Required | Submitted | Applicant (after updating) |
| Under Review | Accepted / Rejected / Waitlisted | Manager, Admin, Super Admin (Coordinator only if the setting is on) |
| Waitlisted | Accepted / Rejected | Manager, Admin, Super Admin |
| Accepted | Enrolled | Coordinator, Manager, Admin (creates Enrollment, switches role to participant) |
| Submitted, Under Review, Information Required, Waitlisted | Withdrawn | Applicant, with confirmation |

Every change records a `StatusChange` (who, when, from, to, note), creates a notification for the applicant, and writes an audit log entry. Invalid transitions are disabled in the UI.

Badge colours: Draft (neutral), Submitted (info), Under Review (info), Information Required (warning), Accepted (success), Rejected (danger), Waitlisted (warning), Withdrawn (neutral), Enrolled (success, blue outline).

### 9.2 Other statuses

- Opportunity: Draft → Open → Closing Soon (auto, under 7 days to deadline) → Closed. "Coming Soon" for planned 2027 activities.
- Article: Draft → Scheduled → Published → Archived.
- Contact message: New → In Progress → Replied → Closed.
- Training session: Scheduled → Completed / Cancelled / Rescheduled.
- Certificate: Pending → Approved → Issued (demo).
- Account: Pending Verification → Active ↔ Deactivated.

---

# 10. MOCK DATA RULES

- One centralized, linked data set in `lib/mock-data/`; every dashboard reads the same records through services, so numbers match everywhere (for example, the admin's "Submitted applications" equals the count in the coordinator's table for all programs).
- Seed on first load into a Zustand store persisted to localStorage under the key `songa-demo-v1`. "Reset demo data" restores the seed.
- Fictional people use common Rwandan and East African names, with a "Fictional" tag. Never use the names of real Songa staff or real public figures.
- Volume guide: 60 users, 2 programs, 6 activities, 6 cohorts, 12 opportunities (at least 1 per status), 45 applications across all statuses, 30 enrollments, 40 training sessions, 300 attendance records, 25 learning materials, 12 assignments, 80 submissions, 10 certificates, 10 events (6 upcoming, 4 past), 12 articles, 4 testimonials (all `verified: false`, `status: "pending"`, shown only in the CMS), 30 media items, 25 contact messages, 40 newsletter subscribers, 120 transactions over 12 months, 6 scrunchie products, 60 sales, 50 notifications, 200 audit logs.
- Demo dates are relative to "today" (generated with date-fns at seed time) so upcoming items stay upcoming.
- Money values are realistic for a small Kigali-based youth organization and always shown with a "Demo figures" label.
- Opportunities, events and articles on the public site carry a small "Sample" badge until the Content Editor replaces them.

Sample public opportunities (all marked "Sample"):

1. Leadership Academy Bootcamp – {next cohort}: leadership and personal development, ages 15–35, Kigali, in person.
2. Career Compass – School Visit Request: secondary schools can request a career guidance session.
3. Tech Sisters – Web Development Cohort: front-end and back-end training for girls and young women.
4. Volunteer Mentor – Leadership Academy: for professionals who want to mentor.
5. Communication and Public Speaking Course – **Coming in 2027** ("Notify me").
6. Career Readiness Program – **Coming in 2027** ("Notify me").

---

# 11. SAFEGUARDING, PRIVACY AND MINORS

Songa serves people from age 15, so some users are minors. Build these protections into the frontend:

1. **Age calculation** from date of birth at registration. Under 15: block registration with a kind message explaining the 15–35 age range and pointing to the contact email. Over 35: allow registration but show a note that programs target ages 15–35.
2. **Ages 15–17:** an extra required "Parent or guardian consent" step: guardian full name, relationship, phone, optional email, and a checkbox "I confirm that my parent or guardian has agreed to me registering and applying". In the application form, a required "Guardian consent form" document upload (simulated). Show a "Minor" badge to staff and a "Guardian consent: received / missing" indicator.
3. **Data minimization for minors:** staff tables hide the date of birth and phone number of minors by default; only Coordinator (assigned), Manager, Admin and Super Admin can reveal them, and each reveal is written to the audit log.
4. **Public content:** never show photos, full names or stories of minors on the public site. Testimonials require `consentRecorded` and `verified` before they can be published; the CMS blocks publishing otherwise.
5. **Privacy consent:** registration requires agreement to the Privacy Notice and Terms. Newsletter signup requires an explicit opt-in checkbox (not pre-ticked).
6. **Cookie notice:** only if analytics are added later; the demo uses localStorage for functionality only, explained in the Privacy Notice.
7. **Safeguarding page** (`/safeguarding`): a short statement of commitment to the safety and wellbeing of young people, how to raise a concern (songascholars@gmail.com), and a note that the full policy is available on request. Mark it "Draft – to be approved by Songa leadership".
8. Legal pages (Privacy, Terms, Safeguarding, Accessibility) must carry the banner "Template text – review with Songa leadership and legal counsel before launch", and should reference Rwanda's Law No. 058/2021 relating to the protection of personal data and privacy as the applicable framework, to be confirmed by counsel.

---

# 12. APPROVED WEBSITE COPY

Keep all public copy in `lib/content/` so the Content Editor demo can edit it. Use this copy (based only on verified facts).

### 12.1 Home page

**Hero**
- Eyebrow: SONGA SCHOLARS FOUNDATION · KIGALI, RWANDA
- Headline: **Prepare Today. Lead Tomorrow.**
- Supporting text: Empowering young Africans with the skills, confidence, character and leadership to recognize opportunities, pursue their ambitions and create meaningful impact.
- Buttons: **Explore Our Programs** (→ `/programs`, orange) · **Discover Songa** (→ `/about`, white outline)

**About strip (three columns)**
- *What we do* — Songa Scholars Foundation prepares young Africans for lives of purpose, service and impact by developing their skills, character and leadership.
- *Why we exist* — Many young Africans have the potential to succeed but lack awareness of opportunities, preparation, mentorship, guidance, skills and networks. Songa bridges this gap.
- *Who we serve* — Young Africans aged 15–35, particularly those from humble backgrounds, who are willing to learn, grow and prepare for meaningful opportunities.

**Vision and mission** (two panels, dark blue with orange top border)
- Vision: A generation of prepared young Africans who lead with integrity, serve with compassion, solve meaningful problems, and create opportunities that transform their communities and the continent.
- Mission: To prepare young Africans to navigate life and opportunities.

**Our programs** (two large cards)
- *Songa Leadership Academy* — For young men and women. Preparing young Africans to lead with clarity, confidence and purpose. Includes: Leadership Academy Bootcamp · Career Compass · Coming in 2027: Communication and Public Speaking Course, Career Readiness Program. → Learn more
- *Songa Girls Initiative* — For girls and young women. Equipping young women with the skills and confidence to create their own opportunities. Includes: Tech Sisters · Girls' Scrunchies Business. → Learn more

**Our philosophy** (full-width dark blue band)
- Eyebrow: OUR PHILOSOPHY
- Title: **Preparation Before Opportunity**
- Text: Songa believes in learning, taking ownership, serving others, working together, and multiplying impact by helping others grow.

**Core values** (five cards with icons)
- Hope (Sunrise icon) — We believe every young person's potential is worth preparing.
- Integrity (ShieldCheck) — We do what is right, honestly and consistently.
- Service (HeartHandshake) — We grow so that we can serve others and our communities.
- Collaboration (Users) — We achieve more by learning and working together.
- Excellence (Award) — We give our best in preparation and in everything we do.

> The one-line value descriptions are proposed copy. Mark them in the CMS as "Proposed – confirm with Songa".

**Featured opportunities** — three sample opportunity cards with a "Sample" badge, status pill and deadline. → View all opportunities

**Upcoming events** — three sample event cards (date block, title, location, mode). → View all events

**Impact stories** — Title: "Stories of Preparation". If no verified testimonials exist (default), show an elegant empty state: "Our participants' stories are coming soon. We only share stories with the full consent of the people in them." with a "Share your Songa story" link to `/contact?topic=Stories`.

**Call to action** (orange-accented band)
- Title: **Your journey of growth and impact starts with preparation.**
- Buttons: Apply Now · Get Involved

### 12.2 About page sections

Overview · Why Songa exists (six-gap grid from 1.3, and the Recognize → Pursue → Maximize flow) · Who we serve · Vision · Mission · Philosophy (with the five principles) · Core values · Our approach to youth development (Prepare skills · Build character · Develop leadership · Connect to opportunities · Multiply impact, each with one sentence derived from the facts) · Our programs (links) · Contact CTA.

Do not add a "Team" or "Our story/history" section until the organization supplies verified content. Add the components ready for it, but hide them behind a content flag.

### 12.3 FAQ (starter content, editable)

1. **Who can join Songa programs?** Young Africans aged 15–35, particularly those from humble backgrounds, who are willing to learn and grow. Some activities, such as Tech Sisters, are for girls and young women.
2. **Where is Songa based?** Kigali, Rwanda.
3. **What programs does Songa run?** Songa Leadership Academy (Leadership Academy Bootcamp and Career Compass) and Songa Girls Initiative (Tech Sisters and the Girls' Scrunchies Business).
4. **Do I need to pay to apply?** Each opportunity page states its requirements. Contact Songa if anything is unclear. *(Flag: confirm fees policy with Songa.)*
5. **I am under 18. Can I apply?** Yes, if you are 15–17, with the consent of your parent or guardian.
6. **Can my school host a Career Compass session?** Yes. Use the contact form and choose "Programs", or email songascholars@gmail.com.
7. **How can I volunteer or become a mentor?** Visit Get Involved.
8. **How can I buy a Songa scrunchie?** Visit the Shop page and send an order enquiry. Purchases support Songa's financial sustainability.
9. **When will the Communication and Public Speaking Course and Career Readiness Program start?** They are planned for 2027. Use "Notify me" on their pages.
10. **How do I contact Songa?** Email songascholars@gmail.com or follow us on LinkedIn and Instagram.

---

# PHASE 0: PROJECT INITIALIZATION AND DESIGN SYSTEM

Build the complete foundation. Do not build the real pages yet.

1. Initialize Next.js (App Router, TypeScript strict, ESLint, `src/` not required).
2. Configure Tailwind with all tokens from Section 2 (colors, fonts, radius, shadows).
3. Install and theme shadcn/ui (button, card, badge, dialog, alert-dialog, sheet, dropdown-menu, input, textarea, select, checkbox, radio-group, switch, tabs, table, tooltip, popover, calendar, command, avatar, separator, skeleton, progress, breadcrumb, pagination, form, accordion, scroll-area).
4. Configure Lucide React, Sonner (`<Toaster />` in root layout, top-right desktop, bottom mobile), fonts via `next/font`.
5. Create `brand.config.ts`, `site.config.ts`, `roles.config.ts`.
6. Create the full folder structure (Section 3.3), types (Section 8), Zod schema stubs, service interfaces, permission helpers and the seeded mock-data store.
7. Create utilities: `formatDate`, `formatDateTime`, `formatRwf`, `formatPhone`, `calculateAge`, `exportToCsv`, `generateReference`, `slugify`, `cn`.
8. Create reusable components:

| Component | Notes |
|---|---|
| `Logo` | full/mark, dark/light |
| `PrimaryButton` | orange, dark blue label, loading state, icon slot |
| `SecondaryButton` | dark blue outline / white outline on dark |
| `PageHeader` | title, description, breadcrumbs, actions slot |
| `SectionHeading` | eyebrow + title + orange rule, for public pages |
| `Breadcrumbs` | auto from route config, overridable |
| `StatCard` | label, value, trend, icon, "Demo" badge option |
| `ChartCard` | Recharts wrapper using brand palette, empty/loading |
| `DataTable` | TanStack: sort, global search, column filters, pagination, row selection, row actions, column visibility, CSV export, responsive card view under 768px |
| `SearchInput` | debounced 300ms, clear button |
| `FilterDropdown` | single/multi select with counts |
| `StatusBadge` | maps every status in Section 9 to label + colour |
| `EmptyState` | icon, title, text, action |
| `LoadingState` | skeleton variants: table, cards, detail, form |
| `ErrorState` | message + retry |
| `ConfirmationDialog` | destructive and normal variants, typed confirmation option |
| `FormField` | label, hint, error, required marker, wraps RHF controller |
| `FileUploadSimulated` | drag-and-drop, type/size checks (PDF, JPG, PNG; max 5 MB), fake progress |
| `MultiStepWizard` | step indicator, next/back, save draft, per-step validation |
| `PagePagination` | page numbers, page size selector |
| `NotificationDropdown` | unread count, list, mark all read |
| `UserAvatar` | image or initials on dark blue |
| `DashboardSidebar` / `DashboardHeader` | see Phase 3 |
| `DemoBanner` / `DemoBadge` | honesty markers |
| `Can` | permission gate |
| `CalendarView` | month/week view for sessions and events |

9. Create a `/dev/components` page (only in demo mode) showing every component and state, used as a visual check.

**Phase 0 checklist:** `npm run build`, `npm run lint` and `tsc --noEmit` pass; component gallery renders at all breakpoints; tokens match Section 2; contrast checks pass.

---

# PHASE 1: COMPLETE PUBLIC WEBSITE

Build every public route in Section 6.1 using the copy in Section 12.

1. **Header:** sticky, white background with dark blue text, becomes compact on scroll; Programs dropdown; Login + Apply Now; mobile: hamburger opening a full-height sheet with the same links and focus trap. Active link indicator in orange.
2. **Home page:** sections A–K exactly as in Section 12.1, plus the footer.
3. **About Us:** Section 12.2.
4. **Programs overview:** intro, the problem → solution story, two detailed program cards, comparison of who each program serves, list of activities with status pills, CTA.
5. **Leadership Academy page:** hero with program lockup; overview; mission; activity sections for Bootcamp and Career Compass (each: what it is, who it is for, what you gain, how to join); a "Coming in 2027" section for the Communication and Public Speaking Course and the Career Readiness Program with "Notify me" (simulated, stores email in demo state); benefits; eligibility (ages 15–35, young men and women, willingness to learn and grow); a "For schools" box for Career Compass; related opportunities; Apply CTA.
6. **Girls Initiative page:** overview including the unique challenges girls and young women face in accessing opportunities; mission; Tech Sisters (front-end and back-end web development: what participants learn, for example HTML, CSS, JavaScript, a front-end framework, back-end basics and databases, shown as "Typical curriculum – to be confirmed"); Girls' Scrunchies Business (how it supports Songa's financial sustainability and builds practical business skills; link to Shop); skills development; ways to participate; Apply CTA.
7. **Opportunities:** grid/list toggle, search, filters (program, category, status, mode), sort (deadline, newest), pagination, status indicators, deadline countdown ("Closes in 5 days"), "Sample" badges. **Detail page:** summary, description, eligibility, benefits, requirements, key dates, location/mode, share buttons (copy link), Apply CTA (→ login/register if logged out, → application wizard pre-filled with this opportunity if logged in as applicant), "Coming in 2027" variant with Notify me.
8. **Events:** tabs Upcoming / Past, category filter, calendar and list views. **Detail page:** date, time (Kigali time), location, description, capacity bar, registration form (name, email, phone, consent) with honest simulated confirmation, "Add to calendar" (.ics download generated in the browser).
9. **News & Stories:** featured article, category chips, search, pagination (9 per page). **Article page:** cover, category, date, author (role title only on the public site, for example "Songa Communications"), body with rich text, share, related articles.
10. **Get Involved:** cards for Volunteer, Become a Mentor, Partner with Songa, Support our work, Buy a scrunchie. Each has a short simulated form or a mailto link. No real donation processing: "Support our work" says "Online giving is coming soon. To support Songa today, email songascholars@gmail.com."
11. **Shop (Scrunchies):** product grid (sample products with "Sample" badge), each with colour and price in RWF, and an "Order enquiry" button that opens a form (name, phone, email, products, quantities) with honest simulated confirmation and the email address. Explain that proceeds support Songa's financial sustainability.
12. **Contact:** form (name, email, phone optional, topic select, subject, message, consent) with Zod validation and honest confirmation; contact details (email, Kigali, Rwanda); an embedded map is optional (static image of Kigali or a link to a map; no API key required); social links grouped by account; FAQ accordion (Section 12.3); `?topic=` pre-selects the topic.
13. **FAQ, Privacy, Terms, Safeguarding, Accessibility** pages (Section 11 rules).
14. **404 and error pages** in brand style with links home and to Contact.

**Phase 1 checklist:** every link works; every form validates and shows honest feedback; Lighthouse ≥ 90 for Performance, Accessibility, Best Practices and SEO on Home, Programs and an Opportunity page; no invented facts on any public page; 2027 activities never shown as active.

---

# PHASE 2: AUTHENTICATION AND REGISTRATION INTERFACES

Pages: Login, Registration, Forgot password, Reset password, Email verification, Account confirmation, Access denied, Not found. Use a split layout: dark blue brand panel (logo, philosophy line, values) and a white form panel; on mobile, only the form with the logo above it.

**Registration** (React Hook Form + Zod):
- First name, last name (required, 2–50 chars).
- Email (valid format, unique in the demo store).
- Phone with country code (default +250; Rwandan numbers validated as 9 digits after the code, starting with 7).
- Country (searchable select).
- Date of birth (date picker; age calculated live with Section 11 rules).
- Password (min 8, upper, lower, number, symbol) with strength meter and show/hide.
- Confirm password (must match).
- Guardian consent step (only for ages 15–17).
- Consent checkboxes: Privacy Notice and Terms (required); newsletter (optional, unticked).
- Submit → simulated "verification email" screen saying clearly: "In this demo no email is sent. Click below to simulate verifying your email." → Account confirmed → Applicant dashboard.

**Login:** email, password, remember me (keeps the session in localStorage for 30 days, otherwise sessionStorage), forgot password link, submit, demo accounts panel (Section 7.2). Wrong credentials: generic error "Email or password is incorrect". Lock the form for 30 seconds after 5 failed attempts (demo).

**Forgot / reset password:** simulated flow with honest messages and a "Simulate opening the reset link" button.

**Simulated authentication:**
- `authService.login / logout / register / verifyEmail / requestPasswordReset / resetPassword / getSession`.
- Session stored as `{ userId, role, expiresAt }` only. Never store passwords (demo or user-created) in localStorage; for user-created demo accounts store only a salted SHA-256 hash generated in the browser and label this as demo-only.
- Centralized role definitions and navigation in `roles.config.ts`.
- Logout clears the session, shows a toast and returns to `/login`.
- Development-only role switcher (Section 7.3).
- Middleware route protection (Section 6.3).

**Phase 2 checklist:** all ten demo accounts log in and land on the correct dashboard; a minor's registration requires guardian consent; under-15 is blocked; protected routes redirect correctly; no password appears in localStorage (check DevTools).

---

# PHASE 3: SHARED DASHBOARD ARCHITECTURE

Build one dashboard shell used by all nine internal roles.

- **Sidebar:** dark blue (`#14265B`), white text, orange left bar + `brand-blue-700` background for the active item, section groups, role name and program scope at the top, collapsible to icons (state remembered), tooltip labels when collapsed. Mobile: drawer (sheet) opened from the header.
- **Header:** white, page title, breadcrumbs, global search (⌘K / Ctrl+K command palette searching role-permitted records and pages), notifications dropdown with unread count, profile menu (My Profile, Settings, Switch role – demo only, Logout).
- **Content:** white background, light grey (`#F5F6FA`) cards area, 24px gutters.
- **Demo banner** at top (dismissible per session).
- **Menus** come from `roles.config.ts`; items the role cannot access are never rendered.
- **Reusable widgets:** StatCard row, ChartCard, ActivityFeed, UpcomingList, QuickActions, ProgressRing, MiniCalendar, AnnouncementsList.
- **Shared pages for every role:** Notifications (list, filters by category, mark read/all), Profile (Section Phase 13.5), Settings (notification preferences, display preferences: compact tables, reduced motion).
- Charts use the brand palette in order: `#14265B`, `#EF863E`, `#1F3A7A`, `#F4B183`, `#64748B`.

**Phase 3 checklist:** shell looks identical across roles; keyboard navigation through sidebar and header works; mobile drawer works at 320px; command palette only finds permitted items.

---

# PHASE 4: APPLICANT DASHBOARD

Sidebar: Dashboard · Explore Programs · Opportunities · My Applications · My Documents · Notifications · My Profile · Help & Support · Logout.

- **Dashboard:** welcome ("Welcome, Aline"), profile completeness meter, stat cards (available opportunities, submitted applications, under review, accepted), recent activity, upcoming deadlines (from open opportunities), "Continue your draft" card, guardian consent reminder if a minor without consent.
- **Explore Programs:** program cards → program detail (activities with status, requirements, eligibility) → Start application. Search and category filter.
- **Opportunities:** same data as the public listing plus "Already applied" markers and eligibility check against the applicant's age and gender focus (show a polite note if not eligible).
- **Application wizard** (7 steps, autosave draft every 10 seconds and on step change):
  1. Personal information (pre-filled from profile; guardian details for minors).
  2. Education background (current level: Secondary / TVET / University / Graduate / Not in school; school or institution; year/level; subjects or field; highest qualification).
  3. Program selection (opportunity, program, activity; preferred cohort; mode; how they heard about Songa).
  4. Motivation statement (why this opportunity; what they hope to gain; how they will use it to serve others: 150–500 words each with a live counter).
  5. Relevant experience and skills (leadership roles, volunteering, skills checklist, for Tech Sisters: prior coding experience level and device/internet access).
  6. Supporting documents (simulated upload; required list depends on opportunity; guardian consent form required for minors).
  7. Review and submission (read-only summary with "Edit" per section, declaration checkbox "The information I have provided is true", submit).
  - Actions: Save as draft, Edit draft, Preview (print-friendly), Submit (confirmation dialog), Confirmation page with reference `SSF-{year}-{0001}` and "What happens next" timeline.
- **My Applications:** table (reference, program, opportunity, submission date, status, last updated, actions: view, edit draft, withdraw, respond to information request, delete draft). Detail page with status timeline and messages from reviewers.
- **My Documents:** table/cards with name, category, date, size, simulated upload status; replace and delete (confirmation).
- **Notifications:** cards, filters, mark as read.
- **My Profile:** personal, contact, education, guardian (if minor), password change demo, account deletion request (simulated, confirmation).
- **Help & Support:** FAQ, application tips, contact form (simulated) and email.

**Phase 4 checklist:** complete an application end-to-end; draft persists after reload; status changes from staff dashboards appear here with a notification.

---

# PHASE 5: PARTICIPANT / BENEFICIARY DASHBOARD

Sidebar: Dashboard · My Programs · Training Schedule · Learning Resources · Assignments · My Progress · Attendance · Announcements · Certificates · Feedback · Notifications · My Profile.

- **Dashboard:** welcome, enrolled programs, next session card (with countdown and location/link), attendance rate ring, learning progress bar, recent announcements, pending assignments.
- **My Programs:** cards with program, activity, cohort, description, assigned trainer, start/end date, completion status and progress.
- **Training Schedule:** calendar (month/week) and list views; session title, date, start–end time, location or online link, trainer, status; "Add to calendar" (.ics).
- **Learning Resources:** filter by type (PDF, video, slides, document, link), category and cohort; search; preview dialog (simulated viewer); mark as completed.
- **Assignments:** list with title, description, due date, status, score and feedback; submission form (text + simulated file); late flag.
- **My Progress:** progress over time chart, completed activities, attendance breakdown, assessment overview (scores per assignment).
- **Attendance:** personal attendance record with filters and summary.
- **Announcements:** program and cohort announcements.
- **Certificates:** gallery with a branded certificate preview (logo, participant name, program, cohort, date, "DEMONSTRATION – NOT A VALID CERTIFICATE" watermark), simulated download (print to PDF from the browser).
- **Feedback:** session and program feedback form (rating 1–5, what went well, what could improve, anonymous option) with history.
- **Notifications** and **My Profile** (shared).

**Phase 5 checklist:** data matches the mentor's and coordinator's views of the same participant; assignment submission updates the mentor's review queue.

---

# PHASE 6: MENTOR / TRAINER DASHBOARD

Sidebar: Dashboard · My Programs · My Participants · Training Sessions · Attendance · Learning Materials · Assignments · Assessments · Progress Reports · Messages · Notifications · My Profile.

- **Dashboard:** assigned programs and cohorts, participant count, upcoming sessions, pending assessments, attendance summary chart, recent activity.
- **My Programs:** assigned cohorts with schedule and participants.
- **My Participants:** table (name, program, cohort, enrollment status, attendance %, progress %, minor badge, actions: view profile, message, add note).
- **Training Sessions:** list + calendar; create, edit, reschedule (requires reason), cancel (confirmation, notifies participants in the demo).
- **Attendance:** choose session → roster with Present / Absent / Late / Excused (keyboard shortcuts P/A/L/E), "Mark all present", notes; summaries with date filters.
- **Learning Materials:** add, edit, categorize, preview, remove (confirmation).
- **Assignments:** create with deadline and max score; review submissions; record feedback and scores.
- **Assessments:** rubric-based assessment of participants (for example Communication, Leadership, Teamwork, Technical skills, 1–5) with notes.
- **Progress Reports:** per participant and per cohort, printable and CSV export, labelled demo.
- **Messages:** simple inbox/threads with participants and coordinators (in-app simulated messages only).

---

# PHASE 7: PROGRAM COORDINATOR DASHBOARD

Sidebar: Dashboard · Assigned Programs · Applications · Participants · Training Sessions · Mentors & Trainers · Events · Attendance · Announcements · Program Reports · Notifications · Profile.

- **Dashboard:** assigned programs, total applicants, participants, upcoming sessions, assigned mentors, pending reviews, applications by status chart, recent activity.
- **Assigned Programs:** only assigned programs with activities, cohorts and key dates.
- **Applications:** table with filters (opportunity, status, age group, minor, date); detail page with all answers, documents, review notes, recommendation (Accept / Reject / Waitlist with reason), request more information (message to applicant), forward to decision-maker. No final approval unless the demo setting is on (Section 7.4).
- **Participants:** view, update permitted records, attendance and progress monitoring, assign mentors (confirmation), enroll accepted applicants into cohorts.
- **Training Sessions / Events / Announcements:** create and manage for assigned programs.
- **Mentors & Trainers:** list with assigned cohorts and load; assign/unassign.
- **Attendance:** cohort-level attendance with trends.
- **Program Reports:** applications, enrollment, attendance, training activities, participant progress; filters by date and cohort; charts; CSV and print.

---

# PHASE 8: PROGRAM MANAGER DASHBOARD

Sidebar: Dashboard · My Programs · Program Coordinators · Applications · Participants · Activities · Program Budgets · Performance Reports · Program Evaluation · Notifications · Profile.

- **Dashboard:** programs under management, applicant totals, enrollment totals, completion rate, upcoming activities, program performance charts (applications vs. capacity, attendance trend, completion by cohort), pending approvals queue.
- **Program supervision:** view programs; create demo program/activity/cohort records; edit details; manage assigned coordinators; schedules; performance.
- **Applications:** final decisions (Accept / Reject / Waitlist, single and bulk with confirmation), view coordinator recommendations.
- **Activities:** all activities including 2027 plans, with status changes (Planned → Active only when the manager confirms launch).
- **Program Budgets:** read-only view of allocated, spent and remaining per program (data from Finance).
- **Program Evaluation:** per program/activity: objectives, activities, expected outcomes, progress indicators (with target and current demo values), evaluation notes, recommendations; status Draft/Final.
- **Performance Reports:** applications, enrollment, attendance, completion, activities, budget summaries; CSV and print.

---

# PHASE 9: CONTENT EDITOR / COMMUNICATIONS DASHBOARD

Sidebar: Dashboard · Website Pages · News & Articles · Events · Program Content · Opportunities · Testimonials · Media Library · Homepage Banners · Newsletter · Contact Messages · Profile.

- **Dashboard:** published and draft articles, upcoming events, published opportunities, pending content (needs review, unverified testimonials), recent contact messages.
- **Website Pages:** structured editors (not free HTML) for Home sections, About, Vision and mission, Core values, Program descriptions, FAQ, Contact information, Social links. Changes save to the demo store and appear on the public site immediately (demo). Show "Last edited by / at". Vision, mission, values and philosophy fields show a warning: "Official organizational statement – change only with leadership approval."
- **News & Articles:** create, edit (rich text editor with headings, lists, links, images from the media library), save draft, preview, publish, schedule (date/time picker; auto-publishes when the time passes in the demo), categories, archive, delete (confirmation).
- **Events:** create, edit, publish, cancel, manage descriptions and images, view registrations, export registrations CSV.
- **Program Content:** edit public text for programs and activities; set activity status label (Active / Coming in 2027).
- **Opportunities:** create and publish public opportunity pages.
- **Testimonials:** add, edit, mark consent recorded, mark verified, approve; publishing is blocked until both consent and verification are recorded; minors' testimonials cannot be published.
- **Media Library:** grid/list, search, category filter, image previews, file name, size, upload date, alt text (required), source (stock/Songa) and attribution, simulated upload, delete (warn if in use).
- **Homepage Banners:** manage hero image, headline, supporting text and buttons; optional announcement bar (on/off, text, link, dates).
- **Newsletter:** subscribers list (search, export CSV, unsubscribe), drafts with editor, preview (desktop/mobile), "Send" clearly simulated ("Marked as sent in this demo – no emails were delivered").
- **Contact Messages:** table with New / In Progress / Replied / Closed, assign, internal notes, reply composer (simulated, opens a `mailto:` from songascholars@gmail.com as an alternative), filter by topic (including Scrunchies Order).

---

# PHASE 10: FINANCE OFFICER DASHBOARD

Sidebar: Dashboard · Financial Overview · Income · Expenses · Transactions · Program Budgets · Business Activities · Financial Reports · Documents · Notifications · Profile.

All figures display a "Fictional demonstration data" label.

- **Dashboard:** total income, total expenses, available balance, monthly income vs. expenses chart (12 months), budget utilization by program, recent transactions.
- **Financial Overview:** year selector, income by category (donations, grants, scrunchies sales, event income, other), expenses by category (training materials, venue and logistics, transport, communications, equipment, staff stipends, other), by program.
- **Income:** record income (category, date, amount RWF, source/reference, description, attachment), history table with filters and export.
- **Expenses:** record expense (category, program assignment, date, amount, payee, description, simulated receipt attachment), approval status (Pending / Approved – demo), history.
- **Transactions:** combined ledger, search, filters, sort, export CSV.
- **Program Budgets:** program, year, allocated, recorded expenses, remaining, utilization bar with warning at 80% and danger at 100%; edit allocations.
- **Business Activities (Girls' Scrunchies Business):** products (name, colour, price, stock), sales entries, business expenses, revenue and margin summary, inventory overview with low-stock alerts. Note: "Simple tracking for a side project – not a full accounting system."
- **Financial Reports:** income, expenses, monthly summary, program budget report, transaction history; date range; print and CSV export.
- **Documents:** simulated financial document store (receipts, reports) with categories.

---

# PHASE 11: ADMINISTRATOR DASHBOARD

Sidebar: Dashboard · User Management · Role Management · Program Management · Applications · Participants · Staff Management · Events · Opportunities · Website Content · Contact Messages · Reports · System Activity · Settings.

- **Dashboard:** total users, applicants, participants, staff, active programs, submitted applications, pending reviews, users by role chart, recent activity.
- **User Management:** table with search, role filter, status filter; view profile; activate/deactivate (confirmation); edit permitted info; assign roles up to Administrator; resend verification (simulated); invite staff (simulated).
- **Role Management:** list roles with permission summaries (read-only matrix view); manage assignments within authority; Super Admin role cannot be assigned or edited here.
- **Program Management:** create, edit, update descriptions, categories, status; view program participants.
- **Applications / Participants / Events / Opportunities / Website Content / Contact Messages:** full management views reusing feature components.
- **Staff Management:** program managers, coordinators, mentors, trainers, communications and finance staff; assignments to programs/cohorts.
- **Reports:** organization-wide operational reports with charts and CSV.
- **System Activity:** activity log table (user, action, module, date, time, description), filters and export.
- **Settings:** platform preferences within admin scope (organization contact display, default page sizes, application deadlines reminder days).

---

# PHASE 12: SUPER ADMINISTRATOR DASHBOARD

Sidebar: Overview · All Users · Roles & Permissions · Programs · Applications · Organization Management · Staff & Teams · Financial Overview · Reports & Analytics · Website Management · Notifications · Audit Logs · System Settings · Backup & Data Management · Profile.

- **Overview:** total users, distribution by role (donut), total programs, applications by status, participants, program activity, financial summary (demo), system activity.
- **All Users:** create staff accounts, edit, assign/revoke any role (including Super Admin, with typed confirmation), activate/deactivate; last-Super-Admin protection.
- **Roles & Permissions:** editable permission matrix (modules × actions × roles, with scope); changes apply instantly in the demo; "Reset to default"; demo settings such as "Coordinators may approve applications".
- **Organization Management:** organization details, vision, mission, core values, philosophy, program structure, official contact details, social links, branding (logo upload simulated, accent colour preview limited to brand tokens).
- **Financial Overview / Reports & Analytics / Website Management:** read and manage across modules.
- **Audit Logs:** user, action, module, timestamp, description, status; filters; export CSV.
- **System Settings (demo):** platform preferences, notification settings, authentication settings (password policy, session length, lockout), data management, backup configuration. Every screen shows "Demonstration settings – no server configuration is changed."
- **Backup & Data Management:** export the whole demo dataset as JSON, import a JSON dataset (validated with Zod), reset demo data. Never claim a server backup was made.

---

# PHASE 13: SHARED FEATURES AND FUNCTIONAL INTERACTIONS

1. **Notification center:** list, unread count, mark as read / all read, categories, preferences (per category on/off), deep links to the related record.
2. **Search:** role-appropriate global command palette; per-table search.
3. **Data tables:** sorting, search, filtering, pagination, row actions, bulk actions where useful, responsive card layout on mobile, empty and loading states, persisted table preferences.
4. **Export:** CSV export for authorized records (UTF-8 with BOM so Excel opens it correctly; filename `songa-{module}-{yyyy-mm-dd}.csv`); print views.
5. **User profile:** profile details, avatar upload preview, personal info, contact info, password change demo, account preferences.
6. **Reusable dialogs:** create, edit, delete confirmation, view details, approval confirmation, success and error feedback.
7. **Frontend state consistency:**
   - Creating a program updates every program list.
   - Submitting an application updates the applicant dashboard, coordinator queue and admin counts.
   - Changing an application status updates the applicant's view and sends a notification.
   - Enrolling an applicant creates a participant record and enrollment.
   - Marking notifications read updates unread counts everywhere.
   - Editing a profile updates the avatar and name in the header.
   - Publishing an article or editing website content updates the public site.
   - Recording a scrunchie sale updates finance totals and stock.
8. **Role-based navigation:** each role only sees its own interface and permitted actions.
9. **Audit logging:** every create/edit/delete/approve/export/role change writes an audit entry.

---

# PHASE 14: SEO, PERFORMANCE AND DEPLOYMENT READINESS

- Metadata API for every public page: title pattern `{Page} | Songa Scholars Foundation`, description, canonical URL, Open Graph and Twitter cards with a branded OG image (dark blue with logo and page title, generated with `next/og`).
- `sitemap.ts` (public routes and published slugs) and `robots.ts` (disallow dashboards and auth).
- JSON-LD `NGO` / `Organization` schema on the home page (name, email, address locality Kigali, country RW, sameAs social links once supplied).
- Dashboards and auth pages: `noindex`.
- Performance: `next/image`, font optimization, route-level code splitting, lazy-load charts, no layout shift; target Lighthouse ≥ 90 on public pages on mobile.
- Assume users on mobile data in Rwanda: keep the home page under about 1 MB on first load, compress images (WebP/AVIF), avoid heavy animation libraries.
- Environment variables: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_DEMO_MODE`.
- README: setup, scripts, demo accounts, architecture, how to replace mock services with a real API, how to replace the logo and photos.
- Ready to deploy on Vercel (or any Node host) with `npm run build`.

---

# PHASE 15: FINAL QUALITY ASSURANCE AND HANDOVER REPORT

### Design review
Brand consistency, typography, colour contrast (every text/background pair), spacing, card layouts, buttons, forms, icons, image treatment.

### Responsive review
Mobile 320–767px, tablet 768–1023px, desktop 1024px+; no horizontal scroll; tables switch to cards on mobile; touch targets at least 44×44px.

### Functional review (Playwright end-to-end tests for each)
Public navigation · contact form · event registration · registration (adult and minor) · login (all ten roles) · role switching · dashboard navigation · application wizard and submission · status change flow (coordinator recommend → manager accept → enroll → participant view) · data table filtering, search, pagination · dialogs · notifications · profile editing · CSV export · content publishing reflected on public site · scrunchie sale reflected in finance · logout · access denied for wrong role.

### Accessibility review
Keyboard-only walkthrough of every page type; screen reader check (NVDA or VoiceOver) of header, forms, tables and dialogs; axe-core automated scan with zero serious/critical issues; focus states; semantic HTML; reduced motion.

### Content and honesty review
No invented statistics, testimonials, partners or staff on public pages; 2027 activities labelled; all demo data labelled; all simulated actions describe themselves honestly; legal pages carry the template banner.

### Code review
No TypeScript, build, lint or console errors; no broken links (run a link checker); no missing pages; no duplicated components; no unnecessary dependencies; consistent styling; no secrets in the code; no passwords in storage.

### Handover report (create `HANDOVER.md`)
1. Completed features per phase.
2. Screenshots of key pages (desktop and mobile).
3. Demo accounts and how to reset data.
4. Known limitations.
5. Open items Songa must supply (Section 30).
6. Steps before connecting a real backend: choose backend and database; real authentication (for example email verification, password hashing, sessions, MFA for staff); server-side authorization mirroring the permission matrix; file storage with virus scanning; transactional email provider; data protection compliance review under Rwandan law; safeguarding policy approval; backups and monitoring; analytics with consent; payment provider (for example MTN MoMo / Airtel Money / card) if donations or shop sales go online.

---

# 29. FINAL DEVELOPMENT RULES

- Do not skip phases.
- Do not rebuild completed pages unnecessarily.
- Before each new phase: inspect the existing project, understand its structure, reuse existing components, preserve completed functionality, implement only the new phase and necessary integrations, and test the affected routes.
- Keep every organizational fact identical to Section 1. If a fact is missing, leave a clearly marked placeholder and list it in Section 30; never invent it.
- Maintain a professional, consistent, production-oriented frontend throughout.

---

# 30. OPEN ITEMS THE ORGANIZATION MUST SUPPLY

| # | Item | Used in | Placeholder until supplied |
|---|---|---|---|
| 1 | Official logo files (SVG/PNG, light and dark) | Header, footer, favicon, certificates | Simple SVG following the logo description |
| 2 | Confirmation of accent colour (orange `#EF863E` vs. the gold used in the onboarding PDF) | Whole design system | Orange |
| 3 | LinkedIn URLs for the three accounts | Footer, Contact, JSON-LD | `#` with "Link coming soon" |
| 4 | Instagram handles/URLs for the three accounts | Footer, Contact, JSON-LD | `#` with "Link coming soon" |
| 5 | Phone/WhatsApp number (optional) | Contact | Not shown |
| 6 | Street address or office location in Kigali (optional) | Contact, map | "Kigali, Rwanda" only |
| 7 | Real photographs with consent | Hero, programs, events, news | Licensed stock, labelled |
| 8 | Founding year, history, team and board (optional) | About | Sections hidden |
| 9 | Verified testimonials with written consent | Impact stories | Empty state |
| 10 | Real opportunities, events and articles | Public listings | "Sample" items |
| 11 | Program fees policy (if any) | FAQ, opportunity pages | FAQ flagged "confirm" |
| 12 | Tech Sisters curriculum | Girls Initiative page | "Typical curriculum – to be confirmed" |
| 13 | Value descriptions (one line each) | Home, About | Proposed copy, flagged |
| 14 | Approved Privacy, Terms, Safeguarding and Accessibility texts | Legal pages | Template text with banner |
| 15 | Scrunchie product list, colours and prices | Shop, finance | Sample products |
| 16 | Domain name | SEO, metadata | `NEXT_PUBLIC_SITE_URL` env value |
| 17 | Registration status (NGO / foundation registration number), if to be displayed | Footer, Terms | Not shown |

---

*End of specification. Songa Scholars Foundation · Kigali, Rwanda · songascholars@gmail.com · Preparation Before Opportunity.*
