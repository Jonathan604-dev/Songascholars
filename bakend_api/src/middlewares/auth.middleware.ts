// Phase 3: Strict JWT + HTTP-only cookie authentication middleware.
// SECURITY FIRST: Default-deny. Every protected API route MUST pass this middleware.
// Rejects missing, expired, malformed, inactive-user, or revoked-session tokens with 401 Unauthorized.
import type { NextFunction, Request, Response } from "express";
import { getPool, type QueryExecutor } from "../config/database.js";
import { SECURITY_CONSTANTS } from "../config/security.js";
import type { AuthenticatedRequestUser, RoleKey } from "../types/index.js";
import { cacheService, sessionCacheKey } from "../services/cache.service.js";
import { UnauthorizedError } from "../utils/errors.js";
import { verifyAccessToken } from "../utils/jwt.js";

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedRequestUser;
}

export interface AuthMiddlewareDeps {
  query: QueryExecutor["query"];
}

let customDeps: AuthMiddlewareDeps | null = null;

export function setAuthMiddlewareDeps(deps: AuthMiddlewareDeps | null): void {
  customDeps = deps;
}

function getQuery(): QueryExecutor["query"] {
  if (customDeps) return customDeps.query;
  return (text, params) => getPool().query(text, params ? [...params] : undefined);
}

function extractAccessToken(req: Request): string | null {
  const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
  const cookieToken = cookies[SECURITY_CONSTANTS.accessCookieName];
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.header("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }

  return null;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawToken = extractAccessToken(req);
    if (!rawToken) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    const payload = verifyAccessToken(rawToken);
    const cacheKey = sessionCacheKey(payload.sub, payload.sid);
    const cachedUser = cacheService.get<AuthenticatedRequestUser>(cacheKey);
    if (cachedUser) {
      (req as AuthenticatedRequest).user = cachedUser;
      next();
      return;
    }

    const query = getQuery();

    const sessionRes = await query<{
      session_id: string;
      user_id: string;
      email: string;
      role: RoleKey;
      status: string;
      revoked_at: string | Date | null;
      expires_at: string | Date;
    }>(
      `
        SELECT s.id AS session_id, u.id AS user_id, u.email, u.role, u.status,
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
      next(new UnauthorizedError("Session is invalid, expired, or revoked"));
      return;
    }

    const assignmentsRes = await query<{ program_id: string }>(
      "SELECT program_id FROM program_staff_assignments WHERE user_id = $1",
      [row.user_id]
    );

    const authUser: AuthenticatedRequestUser = {
      id: row.user_id,
      email: row.email,
      role: row.role,
      sessionId: row.session_id,
      assignedProgramIds: assignmentsRes.rows.map((r) => r.program_id),
    };
    cacheService.set(cacheKey, authUser, 30);
    (req as AuthenticatedRequest).user = authUser;

    next();
  } catch (err) {
    // Still denied, but a database problem must not look like "signed out", or everyone is sent
    // to the sign-in page. A bad token already throws UnauthorizedError.
    next(err);
  }
}
