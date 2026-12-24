import { beforeEach, describe, expect, it, vi } from "vitest";

const socket = {
  connected: true,
  active: true,
  on: vi.fn(),
  io: { on: vi.fn() },
  connect: vi.fn(() => {
    socket.connected = true;
  }),
  disconnect: vi.fn(() => {
    socket.connected = false;
  }),
};

vi.mock("socket.io-client", () => ({ io: vi.fn(() => socket) }));
vi.mock("@/lib/cache/idb-cache", () => ({
  clearPrivateIndexedDbCache: vi.fn(),
  invalidateEntityCache: vi.fn(),
  markPortalCacheStale: vi.fn(),
}));

import { connectRealtimeSocket, reconnectRealtimeSocket } from "@/lib/realtime/socket-client";

describe("live connection after signing in", () => {
  beforeEach(() => vi.clearAllMocks());

  it("replaces the anonymous connection of the sign-in page", () => {
    connectRealtimeSocket();
    reconnectRealtimeSocket();
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });
});
