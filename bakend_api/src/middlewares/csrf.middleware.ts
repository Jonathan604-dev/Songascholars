// Phase 2: Strict Origin / Referer & CSRF protection for state-changing requests.
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { SECURITY_CONSTANTS } from "../config/security.js";
import { ForbiddenError } from "../utils/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function extractOrigin(headerValue: string): string | null {
  try {
    const parsed = new URL(headerValue);
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createCsrfOriginMiddleware(allowedOrigins: string[]) {
  const allowedSet = new Set(allowedOrigins.map((o) => o.replace(/\/+$/, "")));

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const originHeader = req.header("origin");
    const refererHeader = req.header("referer");

    if (originHeader) {
      const normalizedOrigin = extractOrigin(originHeader);
      if (!normalizedOrigin || !allowedSet.has(normalizedOrigin)) {
        next(new ForbiddenError("CSRF check failed: disallowed Origin header"));
        return;
      }
    } else if (refererHeader) {
      const normalizedReferer = extractOrigin(refererHeader);
      if (!normalizedReferer || !allowedSet.has(normalizedReferer)) {
        next(new ForbiddenError("CSRF check failed: disallowed Referer header"));
        return;
      }
    }

    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const signedCookies = (req.signedCookies ?? {}) as Record<string, string | undefined>;
    const hasAuthCookie = Boolean(
      cookies[SECURITY_CONSTANTS.accessCookieName] ||
        cookies[SECURITY_CONSTANTS.refreshCookieName] ||
        signedCookies[SECURITY_CONSTANTS.accessCookieName] ||
        signedCookies[SECURITY_CONSTANTS.refreshCookieName]
    );

    if (hasAuthCookie) {
      const csrfHeader = req.header(SECURITY_CONSTANTS.csrfHeaderName)?.trim();
      if (!csrfHeader) {
        next(
          new ForbiddenError(
            `CSRF check failed: missing ${SECURITY_CONSTANTS.csrfHeaderName} header`
          )
        );
        return;
      }

      const csrfCookie = cookies[SECURITY_CONSTANTS.csrfCookieName];
      if (csrfCookie && !timingSafeEqualString(csrfHeader, csrfCookie)) {
        next(new ForbiddenError("CSRF check failed: token mismatch"));
        return;
      }
    }

    next();
  };
}
