// Normalizes public API payloads into the frontend domain types.
// Several public endpoints return raw snake_case DB rows (opportunities, news,
// products) while others are camelCase with different names (events). Every
// normalizer accepts either shape, so already-normalized data passes through.
import type {
  Article,
  Event,
  Opportunity,
  Product,
  Program,
  ProgramActivity,
} from "@/types";

export type Row = Record<string, unknown>;

export function pick(row: Row, camel: string, snake: string): unknown {
  return row[camel] !== undefined ? row[camel] : row[snake];
}

export function str(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function optStr(value: unknown): string | undefined {
  const s = str(value);
  return s ? s : undefined;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v)) : [];
}

function obj(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}

/** Extracts a list from `{ items }`, `{ data: { items } }`, `{ data: [] }` or a bare array. */
export function extractItems(res: unknown): Row[] {
  if (Array.isArray(res)) return res as Row[];
  const o = obj(res);
  if (Array.isArray(o.items)) return o.items as Row[];
  if (Array.isArray(o.data)) return o.data as Row[];
  const nested = obj(o.data);
  if (Array.isArray(nested.items)) return nested.items as Row[];
  return [];
}

/** Date-only columns can arrive as full ISO timestamps; pages expect YYYY-MM-DD. */
function dateOnly(value: unknown): string {
  const s = str(value);
  return /^\d{4}-\d{2}-\d{2}T/.test(s) ? s.slice(0, 10) : s;
}

export function normalizeOpportunity(row: Row): Opportunity {
  return {
    id: str(row.id),
    slug: str(row.slug),
    title: str(row.title),
    programId: str(pick(row, "programId", "program_id")),
    activityId: str(pick(row, "activityId", "activity_id")),
    category: str(row.category, "Course") as Opportunity["category"],
    summary: str(row.summary),
    description: str(row.description),
    eligibility: strArray(row.eligibility),
    benefits: strArray(row.benefits),
    requirements: strArray(row.requirements),
    ageMin: Number(pick(row, "ageMin", "age_min") ?? 15),
    ageMax: Number(pick(row, "ageMax", "age_max") ?? 35),
    genderFocus: (pick(row, "genderFocus", "gender_focus") ?? undefined) as
      | Opportunity["genderFocus"]
      | undefined,
    location: str(row.location),
    mode: str(row.mode, "in_person") as Opportunity["mode"],
    opensAt: str(pick(row, "opensAt", "opens_at")),
    deadline: str(row.deadline),
    startDate: optStr(pick(row, "startDate", "start_date")),
    status: str(row.status, "open") as Opportunity["status"],
    isDemo: true,
    coverImage: optStr(
      row.coverImage ?? row.coverImageUrl ?? row.cover_image_url
    ),
  };
}

export function normalizeEvent(row: Row): Event {
  const capacity = row.capacity;
  return {
    id: str(row.id),
    slug: str(row.slug),
    title: str(row.title),
    category: str(row.category, "Workshop") as Event["category"],
    description: str(row.description),
    date: dateOnly(row.date),
    startTime: str(pick(row, "startTime", "start_time")),
    endTime: str(pick(row, "endTime", "end_time")),
    location: str(row.location),
    mode: str(row.mode, "in_person") as Event["mode"],
    capacity:
      capacity === null || capacity === undefined ? undefined : Number(capacity),
    registrations: Number(
      row.registrations ?? row.registrationsCount ?? row.registrations_count ?? 0
    ),
    status: str(row.status, "upcoming") as Event["status"],
    programId: optStr(pick(row, "programId", "program_id")),
    coverImage: optStr(row.coverImage ?? row.coverImageUrl ?? row.cover_image_url),
    isDemo: true,
  };
}

/** Public news endpoints only return published articles, and the list omits `body`. */
export function normalizeArticle(row: Row): Article {
  return {
    id: str(row.id),
    slug: str(row.slug),
    title: str(row.title),
    excerpt: str(row.excerpt),
    body: str(row.body),
    category: str(row.category, "Announcements") as Article["category"],
    coverImage: optStr(row.coverImage ?? row.cover_image_url),
    authorId: str(pick(row, "authorId", "author_id")),
    authorPublicTitle: optStr(pick(row, "authorPublicTitle", "author_public_title")),
    status: str(row.status, "published") as Article["status"],
    publishAt: optStr(
      pick(row, "publishAt", "publish_at") ?? pick(row, "createdAt", "created_at")
    ),
    isDemo: true,
  };
}

export function normalizeProduct(row: Row): Product {
  return {
    id: str(row.id),
    name: str(row.name),
    colour: str(row.colour),
    priceRwf: Number(pick(row, "priceRwf", "price_rwf") ?? 0),
    stock: Number(row.stock ?? 0),
    status: str(row.status, "available") as Product["status"],
    image: optStr(row.image ?? row.image_url),
  };
}

export function normalizePublicProgram(row: Row): Program {
  const activities = Array.isArray(row.activities) ? (row.activities as Row[]) : [];
  return {
    id: str(row.id),
    slug: str(row.slug),
    name: str(row.name),
    shortName: str(pick(row, "shortName", "short_name")),
    audience: str(row.audience),
    description: str(row.description),
    mission: str(row.mission),
    status: str(row.status, "active") as Program["status"],
    coordinatorIds: [],
    activityIds: activities.map((a) => str(a.id)),
  };
}

export function normalizePublicActivity(row: Row): ProgramActivity {
  const year = pick(row, "plannedYear", "planned_year");
  return {
    id: str(row.id),
    programId: str(pick(row, "programId", "program_id")),
    name: str(row.name),
    description: str(row.description),
    status: str(row.status, "active") as ProgramActivity["status"],
    plannedYear: year === null || year === undefined ? undefined : Number(year),
    type: str(row.type, "course") as ProgramActivity["type"],
  };
}

/**
 * Public programs carry no staff assignments; when merging into a store that a
 * signed-in staff workspace already filled, keep those richer fields.
 */
export function mergePublicPrograms(existing: Program[], incoming: Program[]): Program[] {
  const byId = new Map(existing.map((p) => [p.id, p]));
  return incoming.map((p) => {
    const prev = byId.get(p.id);
    return prev
      ? {
          ...prev,
          ...p,
          coordinatorIds: prev.coordinatorIds,
          managerId: prev.managerId,
          activityIds: prev.activityIds.length ? prev.activityIds : p.activityIds,
        }
      : p;
  });
}
