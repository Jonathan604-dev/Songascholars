import { ApiClientError } from "@/lib/api/client";
import { buildScopedCacheKey, getCachedEntry, setCachedEntry } from "@/lib/cache/idb-cache";

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const ENTITY = "offline";

/**
 * Loads something and keeps a copy on this device. Without internet the copy is used.
 * The copy belongs to one person and is deleted when they sign out.
 */
export async function withOfflineCopy<T>(
  userId: string,
  name: string,
  load: () => Promise<T>
): Promise<T> {
  try {
    const data = await load();
    void setCachedEntry({ userScope: userId, entity: ENTITY, queryKey: name, data, ttlMs: KEEP_MS });
    return data;
  } catch (err) {
    if (err instanceof ApiClientError && err.code === "NETWORK_ERROR") {
      const copy = await getCachedEntry<T>(buildScopedCacheKey(userId, ENTITY, name));
      if (copy && copy.expiresAt > Date.now()) return copy.data;
    }
    throw err;
  }
}
