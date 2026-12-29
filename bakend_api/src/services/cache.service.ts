// Phase 5 & Phase 10: Server-side response cache + prefix invalidation coordinated with Socket.IO.

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** An answer that was being prepared while its data changed may be old, so it is not kept. */
const RECENT_CHANGE_MS = 5000;

class MemoryCacheService {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly recentChanges = new Map<string, number>();

  private changedJustNow(key: string): boolean {
    const now = Date.now();
    for (const [prefix, at] of this.recentChanges) {
      if (now - at >= RECENT_CHANGE_MS) this.recentChanges.delete(prefix);
      else if (key.startsWith(prefix)) return true;
    }
    return false;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlSeconds?: number): void {
    if (this.changedJustNow(key)) return;
    const ttl =
      ttlSeconds ?? Number(process.env.CACHE_PUBLIC_TTL_SECONDS || 120);
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttl * 1000,
    });
  }

  invalidatePrefix(prefix: string): number {
    this.recentChanges.set(prefix, Date.now());
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
    this.recentChanges.clear();
  }
}

export const cacheService = new MemoryCacheService();

export const SIGN_IN_CACHE_PREFIX = "auth:session:";

/**
 * Makes the next request of everyone check the database again. Call it after a sign-out or a
 * change of role, status or programs has been saved, so old access stops at once.
 */
export function forgetSignIns(): void {
  cacheService.invalidatePrefix(SIGN_IN_CACHE_PREFIX);
}

export function sessionCacheKey(userId: string, sessionId: string): string {
  return `${SIGN_IN_CACHE_PREFIX}${userId}:${sessionId}`;
}

/** Call after revoking a user's sessions or changing their role, status, or assignments. */
export function invalidateUserSessionCache(userId: string): void {
  cacheService.invalidatePrefix(`${SIGN_IN_CACHE_PREFIX}${userId}:`);
  // The workspace is built from the same program assignments
  cacheService.invalidatePrefix(`coordinator:workspace:${userId}:`);
}
