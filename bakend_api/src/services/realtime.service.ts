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
  | "shop"
  | "practice"
  | "messages"
  | "support"
  | "documents"
  | "community";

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

  // These are never kept in the server cache, so other pages keep theirs.
  if (!["practice", "support", "documents", "community"].includes(params.entity)) {
    cacheService.invalidatePrefix("coordinator:");
    cacheService.invalidatePrefix("learning:");
  }

  emitToRooms(params.rooms, SOCKET_EVENTS.CACHE_INVALIDATE, payload);
  if (params.domainEvent) {
    emitToRooms(params.rooms, params.domainEvent, payload);
  }

  // Staff are not in classroom rooms. They get a separate signal, not the invalidation itself,
  // so pages where staff are typing do not reload each time a student finishes a lesson.
  const staffRooms = params.rooms
    .filter((room) => room.startsWith("cohort:"))
    .map((room) => `staff-${room}`);
  if (staffRooms.length > 0) emitToRooms(staffRooms, SOCKET_EVENTS.STAFF_ACTIVITY, {});

  return payload;
}

/** Closes the live connections of someone whose account was switched off. */
export function disconnectUser(userId: string): void {
  ioInstance?.in(`user:${userId}`).disconnectSockets(true);
}

/** Adds someone's open connections to a classroom they have just joined, so they get its live updates. */
export function joinCohortRoom(userId: string, cohortId: string): void {
  ioInstance?.in(`user:${userId}`).socketsJoin(`cohort:${cohortId}`);
}

/** Stops the live updates of a classroom for someone who left it. */
export function leaveCohortRoom(userId: string, cohortId: string): void {
  ioInstance?.in(`user:${userId}`).socketsLeave(`cohort:${cohortId}`);
}

export const realtimeService = {
  joinCohortRoom,
  leaveCohortRoom,
  disconnectUser,
  setSocketServer,
  setRealtimeObserver,
  emitToRooms,
  broadcastInvalidation,
};
