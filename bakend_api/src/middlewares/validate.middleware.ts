// Phase 2: Zod strict input validation middleware (body, query, params).
// Rejects unknown properties on ZodObject schemas to block mass-assignment attacks.
import type { NextFunction, Request, Response } from "express";
import { z, type ZodTypeAny } from "zod";
import { ValidationError } from "../utils/errors.js";

export interface ValidatedPayload {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

function ensureStrict(schema: ZodTypeAny): ZodTypeAny {
  if (schema instanceof z.ZodObject) {
    return schema.strict();
  }
  return schema;
}

export function validateRequest(schemas: {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}) {
  const strictBody = schemas.body ? ensureStrict(schemas.body) : undefined;
  const strictQuery = schemas.query ? ensureStrict(schemas.query) : undefined;
  const strictParams = schemas.params ? ensureStrict(schemas.params) : undefined;

  return (req: Request, _res: Response, next: NextFunction): void => {
    const errors: Record<string, unknown> = {};
    const validated: ValidatedPayload = {};

    if (strictBody) {
      const result = strictBody.safeParse(req.body);
      if (!result.success) {
        errors.body = result.error.flatten();
      } else {
        req.body = result.data;
        validated.body = result.data;
      }
    }

    if (strictQuery) {
      const result = strictQuery.safeParse(req.query);
      if (!result.success) {
        errors.query = result.error.flatten();
      } else {
        validated.query = result.data;
      }
    }

    if (strictParams) {
      const result = strictParams.safeParse(req.params);
      if (!result.success) {
        errors.params = result.error.flatten();
      } else {
        req.params = result.data as Record<string, string>;
        validated.params = result.data;
      }
    }

    if (Object.keys(errors).length > 0) {
      next(new ValidationError("Request validation failed", errors));
      return;
    }

    (req as Request & { validated?: ValidatedPayload }).validated = validated;
    next();
  };
}
