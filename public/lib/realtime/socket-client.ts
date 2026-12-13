// Phase 10: Real-time Socket.IO client synced with IndexedDB cache invalidation.
import { io, type Socket } from "socket.io-client";
import {
  clearPrivateIndexedDbCache,
  invalidateEntityCache,
  markPortalCacheStale,
} from "../cache/idb-cache";

export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

export interface CacheInvalidateEvent {
  entity: string;
  ids?: string[];
  version: number;
  scope: "public" | "user" | "cohort" | "program" | "role";
}

export interface NotificationEvent {
  category: string;
  title?: string;
  [key: string]: unknown;
}

let socketInstance: Socket | null = null;
const notificationListeners = new Set<(event: NotificationEvent) => void>();
const cacheInvalidateListeners = new Set<(event: CacheInvalidateEvent) => void>();

export function connectRealtimeSocket(): Socket {
  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(SOCKET_URL, {
    path: "/socket.io",
    withCredentials: true,
    transports: ["websocket", "polling"],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1_500,
    reconnectionDelayMax: 15_000,
  });

  // Invalidate matching IndexedDB entity cache on server broadcast
  socketInstance.on("cache:invalidate", (payload: CacheInvalidateEvent) => {
    if (payload?.entity) {
      void invalidateEntityCache(payload.entity, payload.version);
      for (const listener of cacheInvalidateListeners) {
        try {
          listener(payload);
        } catch {
          // Ignore subscriber error
        }
      }
    }
  });

  // Forward live notifications to mounted dashboard listeners
  socketInstance.on("notification:new", (payload: NotificationEvent) => {
    void invalidateEntityCache("notifications");
    for (const listener of notificationListeners) {
      try {
        listener(payload);
      } catch {
        // Ignore subscriber error
      }
    }
  });

  // On reconnect after offline drop or laptop sleep: mark portal cache stale
  // so next navigation revalidates via If-None-Match (eliminates stale state!)
  socketInstance.io.on("reconnect", () => {
    void markPortalCacheStale();
  });

  return socketInstance;
}

export async function disconnectAndResetRealtime(): Promise<void> {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  await clearPrivateIndexedDbCache();
}

export function subscribeLiveNotifications(
  listener: (event: NotificationEvent) => void
): () => void {
  notificationListeners.add(listener);
  return () => {
    notificationListeners.delete(listener);
  };
}

export function subscribeCacheInvalidation(
  listener: (event: CacheInvalidateEvent) => void
): () => void {
  cacheInvalidateListeners.add(listener);
  return () => {
    cacheInvalidateListeners.delete(listener);
  };
}
