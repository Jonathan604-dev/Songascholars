// Phase 2: Global security-safe error handler.
// Never exposes stack traces, raw SQL errors, or internal secrets in production responses.
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

interface PgLikeError extends Error {
  code?: string;
  constraint?: string;
  detail?: string;
}

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) return false;
  const syntaxErr = err as SyntaxError & { status?: number; type?: string };
  return syntaxErr.status === 400 || syntaxErr.type === "entity.parse.failed";
}

function mapPostgresError(err: PgLikeError): {
  statusCode: number;
  code: string;
  message: string;
} | null {
  switch (err.code) {
    case "23505":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "A record with this unique value already exists",
      };
    case "23503":
      return {
        statusCode: 400,
        code: "FOREIGN_KEY_VIOLATION",
        message: "Referenced resource does not exist",
      };
    case "23514":
      return {
        statusCode: 422,
        code: "CONSTRAINT_VIOLATION",
        message: "Request violates a database integrity or safeguarding constraint",
      };
    case "22P02":
      return {
        statusCode: 400,
        code: "INVALID_INPUT",
        message: "Invalid identifier or data format",
      };
    default:
      return null;
  }
}

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} not found`,
      404,
      "ROUTE_NOT_FOUND"
    )
  );
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isProduction = process.env.NODE_ENV === "production";
  const requestId = (req as Request & { requestId?: string }).requestId;

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId, path: req.originalUrl }, err.message);
    } else {
      logger.warn({ requestId, code: err.code, path: req.originalUrl }, err.message);
    }

    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({
      error: "Malformed JSON request payload",
      code: "MALFORMED_JSON",
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: "Request validation failed",
      code: "VALIDATION_ERROR",
      details: err.flatten(),
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  if (err instanceof Error) {
    const pgMapped = mapPostgresError(err as PgLikeError);
    if (pgMapped) {
      logger.warn(
        { requestId, pgCode: (err as PgLikeError).code, path: req.originalUrl },
        pgMapped.message
      );
      res.status(pgMapped.statusCode).json({
        error: pgMapped.message,
        code: pgMapped.code,
        ...(requestId ? { requestId } : {}),
      });
      return;
    }

    logger.error({ err, requestId, path: req.originalUrl }, "Unhandled server error");
    res.status(500).json({
      error: isProduction ? "Internal server error" : err.message,
      code: "INTERNAL_ERROR",
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  logger.error({ err, requestId, path: req.originalUrl }, "Unknown thrown error");
  res.status(500).json({
    error: "Internal server error",
    code: "INTERNAL_ERROR",
    ...(requestId ? { requestId } : {}),
  });
}
