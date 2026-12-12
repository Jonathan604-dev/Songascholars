// Phase 2: Structured JSON logger with automatic redaction of passwords, tokens, and cookies.
import pino from "pino";
import pinoHttp from "pino-http";
import type { IncomingMessage, ServerResponse } from "node:http";

export const REDACTED_LOG_FIELDS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-songa-csrf']",
  "res.headers['set-cookie']",
  "req.body.password",
  "req.body.newPassword",
  "req.body.currentPassword",
  "req.body.confirmPassword",
  "req.body.refreshToken",
  "req.body.token",
  "req.body.s3_secret",
  "password",
  "newPassword",
  "refreshToken",
  "authorization",
  "cookie",
  "s3_secret",
  "S3_SECRET_ACCESS_KEY",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "COOKIE_SECRET",
  "BACKUP_ENCRYPTION_KEY",
] as const;

export function createLogger(level?: string) {
  return pino({
    level: level ?? (process.env.NODE_ENV === "test" ? "silent" : process.env.LOG_LEVEL ?? "info"),
    redact: {
      paths: [...REDACTED_LOG_FIELDS],
      censor: "[REDACTED]",
    },
    base: {
      service: "songa-scholars-api",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger();

export function createHttpLogger(customLogger = logger) {
  return pinoHttp({
    logger: customLogger,
    genReqId: (req: IncomingMessage) => {
      const headerId = req.headers["x-request-id"];
      if (typeof headerId === "string" && headerId.trim().length > 0) {
        return headerId.trim();
      }
      return (req as IncomingMessage & { requestId?: string }).requestId ?? "req";
    },
    customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) => {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
  });
}
