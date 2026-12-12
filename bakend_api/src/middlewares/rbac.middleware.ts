// Phase 3: Fine-grained RBAC & program-scope authorization middleware.
// Enforces 9-role PermissionMatrix (module, action, scope: own | assigned | all)
// and prevents privilege escalation (e.g. Admin cannot edit/promote Super Admin).

import type { NextFunction, Request, Response } from "express";
import type { PermissionAction, PermissionModule } from "../types/index.js";

export function authorize(
  _module: PermissionModule,
  _action: PermissionAction
) {
  return (_req: Request, res: Response, _next: NextFunction): void => {
    res.status(501).json({
      error: "Not implemented — complete Phase 3 (authorize middleware).",
    });
  };
}
