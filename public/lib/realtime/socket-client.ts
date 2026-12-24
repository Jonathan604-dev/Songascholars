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
const staffActivityListeners = new Set<() => void>();
const connectedListeners = new Set<() => void>();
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

  // Changes made while there was no connection were never announced here: load again
  socketInstance.on("connect", () => {
    for (const listener of connectedListeners) listener();
  });

  // Something changed in a classroom that this coordinator or manager looks after
  socketInstance.on("staff:activity", () => {
    // Saved class lists and certificates are old now, also for pages opened later
    void invalidateEntityCache("learning");
    for (const listener of staffActivityListeners) listener();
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

  // The server refuses a connection whose sign-in has expired, and the client then
  // stops trying. Normal page requests renew the sign-in, so try again a little later.
  const socket = socketInstance;
  let retry: ReturnType<typeof setTimeout> | undefined;
  socket.on("connect_error", () => {
    if (socket.active || retry) return;
    retry = setTimeout(() => {
      retry = undefined;
      if (socketInstance === socket && !socket.connected) socket.connect();
    }, 15_000);
  });

  return socketInstance;
}

/**
 * Opens the connection again after signing in. The server decides who receives what when
 * a connection opens, and the one from the sign-in page belongs to an anonymous visitor.
 */
export function reconnectRealtimeSocket(): void {
  if (socketInstance) socketInstance.disconnect();
  connectRealtimeSocket();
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

export function subscribeStaffActivity(listener: () => void): () => void {
  staffActivityListeners.add(listener);
  return () => {
    staffActivityListeners.delete(listener);
  };
}

/** Runs each time the live connection opens: on a new page, after signing in, back online. */
export function subscribeConnected(listener: () => void): () => void {
  connectedListeners.add(listener);
  return () => {
    connectedListeners.delete(listener);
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
