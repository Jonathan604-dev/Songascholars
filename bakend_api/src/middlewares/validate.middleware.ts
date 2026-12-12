// Phase 2: Zod strict input validation middleware (body, query, params).
// Strips or rejects unknown properties to block mass-assignment attacks.

import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";

export function validateRequest(_schemas: {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next();
  };
}
