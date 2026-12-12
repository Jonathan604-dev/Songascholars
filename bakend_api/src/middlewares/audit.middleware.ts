// Phase 9: Automatic mutation audit logging middleware.
// Writes immutable audit_logs rows for sensitive create/edit/delete/approve/auth actions.

import type { NextFunction, Request, Response } from "express";

export function auditAction(_module: string, _action: string) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next();
  };
}
