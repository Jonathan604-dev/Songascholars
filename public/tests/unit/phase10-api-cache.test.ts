import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, setOnUnauthorizedHandler } from "@/lib/api/client";
import {
  buildScopedCacheKey,
  clearPrivateIndexedDbCache,
  getCachedEntry,
  invalidateEntityCache,
  markPortalCacheStale,
  setCachedEntry,
} from "@/lib/cache/idb-cache";

describe("Phase 10: Authenticated apiFetch, ETag 304, Single-Flight 401 Refresh & Scoped Cache", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await clearPrivateIndexedDbCache();
    await invalidateEntityCache("opportunities");
    await invalidateEntityCache("applications");
    setOnUnauthorizedHandler(null);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setOnUnauthorizedHandler(null);
  });

  it("caches public GET responses, serves fresh hits without network calls, and handles 304 Not Modified on stale revalidation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [{ id: "opp-1" }] }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            ETag: 'W/"abc123"',
          },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 304 }));

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1. Cold fetch -> hits network (200) & caches with ETag
    const first = await apiFetch<{ items: Array<{ id: string }> }>(
      "/public/opportunities",
      { entity: "opportunities", userScope: "public", ttlMs: 60_000 }
    );
    expect(first.items[0]?.id).toBe("opp-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2. Warm revisit -> served directly from cache (0 extra network calls!)
    const second = await apiFetch<{ items: Array<{ id: string }> }>(
      "/public/opportunities",
      { entity: "opportunities", userScope: "public", ttlMs: 60_000 }
    );
    expect(second.items[0]?.id).toBe("opp-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 3. Force entry stale -> sends If-None-Match header & seamlessly reuses cached data on 304
    const key = buildScopedCacheKey("public", "opportunities", "/public/opportunities");
    const entry = await getCachedEntry(key);
    expect(entry).not.toBeNull();
    entry!.expiresAt = 0;

    const third = await apiFetch<{ items: Array<{ id: string }> }>(
      "/public/opportunities",
      { entity: "opportunities", userScope: "public", ttlMs: 60_000 }
    );
    expect(third.items[0]?.id).toBe("opp-1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondCallInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect((secondCallInit.headers as Record<string, string>)["If-None-Match"]).toBe(
      'W/"abc123"'
    );
  });

  it("performs single-flight /auth/refresh on 401 and transparently retries the request", async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      callCount += 1;
      if (callCount === 1) {
        return new Response(JSON.stringify({ error: "Expired" }), { status: 401 });
      }
      return new Response(JSON.stringify({ items: [{ id: "app-1" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await apiFetch<{ items: Array<{ id: string }> }>(
      "/applications/mine",
      { entity: "applications", userScope: "user-123", skipCache: true }
    );

    expect(res.items[0]?.id).toBe("app-1");
    const refreshCalls = fetchMock.mock.calls.filter((c) =>
      String(c[0]).endsWith("/auth/refresh")
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it("wipes ALL private user cache entries on clearPrivateIndexedDbCache while preserving public cache", async () => {
    await setCachedEntry({
      userScope: "public",
      entity: "opportunities",
      queryKey: "/public/opportunities",
      data: { public: true },
    });
    await setCachedEntry({
      userScope: "user-abc",
      entity: "applications",
      queryKey: "/applications/mine",
      data: { secretPii: "private" },
    });

    await markPortalCacheStale();
    const portalKey = buildScopedCacheKey("user-abc", "applications", "/applications/mine");
    const stalePortal = await getCachedEntry(portalKey);
    expect(stalePortal?.expiresAt).toBe(0);

    const removed = await clearPrivateIndexedDbCache();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(await getCachedEntry(portalKey)).toBeNull();

    const publicKey = buildScopedCacheKey("public", "opportunities", "/public/opportunities");
    expect(await getCachedEntry(publicKey)).not.toBeNull();
  });
});
