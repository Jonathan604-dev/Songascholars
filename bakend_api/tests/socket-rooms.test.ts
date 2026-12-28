import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { setSocketServer } from "../src/services/realtime.service.js";
import { attachSocketServer, setSocketAuthDeps } from "../src/sockets/index.js";
import { signAccessToken } from "../src/utils/jwt.js";

const savedSecret = process.env.JWT_ACCESS_SECRET;
afterEach(() => {
  process.env.JWT_ACCESS_SECRET = savedSecret;
  setSocketAuthDeps(null);
  setSocketServer(null);
});

it("keeps learners who finished a course in its live group, but not those who left", async () => {
  process.env.JWT_ACCESS_SECRET = "socket-rooms-test-secret-minimum-32-chars";
  const enrolments = [
    { cohort_id: "now", status: "active" },
    { cohort_id: "finished", status: "completed" },
    { cohort_id: "left", status: "withdrawn" },
  ];
  setSocketAuthDeps({
    query: async <T extends QueryResultRow = QueryResultRow>(text: string) => {
      let rows: unknown[] = [];
      if (text.includes("FROM user_sessions")) {
        const expires_at = new Date(Date.now() + 60_000).toISOString();
        rows = [{ session_id: "s", user_id: "u", role: "participant", status: "active", revoked_at: null, expires_at }];
      } else if (text.includes("FROM enrollments")) {
        const [, sign, status] = /status (=|<>) '(\w+)'/.exec(text) ?? [];
        rows = enrolments.filter((e) => (e.status === status) === (sign === "="));
      }
      return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
    },
  });
  const server = http.createServer();
  const io = attachSocketServer(server, { corsAllowedOrigins: "http://localhost:3000" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    // The plain HTTP form of the Socket.IO handshake, so no client package is needed.
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/socket.io/?EIO=4&transport=polling`;
    const open = await (await fetch(url)).text();
    const { sid } = JSON.parse(open.slice(1)) as { sid: string };
    const token = signAccessToken({ sub: "u", role: "participant", sid: "s" });
    await fetch(`${url}&sid=${sid}`, { method: "POST", body: `40${JSON.stringify({ token })}` });
    await vi.waitFor(() => expect(io.sockets.adapter.rooms.has("user:u")).toBe(true));
    const rooms = [...io.sockets.adapter.rooms.keys()].filter((r) => r.startsWith("cohort:"));
    expect(rooms.sort()).toEqual(["cohort:finished", "cohort:now"]);
  } finally {
    await io.close();
  }
});
