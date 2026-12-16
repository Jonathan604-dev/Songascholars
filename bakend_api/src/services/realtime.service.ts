// Phase 5 & Phase 9: Real-time sync broadcaster wrapping Socket.IO rooms (public, user, role, program, cohort).
import type { Server as SocketIOServer } from "socket.io";
import { SOCKET_EVENTS } from "../sockets/events.js";
import { cacheService } from "./cache.service.js";

export type RealtimeEntity =
  | "opportunities"
  | "events"
  | "applications"
  | "learning"
  | "cms"
  | "finance"
  | "notifications"
  | "permissions"
  | "shop";

export type RealtimeScope = "public" | "user" | "cohort" | "program" | "role";

export interface InvalidationPayload {
  entity: RealtimeEntity;
  ids?: string[];
  version: number;
  scope: RealtimeScope;
}

export interface RealtimeEmittedEvent {
  rooms: string[];
  event: string;
  payload: unknown;
}

let ioInstance: SocketIOServer | null = null;
let testObserver: ((emitted: RealtimeEmittedEvent) => void) | null = null;

export function setSocketServer(io: SocketIOServer | null): void {
  ioInstance = io;
}

export function setRealtimeObserver(
  observer: ((emitted: RealtimeEmittedEvent) => void) | null
): void {
  testObserver = observer;
}

export function emitToRooms(
  rooms: string[],
  event: string,
  payload: unknown
): void {
  if (testObserver) {
    testObserver({ rooms, event, payload });
  }
  if (!ioInstance) return;
  for (const room of rooms) {
    ioInstance.to(room).emit(event, payload);
  }
}

export function broadcastInvalidation(params: {
  rooms: string[];
  entity: RealtimeEntity;
  scope: RealtimeScope;
  ids?: string[];
  domainEvent?: string;
}): InvalidationPayload {
  const payload: InvalidationPayload = {
    entity: params.entity,
    ...(params.ids ? { ids: params.ids } : {}),
    version: Date.now(),
    scope: params.scope,
  };

  cacheService.invalidatePrefix("coordinator:");
  cacheService.invalidatePrefix("learning:");

  emitToRooms(params.rooms, SOCKET_EVENTS.CACHE_INVALIDATE, payload);
  if (params.domainEvent) {
    emitToRooms(params.rooms, params.domainEvent, payload);
  }

  return payload;
}

export const realtimeService = {
  setSocketServer,
  setRealtimeObserver,
  emitToRooms,
  broadcastInvalidation,
};
