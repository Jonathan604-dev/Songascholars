// Small helpers shared by the live (non-demo) branches of the service layer.
import { siteConfig } from "@/lib/config/site.config";

export const IS_LIVE = !siteConfig.demoMode;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v?: string | null): v is string => Boolean(v && UUID_RE.test(v));

/** Returns the value when it is a UUID, otherwise undefined (drops demo ids like "prg_x"). */
export const uuidOr = (v?: string | null): string | undefined => (isUuid(v) ? v : undefined);

export function toSlug(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 150);
  return slug || "item";
}

/** Unique slug for new records: readable stem plus a short random suffix. */
export const newSlug = (text: string) =>
  `${toSlug(text).slice(0, 140)}-${Math.random().toString(36).slice(2, 7)}`;

/** A date or datetime string as a full ISO datetime (what z.string().datetime() wants). */
export function toIsoDateTime(v?: string | null): string | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export const toDateOnly = (v?: string | null): string =>
  (v ? String(v) : new Date().toISOString()).slice(0, 10);

/** Strip undefined/empty-string values so strict backend schemas accept the body. */
export function compact<T extends Record<string, unknown>>(body: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(body).filter(([, v]) => v !== undefined && v !== "")
  ) as Partial<T>;
}

export const idOf = (res: unknown, fallback: string): string => {
  const id = (res as { id?: unknown } | null)?.id;
  return id ? String(id) : fallback;
};
