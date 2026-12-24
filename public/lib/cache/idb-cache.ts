// Phase 10: 4-Layer Freshness Defense — IndexedDB + In-Memory SWR Cache
// Scoped by `<userId | "public">::<entity>::<queryKey>` with strict private-cache wipe on logout/user-switch.

export interface CachedRecord<T = unknown> {
  key: string;
  userScope: string; // "public" | userId
  entity: string;
  data: T;
  etag?: string;
  cachedAt: number;
  expiresAt: number;
  serverVersion: number;
}

const DB_NAME =
  process.env.NEXT_PUBLIC_IDB_DB_NAME || "songa_scholars_cache";
const DB_VERSION = Number(process.env.NEXT_PUBLIC_IDB_SCHEMA_VERSION || 1);
const STORE_NAME = "api_cache";

export const DEFAULT_PUBLIC_TTL_MS = Number(
  process.env.NEXT_PUBLIC_CACHE_PUBLIC_TTL_MS || 120_000
);
export const DEFAULT_PORTAL_TTL_MS = Number(
  process.env.NEXT_PUBLIC_CACHE_PORTAL_TTL_MS || 45_000
);

// Fast L1 in-memory mirror so revisits render synchronously in 0ms
const memoryCache = new Map<string, CachedRecord<unknown>>();
const entityListeners = new Map<string, Set<() => void>>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("entity", "entity", { unique: false });
          store.createIndex("userScope", "userScope", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function buildScopedCacheKey(
  userScope: string,
  entity: string,
  queryKey: string
): string {
  return `${userScope || "public"}::${entity}::${queryKey}`;
}

export function getMemoryCachedEntry<T>(
  key: string
): CachedRecord<T> | null {
  const mem = memoryCache.get(key);
  return mem ? (mem as CachedRecord<T>) : null;
}

export async function getCachedEntry<T>(
  key: string
): Promise<CachedRecord<T> | null> {
  const mem = memoryCache.get(key);
  if (mem) return mem as CachedRecord<T>;

  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const record = (req.result as CachedRecord<T> | undefined) ?? null;
        if (record) memoryCache.set(key, record);
        resolve(record);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedEntry<T>(params: {
  userScope: string;
  entity: string;
  queryKey: string;
  data: T;
  etag?: string;
  ttlMs?: number;
  serverVersion?: number;
}): Promise<CachedRecord<T>> {
  const now = Date.now();
  const ttl =
    params.ttlMs ??
    (params.userScope === "public"
      ? DEFAULT_PUBLIC_TTL_MS
      : DEFAULT_PORTAL_TTL_MS);

  const record: CachedRecord<T> = {
    key: buildScopedCacheKey(params.userScope, params.entity, params.queryKey),
    userScope: params.userScope || "public",
    entity: params.entity,
    data: params.data,
    etag: params.etag,
    cachedAt: now,
    expiresAt: now + ttl,
    serverVersion: params.serverVersion ?? now,
  };

  memoryCache.set(record.key, record);

  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return record;
}

export async function bumpCacheExpiry(
  key: string,
  ttlMs: number
): Promise<void> {
  const existing = await getCachedEntry(key);
  if (!existing) return;
  existing.expiresAt = Date.now() + ttlMs;
  memoryCache.set(key, existing);

  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(existing);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

/** The learner's own page data ("learning") also contains courses and applications. */
const LEARNING_CONTAINS = new Set(["applications", "opportunities", "programs"]);

function isAffected(cachedEntity: string, changedEntity: string): boolean {
  return (
    cachedEntity === changedEntity ||
    (cachedEntity === "learning" && LEARNING_CONTAINS.has(changedEntity))
  );
}

export async function invalidateEntityCache(
  entity: string,
  serverVersion?: number
): Promise<number> {
  let removed = 0;

  for (const [key, rec] of memoryCache.entries()) {
    if (
      isAffected(rec.entity, entity) &&
      (serverVersion === undefined || rec.serverVersion < serverVersion)
    ) {
      memoryCache.delete(key);
      removed += 1;
    }
  }

  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const rec = cursor.value as CachedRecord<unknown>;
          if (
            isAffected(rec.entity, entity) &&
            (serverVersion === undefined || rec.serverVersion < serverVersion)
          ) {
            cursor.delete();
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const listeners = entityListeners.get(entity);
  if (listeners) {
    for (const cb of listeners) {
      try {
        cb();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  return removed;
}

/**
 * Marks all non-public (portal) records stale on socket reconnect or tab focus
 * so the next access revalidates via `If-None-Match` (eliminates stale state after offline gaps).
 */
export async function markPortalCacheStale(): Promise<void> {
  for (const rec of memoryCache.values()) {
    if (rec.userScope !== "public") {
      rec.expiresAt = 0;
    }
  }

  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const rec = cursor.value as CachedRecord<unknown>;
        if (rec.userScope !== "public") {
          rec.expiresAt = 0;
          cursor.update(rec);
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * SECURITY CRITICAL: Immediately deletes EVERY non-"public" cached record on logout,
 * session expiry, or user switch so zero PII or portal data can leak on shared devices.
 */
export async function clearPrivateIndexedDbCache(): Promise<number> {
  let deleted = 0;
  for (const [key, rec] of memoryCache.entries()) {
    if (rec.userScope !== "public") {
      memoryCache.delete(key);
      deleted += 1;
    }
  }

  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const req = tx.objectStore(STORE_NAME).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const rec = cursor.value as CachedRecord<unknown>;
          if (rec.userScope !== "public") {
            cursor.delete();
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return deleted;
}

export function subscribeEntityInvalidation(
  entity: string,
  listener: () => void
): () => void {
  const set = entityListeners.get(entity) ?? new Set<() => void>();
  set.add(listener);
  entityListeners.set(entity, set);
  return () => {
    set.delete(listener);
  };
}
