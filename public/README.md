# Songa Scholars Foundation — Frontend Platform

Interactive, **100% frontend-only** web application and role-based portal suite for **Songa Scholars Foundation** (Kigali, Rwanda · `songascholars@gmail.com` · *"Preparation Before Opportunity"*).

> **Frontend Demo Architecture:** All data, authentication sessions, workflows, exports, and backups run locally in the browser using Zustand persisted to `localStorage` under `songa-demo-v1`. Simulated actions (such as newsletter sends, email verifications, receipt attachments, and JSON backups) clearly label themselves and never transmit data to a backend server.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript (strict)
- **UI & Styling:** Tailwind CSS v4, Radix UI primitives, Lucide icons, Recharts, TanStack Table
- **State & Persistence:** Zustand (`persist`) + centralized seed data (`lib/mock-data/`) + async mock service layer (`lib/services/`)
- **Validation:** Zod v4 + React Hook Form
- **Testing:** Vitest + Testing Library

---

## Setup & Scripts

Run all commands inside the `public/` directory:

```bash
cd public
npm install
cp .env.example .env.local
```

### Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://songascholars.org` | Canonical base URL for `sitemap.xml`, `robots.txt`, Open Graph, and JSON-LD |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | Enables the demo role switcher and demonstration banners |

### Available Scripts

- `npm run dev` — Start local development server on `http://localhost:3000`
- `npm run build` — Build production bundle (`next build`)
- `npm run start` — Serve production build
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run ESLint
- `npm test` — Run all Vitest unit and cross-portal integration tests (`vitest run`)

---

## Demo Accounts & Role Switcher

All demonstration accounts are fictional records defined in `public/lib/mock-data/users.ts`. You can sign in on `/login` using the one-click role switcher (when `NEXT_PUBLIC_DEMO_MODE=true`) or reset the browser database anytime via **Super Admin → Backup & Data Management**.

| Role | Base Route | Scope |
|---|---|---|
| Applicant | `/applicant` | Apply to opportunities, upload simulated docs, track status |
| Participant | `/participant` | Cohorts, schedule, learning resources, assignments, attendance |
| Mentor / Trainer | `/mentor` | Cohort sessions, batch attendance, grading, participant feedback |
| Program Coordinator | `/coordinator` | Assigned program intake, review/recommend, enroll into cohorts |
| Program Manager | `/manager` | Cross-program oversight, accept/waitlist/reject, 2027 launches, evaluations |
| Content Editor | `/content` | Pages, banners, news CMS, events, opportunities, safeguarding testimonials, media |
| Finance Officer | `/finance` | Fictional RWF ledger, income/expenses, budgets (80%/100% alerts), scrunchies tracker |
| Administrator | `/admin` | User management (capped below Super Admin), staff teams, programs, reports, logs |
| Super Administrator | `/super-admin` | Full role/permission matrix editor, org branding, system settings, JSON backup/import |

---

## Architecture

```text
public/
├── app/
│   ├── (public)/          # Public website + SEO layouts + JSON-LD on /
│   ├── (auth)/            # Auth flows (noindex, password hashes never persisted to localStorage)
│   ├── (dashboard)/       # 9 role portals guarded by DashboardRouteGuard + proxy.ts
│   ├── opengraph-image.tsx# Dynamic Next.js OG image (#14265B + official PNG logo)
│   ├── sitemap.ts         # Public routes & published content slugs
│   └── robots.ts          # Disallows private portals & auth pages
├── components/            # Shared UI, DataTable, ChartCard, DashboardShell, Logo, FormField
├── features/              # Selectors & reusable oversight views across portals
├── lib/
│   ├── config/            # brand.config.ts, site.config.ts, roles.config.ts
│   ├── mock-data/         # Seed generators for users, programs, finance, learning, cms
│   ├── permissions/       # can(), DEFAULT_PERMISSION_MATRIX, minor safeguarding guards
│   ├── seo/               # buildPublicMetadata & buildOrganizationJsonLd
│   ├── services/          # Mock async service layer (applications, cms, finance, admin, etc.)
│   └── store/             # Zustand demo store persisted under songa-demo-v1
└── public/
    └── logo/              # Official Songa Scholars Foundation Logo.png
```

---

## Replacing Mock Services with a Real Backend

Every UI page reads state through `useDemoStore` and performs mutations strictly through `public/lib/services/*.ts` (`authService`, `applicationsService`, `learningService`, `operationsService`, `cmsService`, `financeService`, `adminService`). To connect a backend API later:

1. Replace the `useDemoStore.getState().updateDb(...)` calls inside `lib/services/*.ts` with authenticated `fetch` / React Query calls to your backend endpoints.
2. Replace `proxy.ts` cookie checks and `authService` with signed HTTP-only session cookies and server-side RBAC enforcement mirroring `permissionMatrix`.
3. Swap `FileUploadSimulated` and `/finance/documents` metadata stubs for presigned S3 / GCS uploads with malware scanning.
4. Set `NEXT_PUBLIC_DEMO_MODE=false` in production so the demo role switcher and demo banners are disabled.

---

## Replacing Brand Assets (Logo & Photos)

- **Logo:** Replace `public/public/logo/Songa Scholars Foundation Logo.png` (or update paths in `public/lib/config/brand.config.ts`). `<Logo />` and `app/opengraph-image.tsx` automatically pull from this path.
- **Public Photos:** Replace media URLs inside `public/lib/mock-data/media.ts` or via `/content/media`, ensuring every asset carries descriptive accessible `alt` text and attribution.

---

## Deployment

Standard production build for Vercel or any Node host:

```bash
cd public
npm run build
npm run start
```
