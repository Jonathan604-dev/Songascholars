// Phase 10: Authenticated frontend API client with cookies, CSRF header, single-flight 401 refresh, and ETag 304 SWR caching.
import {
  buildScopedCacheKey,
  bumpCacheExpiry,
  clearPrivateIndexedDbCache,
  DEFAULT_PORTAL_TTL_MS,
  DEFAULT_PUBLIC_TTL_MS,
  getCachedEntry,
  invalidateEntityCache,
  setCachedEntry,
} from "../cache/idb-cache";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1";

export const IS_DEMO_MODE =
  (process.env.NEXT_PUBLIC_DEMO_MODE ?? "true") !== "false";

const CSRF_COOKIE_NAME = "songa_csrf_token";
const CSRF_HEADER_NAME = "x-songa-csrf";

let activeRefreshPromise: Promise<boolean> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;
/** True only when the server itself said the sign-in is over (not a dropped connection). */
let refreshRejected = false;
const inflightGets = new Map<string, Promise<unknown>>();
const queuedGets = new Map<string, Promise<unknown>>();

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

/** Asks the server once more; another open tab may just have renewed the sign-in. */
export async function isSignedOutOnServer(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      credentials: "include",
      cache: "no-store",
    });
    return res.status === 401;
  } catch {
    return false;
  }
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/**
 * The website (Vercel) and the API (Render) can be on different domains. The browser then
 * hides the API's cookie from this page, so the token from the API's answer is kept here.
 */
const CSRF_STORAGE_KEY = "songa_csrf_token";

function rememberCsrfToken(answer: unknown): void {
  const token = (answer as { csrfToken?: unknown } | null)?.csrfToken;
  if (typeof token !== "string" || !token) return;
  try {
    window.localStorage.setItem(CSRF_STORAGE_KEY, token);
  } catch {
    // Storage is blocked: the cookie still works when both are on one domain
  }
}

function currentCsrfToken(): string | null {
  const fromCookie = readCookie(CSRF_COOKIE_NAME);
  if (fromCookie) return fromCookie;
  try {
    return window.localStorage.getItem(CSRF_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function performSingleFlightRefresh(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const csrf = currentCsrfToken();
      if (csrf) headers[CSRF_HEADER_NAME] = csrf;

      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      refreshRejected = res.status === 401;
      if (res.ok) rememberCsrfToken(await res.json().catch(() => null));
      return res.ok;
    } catch {
      refreshRejected = false;
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Entity namespace for IndexedDB SWR caching & automatic invalidation on mutations */
  entity?: string;
  /** User scope ("public" | userId) for IndexedDB keying */
  userScope?: string;
  /** Custom TTL override in ms */
  ttlMs?: number;
  /** Skip IndexedDB cache lookup for this request */
  skipCache?: boolean;
  /** Internal flag to prevent infinite 401 refresh loops */
  _isRetry?: boolean;
}

async function fetchAndCacheNetwork<T>(
  path: string,
  url: string,
  method: string,
  isGet: boolean,
  userScope: string,
  entity: string | undefined,
  cacheKey: string | null,
  cachedEtag: string | undefined,
  options: ApiFetchOptions
): Promise<T> {
  const dedupeKey = isGet && !options._isRetry ? `${userScope}::${url}` : null;
  const running = dedupeKey ? inflightGets.get(dedupeKey) : undefined;
  if (dedupeKey && running) {
    if (!options.skipCache) return running as Promise<T>;
    // Asked for the newest data while an older request is still running: its answer can be
    // from before the change. Ask once more after it, one time for everybody who waits.
    let next = queuedGets.get(dedupeKey);
    if (!next) {
      next = running
        .catch(() => undefined)
        .then(() => {
          queuedGets.delete(dedupeKey);
          return fetchAndCacheNetwork<T>(
            path,
            url,
            method,
            isGet,
            userScope,
            entity,
            cacheKey,
            cachedEtag,
            options
          );
        });
      queuedGets.set(dedupeKey, next);
    }
    return next as Promise<T>;
  }

  const run = async (): Promise<T> => {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string> | undefined),
    };

    if (options.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    if (!isGet) {
      const csrf = currentCsrfToken();
      if (csrf) headers[CSRF_HEADER_NAME] = csrf;
    } else if (cachedEtag) {
      headers["If-None-Match"] = cachedEtag;
    }

    const response = await fetch(url, {
      ...options,
      method,
      credentials: "include",
      headers,
      body:
        options.body !== undefined && typeof options.body !== "string"
          ? JSON.stringify(options.body)
          : (options.body as BodyInit | undefined),
    }).catch((err: unknown) => {
      if (err instanceof Error && err.name === "AbortError") throw err;
      throw new ApiClientError(
        "We could not reach Songa. Check your internet and try again.",
        0,
        "NETWORK_ERROR"
      );
    });

    // Conditional 304 Not Modified -> refresh TTL and return cached snapshot
    if (response.status === 304 && cacheKey) {
      const cached = await getCachedEntry<T>(cacheKey);
      if (cached) {
        const ttl =
          options.ttlMs ??
          (userScope === "public" ? DEFAULT_PUBLIC_TTL_MS : DEFAULT_PORTAL_TTL_MS);
        await bumpCacheExpiry(cacheKey, ttl);
        return cached.data;
      }
    }

    // Single-flight transparent refresh on 401 Unauthorized
    if (
      response.status === 401 &&
      !options._isRetry &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/verify-email") &&
      !path.startsWith("/auth/reset-password") &&
      !path.startsWith("/auth/refresh")
    ) {
      const refreshed = await performSingleFlightRefresh();
      if (refreshed) {
        return apiFetch<T>(path, { ...options, _isRetry: true });
      }

      await clearPrivateIndexedDbCache();
      if (refreshRejected) onUnauthorizedCallback?.();
      throw new ApiClientError("Session expired. Please sign in again.", 401, "UNAUTHORIZED");
    }

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      let errorCode = "API_ERROR";
      let details: unknown;
      try {
        const errJson = (await response.json()) as {
          error?: string;
          code?: string;
          details?: unknown;
        };
        if (errJson.error) errorMessage = errJson.error;
        if (errJson.code) errorCode = errJson.code;
        details = errJson.details;
      } catch {
        // Non-JSON error body
      }
      throw new ApiClientError(errorMessage, response.status, errorCode, details);
    }

    const data = (await response.json()) as T;
    if (path === "/auth/login" || path === "/auth/me") rememberCsrfToken(data);

    if (isGet && entity && !options.skipCache) {
      await setCachedEntry({
        userScope,
        entity,
        queryKey: path,
        data,
        etag: response.headers.get("etag") ?? undefined,
        ttlMs: options.ttlMs,
      });
    } else if (!isGet && entity) {
      await invalidateEntityCache(entity);
    }

    return data;
  };

  if (!dedupeKey) {
    return run();
  }

  const p = run().finally(() => {
    inflightGets.delete(dedupeKey);
  });
  inflightGets.set(dedupeKey, p);
  return p;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const isGet = method === "GET";
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const userScope = options.userScope ?? "public";
  const entity = options.entity;
  const cacheKey =
    isGet && entity ? buildScopedCacheKey(userScope, entity, path) : null;

  let cachedEtag: string | undefined;

  if (cacheKey && !options.skipCache) {
    const cached = await getCachedEntry<T>(cacheKey);
    if (cached) {
      cachedEtag = cached.etag;
      if (Date.now() < cached.expiresAt) {
        return cached.data;
      }
      // True Stale-While-Revalidate: return stale data in 0ms and refresh silently in background
      void fetchAndCacheNetwork<T>(
        path,
        url,
        method,
        isGet,
        userScope,
        entity,
        cacheKey,
        cachedEtag,
        options
      ).catch(() => undefined);
      return cached.data;
    }
  }

  return fetchAndCacheNetwork<T>(
    path,
    url,
    method,
    isGet,
    userScope,
    entity,
    cacheKey,
    cachedEtag,
    options
  );
}
