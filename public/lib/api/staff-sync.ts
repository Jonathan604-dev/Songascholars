// Loads the data the manager, content, finance, admin and super-admin portals
// read from the shared store. Each role only requests the endpoints its backend
// permissions allow; a failing source leaves that collection untouched.
import { useDemoStore } from "@/lib/store/demo-store";
import type { DemoDatabase } from "@/lib/types/live-database";
import type { RoleKey, User } from "@/types";
import { liveStaffApi } from "./staff-api";
import {
  normalizeAuditLog,
  normalizeBudget,
  normalizeContactMessage,
  normalizeEvaluation,
  normalizeMediaItem,
  normalizePlatformSettings,
  normalizeSale,
  normalizeStaffUser,
  normalizeSubscriber,
  normalizeTestimonial,
  normalizeTransaction,
  rowsToPermissionMatrix,
} from "./staff-normalizers";
import {
  extractItems,
  normalizeArticle,
  normalizeEvent,
  normalizeProduct,
  type Row,
} from "./public-normalizers";

export const STAFF_SYNC_ROLES: RoleKey[] = [
  "manager",
  "content_editor",
  "finance",
  "admin",
  "super_admin",
];

type Source =
  | "articles"
  | "events"
  | "testimonials"
  | "subscribers"
  | "messages"
  | "publicContent"
  | "transactions"
  | "budgets"
  | "products"
  | "sales"
  | "users"
  | "staff"
  | "auditLogs"
  | "settings"
  | "roleMatrix"
  | "evaluations"
  | "media";

const CMS: Source[] = [
  "articles",
  "testimonials",
  "subscribers",
  "messages",
  "publicContent",
  "media",
];
const FINANCE: Source[] = ["transactions", "budgets", "products", "sales"];
const GOVERNANCE: Source[] = ["users", "staff", "auditLogs", "settings", "roleMatrix", "evaluations"];

/** Which sources each role loads (mirrors the backend role_permissions matrix). */
export const STAFF_SOURCES: Partial<Record<RoleKey, Source[]>> = {
  content_editor: [...CMS, "events", "products"],
  finance: FINANCE,
  manager: ["budgets", "evaluations", "staff"],
  admin: [...CMS, ...FINANCE, ...GOVERNANCE, "events"],
  super_admin: [...CMS, ...FINANCE, ...GOVERNANCE, "events"],
};

const rows = (res: unknown): Row[] => extractItems(res) ?? [];

function fetchSource(source: Source, userId: string): Promise<unknown> {
  const api = liveStaffApi;
  switch (source) {
    case "articles": return api.listArticles(userId);
    case "events": return api.listEvents(userId);
    case "testimonials": return api.listTestimonials(userId);
    case "subscribers": return api.listSubscribers(userId);
    case "messages": return api.listMessages(userId);
    case "publicContent": return api.getPublicContent(userId);
    case "transactions": return api.listTransactions(userId);
    case "budgets": return api.listBudgets(userId);
    case "products": return api.listProducts(userId);
    case "sales": return api.listSales(userId);
    case "users": return api.listUsers(userId);
    case "staff": return api.listStaff(userId);
    case "auditLogs": return api.listAuditLogs(userId);
    case "settings": return api.getSettings(userId);
    case "roleMatrix": return api.getRoleMatrix(userId);
    case "evaluations": return api.listEvaluations(userId);
    case "media": return api.listMedia(userId);
  }
}

function mergeUsers(prev: User[], incoming: User[]): User[] {
  const map = new Map(prev.map((u) => [u.id, u]));
  for (const u of incoming) {
    const existing = map.get(u.id);
    map.set(u.id, {
      ...(existing ?? {}),
      ...u,
      // The staff directory has no phone/country; keep what we already know
      country: u.country || existing?.country || "Rwanda",
      phone: u.phone ?? existing?.phone,
      createdAt: u.createdAt || existing?.createdAt || "",
    });
  }
  return Array.from(map.values());
}

export function applyStaffData(
  prev: DemoDatabase,
  data: Partial<Record<Source, unknown>>
): DemoDatabase {
  const next: DemoDatabase = { ...prev };
  const has = (s: Source) => data[s] !== undefined;

  if (has("articles")) {
    const fetched = new Map(prev.articles.map((a) => [a.id, a]));
    next.articles = rows(data.articles).map((r) => {
      const a = normalizeArticle(r);
      return { ...a, body: a.body || fetched.get(a.id)?.body || "" };
    });
  }
  if (has("events")) next.events = rows(data.events).map(normalizeEvent);
  if (has("testimonials")) next.testimonials = rows(data.testimonials).map(normalizeTestimonial);
  if (has("subscribers"))
    next.newsletterSubscribers = rows(data.subscribers).map(normalizeSubscriber);
  if (has("messages")) next.contactMessages = rows(data.messages).map(normalizeContactMessage);
  if (has("publicContent")) {
    const content = (data.publicContent as Row | null)?.content_json;
    if (content && typeof content === "object") {
      next.publicContent = { ...prev.publicContent, ...(content as object) };
    }
  }
  if (has("transactions")) next.transactions = rows(data.transactions).map(normalizeTransaction);
  if (has("budgets")) next.budgets = rows(data.budgets).map(normalizeBudget);
  if (has("products")) next.products = rows(data.products).map(normalizeProduct);
  if (has("sales")) next.sales = rows(data.sales).map(normalizeSale);
  if (has("users") || has("staff")) {
    let users = prev.users;
    if (has("users")) users = mergeUsers(users, rows(data.users).map(normalizeStaffUser));
    if (has("staff")) users = mergeUsers(users, rows(data.staff).map(normalizeStaffUser));
    next.users = users;
  }
  if (has("auditLogs")) next.auditLogs = rows(data.auditLogs).map(normalizeAuditLog);
  if (has("settings"))
    next.platformSettings = normalizePlatformSettings(
      data.settings as Row | null,
      prev.platformSettings
    );
  if (has("roleMatrix"))
    next.permissionMatrix = rowsToPermissionMatrix(rows(data.roleMatrix), prev.permissionMatrix);
  if (has("media")) next.mediaItems = rows(data.media).map(normalizeMediaItem);
  if (has("evaluations")) next.evaluations = rows(data.evaluations).map(normalizeEvaluation);
  return next;
}

const WORKSPACE_ROLES: RoleKey[] = ["coordinator", "manager", "admin", "super_admin"];

/**
 * True when the signed-in role loads the full (non-public) version of a
 * collection, so the public-site sync must not overwrite it with the public
 * subset (e.g. only published articles or upcoming events).
 */
export function ownedByStaff(
  kind: "opportunities" | "events" | "articles" | "products" | "testimonials"
): boolean {
  const role = useDemoStore.getState().session?.role;
  if (!role) return false;
  if ((kind === "opportunities" || kind === "events") && WORKSPACE_ROLES.includes(role)) {
    return true;
  }
  return (STAFF_SOURCES[role] ?? []).includes(kind as Source);
}

let inflight: Promise<void> | null = null;

// Without this, a page whose data did not arrive looks the same as an empty one.
let loadFailed = false;
const loadListeners = new Set<() => void>();

function setLoadFailed(next: boolean): void {
  if (next === loadFailed) return;
  loadFailed = next;
  loadListeners.forEach((tell) => tell());
}

export const staffLoadStatus = {
  subscribe(tell: () => void) {
    loadListeners.add(tell);
    return () => void loadListeners.delete(tell);
  },
  failed: () => loadFailed,
};

export function syncStaffWorkspace(role: RoleKey, userId: string): Promise<void> {
  const sources = STAFF_SOURCES[role];
  if (!sources) return Promise.resolve();
  if (inflight) return inflight;
  inflight = Promise.allSettled(sources.map((s) => fetchSource(s, userId)))
    .then((results) => {
      const data: Partial<Record<Source, unknown>> = {};
      setLoadFailed(results.some((r) => r.status === "rejected"));
      results.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value !== undefined) data[sources[i]] = r.value;
      });
      if (Object.keys(data).length > 0) {
        useDemoStore.getState().updateDb((prev) => applyStaffData(prev, data));
      }
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// The coordinator workspace (programs, cohorts, applications…) is loaded by
// RealtimeSyncProvider; it registers its refresher here so writes can re-sync it.
let workspaceRefresher: (() => Promise<void>) | null = null;

export function registerWorkspaceRefresher(fn: (() => Promise<void>) | null): void {
  workspaceRefresher = fn;
}

/** Re-sync everything the signed-in staff member sees after a successful write. */
export async function refreshAfterStaffWrite(): Promise<void> {
  const session = useDemoStore.getState().session;
  if (!session?.userId) return;
  await Promise.allSettled([
    syncStaffWorkspace(session.role, session.userId),
    workspaceRefresher ? workspaceRefresher() : Promise.resolve(),
  ]);
}
