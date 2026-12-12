// Phase 2 & Phase 3: Centralized security-first constants (Helmet, CORS, Cookies, Lockout).
import type { CorsOptions } from "cors";
import type { CookieOptions } from "express";
import type { HelmetOptions } from "helmet";
import { ForbiddenError } from "../utils/errors.js";

export const SECURITY_CONSTANTS = {
  accessCookieName: "songa_access_token",
  refreshCookieName: "songa_refresh_token",
  csrfHeaderName: "x-songa-csrf",
  csrfCookieName: "songa_csrf_token",
  requestIdHeaderName: "x-request-id",
  minPasswordLength: 10,
  minorMinAge: 15,
  minorUpperAge: 17,
  programMaxAge: 35,
} as const;

export function parseAllowedOrigins(rawOrigins: string): string[] {
  return rawOrigins
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0 && origin !== "*");
}

export function buildHelmetOptions(isProduction: boolean): HelmetOptions {
  return {
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    frameguard: { action: "deny" },
    noSniff: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    hsts: isProduction
      ? {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: true,
        }
      : false,
  };
}

export function buildCorsOptions(allowedOrigins: string[]): CorsOptions {
  const originSet = new Set(allowedOrigins.map((o) => o.replace(/\/+$/, "")));

  return {
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      SECURITY_CONSTANTS.csrfHeaderName,
      SECURITY_CONSTANTS.requestIdHeaderName,
      "If-None-Match",
    ],
    exposedHeaders: [SECURITY_CONSTANTS.requestIdHeaderName, "ETag"],
    maxAge: 600,
    origin: (origin, callback) => {
      // Allow server-to-server / curl / same-origin non-browser requests with no Origin header
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalized = origin.replace(/\/+$/, "");
      if (originSet.has(normalized)) {
        callback(null, true);
        return;
      }

      callback(new ForbiddenError(`Origin ${origin} is not allowed by CORS policy`));
    },
  };
}

export function buildAuthCookieOptions(options: {
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  maxAgeMs: number;
  httpOnly?: boolean;
}): CookieOptions {
  return {
    httpOnly: options.httpOnly ?? true,
    secure: options.secure,
    sameSite: options.sameSite,
    path: "/",
    maxAge: options.maxAgeMs,
  };
}
