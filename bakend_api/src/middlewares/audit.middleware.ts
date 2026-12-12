// Phase 9: Automatic mutation audit logging middleware (append-only).
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "./auth.middleware.js";
import { writeAuditLog } from "../services/audit.service.js";
import { logger } from "../utils/logger.js";

export function auditAction(module: string, action: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on("finish", () => {
      const authReq = req as AuthenticatedRequest;
      const status = res.statusCode >= 400 ? "failed" : "success";
      const targetId =
        typeof req.params?.id === "string" ? req.params.id : null;

      void writeAuditLog({
        userId: authReq.user?.id ?? null,
        action,
        module,
        targetId,
        ipAddress: req.ip ?? null,
        userAgent: req.header("user-agent") ?? null,
        description: `${req.method} ${req.originalUrl} (${res.statusCode})`,
        status,
      }).catch((err) => {
        logger.warn({ err, module, action }, "Failed to write audit log entry");
      });
    });
    next();
  };
}
