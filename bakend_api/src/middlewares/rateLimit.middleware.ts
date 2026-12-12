// Phase 2: Tiered rate limiting middleware (global API, auth endpoints, public forms).
import rateLimit from "express-rate-limit";
import type { Request } from "express";

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

function getClientIpKey(req: Request): string {
  const rawIp = req.ip ?? req.socket.remoteAddress ?? "unknown";
  return rawIp.replace(/^::ffff:/, "");
}

export function createApiRateLimiter(config?: Partial<RateLimitConfig>) {
  return rateLimit({
    windowMs: config?.windowMs ?? Number(process.env.RATE_LIMIT_WINDOW_MS || 900_000),
    limit: config?.max ?? Number(process.env.RATE_LIMIT_MAX_REQUESTS || 300),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => `api:${getClientIpKey(req)}`,
    handler: (_req, res) => {
      res.status(429).json({
        error: "Too many requests, please try again later",
        code: "RATE_LIMIT_EXCEEDED",
      });
    },
  });
}

export function createAuthRateLimiter(config?: Partial<RateLimitConfig>) {
  return rateLimit({
    windowMs: config?.windowMs ?? Number(process.env.RATE_LIMIT_WINDOW_MS || 900_000),
    limit: config?.max ?? Number(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || 15),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => {
      const bodyEmail =
        typeof (req.body as Record<string, unknown> | undefined)?.email === "string"
          ? ((req.body as Record<string, string>).email ?? "").trim().toLowerCase()
          : "";
      return `auth:${getClientIpKey(req)}:${bodyEmail}`;
    },
    handler: (_req, res) => {
      res.status(429).json({
        error: "Too many authentication attempts, please try again later",
        code: "AUTH_RATE_LIMIT_EXCEEDED",
      });
    },
  });
}

export function createPublicFormRateLimiter(config?: Partial<RateLimitConfig>) {
  return rateLimit({
    windowMs: config?.windowMs ?? Number(process.env.RATE_LIMIT_WINDOW_MS || 900_000),
    limit:
      config?.max ??
      Number(process.env.PUBLIC_FORM_RATE_LIMIT_MAX_REQUESTS || 20),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => `public-form:${getClientIpKey(req)}`,
    handler: (_req, res) => {
      res.status(429).json({
        error: "Too many form submissions, please try again later",
        code: "FORM_RATE_LIMIT_EXCEEDED",
      });
    },
  });
}

export const apiRateLimiter = createApiRateLimiter();
export const authRateLimiter = createAuthRateLimiter();
export const publicFormRateLimiter = createPublicFormRateLimiter();
