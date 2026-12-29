// Phase 2: Zod strict input validation middleware (body, query, params).
// Rejects unknown properties on ZodObject schemas to block mass-assignment attacks.
import type { NextFunction, Request, Response } from "express";
import { z, type ZodErrorMap, type ZodTypeAny } from "zod";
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

/** Plain words for the checks that have no message of their own. */
const plainErrors: ZodErrorMap = (issue, ctx) => {
  if (issue.code === "too_small") {
    if (issue.type === "string") {
      return {
        message: Number(issue.minimum) <= 1 ? "write something here" : `write at least ${issue.minimum} letters or numbers`,
      };
    }
    if (issue.type === "array") return { message: `add at least ${issue.minimum}` };
    if (issue.type === "number") return { message: `must be ${issue.minimum} or more` };
  }
  if (issue.code === "too_big") {
    if (issue.type === "string") return { message: `write at most ${issue.maximum} letters` };
    if (issue.type === "array") return { message: `add at most ${issue.maximum}` };
    if (issue.type === "number") return { message: `must be ${issue.maximum} or less` };
  }
  if (issue.code === "invalid_type" && ["undefined", "null"].includes(issue.received)) {
    return { message: "this is missing" };
  }
  if (issue.code === "invalid_string") {
    if (issue.validation === "email") return { message: "this is not a correct email address" };
    if (issue.validation === "url") return { message: "this is not a correct link. It should start with https://" };
    if (issue.validation === "datetime") return { message: "this is not a correct date" };
  }
  if (issue.code === "invalid_enum_value") return { message: "choose one of the options" };
  return { message: ctx.defaultError };
};
z.setErrorMap(plainErrors);

/**
 * Turns schema errors into a sentence people can act on, for example
 * "Please check: Meeting link (Invalid url)". Full details stay in `details`.
 */
function describeErrors(errors: Record<string, unknown>): string {
  const problems = Object.values(errors).flatMap((e) => {
    const { fieldErrors = {}, formErrors = [] } = e as {
      fieldErrors?: Record<string, string[] | undefined>;
      formErrors?: string[];
    };
    return [
      ...Object.entries(fieldErrors).map(([field, messages]) => {
        const words = field.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
        const label = words.charAt(0).toUpperCase() + words.slice(1);
        return `${label} (${messages?.[0] ?? "invalid"})`;
      }),
      ...formErrors,
    ];
  });
  return problems.length > 0
    ? `Please check: ${problems.slice(0, 3).join(", ")}`
    : "Some of the information sent is not valid";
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
      next(new ValidationError(describeErrors(errors), errors));
      return;
    }

    (req as Request & { validated?: ValidatedPayload }).validated = validated;
    next();
  };
}
