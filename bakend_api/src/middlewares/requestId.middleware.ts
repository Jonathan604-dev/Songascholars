// Phase 2: Request ID (x-request-id) attachment for tracing & audit correlation.
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { SECURITY_CONSTANTS } from "../config/security.js";

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,128}$/;

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.header(SECURITY_CONSTANTS.requestIdHeaderName);
  const requestId =
    incoming && SAFE_REQUEST_ID_PATTERN.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();

  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader(SECURITY_CONSTANTS.requestIdHeaderName, requestId);
  next();
}
