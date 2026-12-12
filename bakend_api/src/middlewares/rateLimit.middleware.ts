// Phase 2: Tiered rate limiting middleware (global API, auth endpoints, public forms).
// Implement with express-rate-limit (backed by Redis in production) per Phase 2.

import type { NextFunction, Request, Response } from "express";

export function apiRateLimiter(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next();
}

export function authRateLimiter(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next();
}

export function publicFormRateLimiter(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next();
}
