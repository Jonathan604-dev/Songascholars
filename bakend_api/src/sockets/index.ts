// Phase 9: Authenticated Socket.IO real-time sync & cache-invalidation engine.
// Public visitors join read-only `public` room only; authenticated users join isolated
// `user:<id>`, `role:<role>`, `program:<id>`, and `cohort:<id>` rooms.
import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { getPool, type QueryExecutor } from "../config/database.js";
import { parseAllowedOrigins, SECURITY_CONSTANTS } from "../config/security.js";
import { setSocketServer } from "../services/realtime.service.js";
import type { RoleKey } from "../types/index.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { logger } from "../utils/logger.js";

export interface SocketAuthDeps {
  query: QueryExecutor["query"];
}

let customDeps: SocketAuthDeps | null = null;

export function setSocketAuthDeps(deps: SocketAuthDeps | null): void {
  customDeps = deps;
}

function getQuery(): QueryExecutor["query"] {
  if (customDeps) return customDeps.query;
  return (text, params) => getPool().query(text, params ? [...params] : undefined);
}

function parseCookieHeader(rawCookie: string | undefined): Record<string, string> {
  if (!rawCookie) return {};
  const result: Record<string, string> = {};
  for (const part of rawCookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const name = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      result[name] = decodeURIComponent(val);
    }
  }
  return result;
}

function extractSocketToken(socket: Socket): string | null {
  const cookies = parseCookieHeader(socket.handshake.headers.cookie);
  const cookieToken = cookies[SECURITY_CONSTANTS.accessCookieName];
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim().length > 0) {
    return authToken.trim();
  }

  const authHeader = socket.handshake.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }

  return null;
}

export interface SocketUserContext {
  userId: string;
  role: RoleKey;
  sessionId: string;
  programIds: string[];
  cohortIds: string[];
  /** Classrooms of the programs a coordinator or manager looks after. */
  staffCohortIds: string[];
}

export function attachSocketServer(
  httpServer: HttpServer,
  options?: { corsAllowedOrigins?: string; path?: string }
): SocketIOServer {
  const allowedOrigins = parseAllowedOrigins(
    options?.corsAllowedOrigins ??
      process.env.CORS_ALLOWED_ORIGINS ??
      "http://localhost:3000"
  );

  const io = new SocketIOServer(httpServer, {
    path: options?.path ?? process.env.SOCKET_IO_PATH ?? "/socket.io",
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    pingInterval: Number(process.env.SOCKET_PING_INTERVAL_MS || 25_000),
    pingTimeout: Number(process.env.SOCKET_PING_TIMEOUT_MS || 20_000),
  });

  // Handshake authentication & room resolution middleware
  io.use(async (socket, next) => {
    const rawToken = extractSocketToken(socket);

    // Public visitor (zero credentials): read-only `public` room ONLY
    if (!rawToken) {
      socket.data.isAuthenticated = false;
      socket.data.user = null;
      next();
      return;
    }

    try {
      const payload = verifyAccessToken(rawToken);
      const query = getQuery();

      const sessionRes = await query<{
        session_id: string;
        user_id: string;
        role: RoleKey;
        status: string;
        revoked_at: string | Date | null;
        expires_at: string | Date;
      }>(
        `
          SELECT s.id AS session_id, u.id AS user_id, u.role, u.status,
                 s.revoked_at, s.expires_at
          FROM user_sessions s
          INNER JOIN users u ON u.id = s.user_id
          WHERE s.id = $1 AND s.user_id = $2
        `,
        [payload.sid, payload.sub]
      );

      const row = sessionRes.rows[0];
      if (
        !row ||
        row.status !== "active" ||
        row.revoked_at !== null ||
        new Date(row.expires_at).getTime() <= Date.now()
      ) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      const [progRes, enrollRes, mentorRes] = await Promise.all([
        query<{ program_id: string }>(
          "SELECT program_id FROM program_staff_assignments WHERE user_id = $1",
          [row.user_id]
        ),
        query<{ cohort_id: string }>(
          // Learners who finished a course can still open it, so they follow it too
          "SELECT cohort_id FROM enrollments WHERE participant_id = $1 AND status <> 'withdrawn'",
          [row.user_id]
        ),
        query<{ cohort_id: string }>(
          // Coordinators and managers follow every cohort of the programs they are assigned to
          `
            SELECT cohort_id FROM cohort_mentors WHERE mentor_id = $1
            UNION
            SELECT c.id
            FROM cohorts c
            INNER JOIN program_activities a ON a.id = c.activity_id
            INNER JOIN program_staff_assignments psa ON psa.program_id = a.program_id
            INNER JOIN users u ON u.id = psa.user_id
            WHERE psa.user_id = $1 AND u.role IN ('coordinator', 'manager')
          `,
          [row.user_id]
        ),
      ]);

      const programIds = progRes.rows.map((r) => r.program_id);
      const isProgramStaff = row.role === "coordinator" || row.role === "manager";
      const staffCohorts =
        isProgramStaff && programIds.length > 0
          ? await query<{ id: string }>(
              `SELECT c.id FROM cohorts c
               INNER JOIN program_activities pa ON pa.id = c.activity_id
               WHERE pa.program_id = ANY($1::uuid[])`,
              [programIds]
            )
          : { rows: [] };

      const cohortIdSet = new Set<string>([
        ...enrollRes.rows.map((r) => r.cohort_id),
        ...mentorRes.rows.map((r) => r.cohort_id),
      ]);

      const ctx: SocketUserContext = {
        userId: row.user_id,
        role: row.role,
        sessionId: row.session_id,
        programIds,
        cohortIds: Array.from(cohortIdSet),
        staffCohortIds: staffCohorts.rows.map((r) => r.id),
      };

      socket.data.isAuthenticated = true;
      socket.data.user = ctx;
      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    void socket.join("public");

    const ctx = socket.data.user as SocketUserContext | null;
    if (socket.data.isAuthenticated && ctx) {
      void socket.join(`user:${ctx.userId}`);
      void socket.join(`role:${ctx.role}`);
      for (const pid of ctx.programIds) {
        void socket.join(`program:${pid}`);
      }
      for (const cid of ctx.cohortIds) {
        void socket.join(`cohort:${cid}`);
      }
      for (const cid of ctx.staffCohortIds) {
        void socket.join(`staff-cohort:${cid}`);
      }
      logger.debug(
        { userId: ctx.userId, role: ctx.role },
        "Authenticated Socket.IO client joined isolated rooms"
      );
    }

    // Security: never allow clients to self-join arbitrary private rooms
    socket.on("join", () => {
      socket.emit("error", { code: "FORBIDDEN", message: "Room joins are server-managed" });
    });
  });

  setSocketServer(io);
  return io;
}
