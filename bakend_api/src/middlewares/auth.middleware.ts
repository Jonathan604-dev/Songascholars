// Phase 3: Strict JWT + HTTP-only cookie authentication middleware.
// SECURITY FIRST: Default-deny. Every protected API route MUST pass this middleware.
// Rejects missing, expired, malformed, or revoked tokens with 401 Unauthorized.

import type { NextFunction, Request, Response } from "express";

export function authenticate(
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  res.status(501).json({
    error: "Not implemented — complete Phase 3 (authenticate middleware).",
  });
}
