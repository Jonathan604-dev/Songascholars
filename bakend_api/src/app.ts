// Phase 2: Express application factory with security-first middleware chain.
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { checkDatabaseHealth } from "./config/database.js";
import {
  buildCorsOptions,
  buildHelmetOptions,
  parseAllowedOrigins,
} from "./config/security.js";
import { createCsrfOriginMiddleware } from "./middlewares/csrf.middleware.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createPublicFormRateLimiter,
} from "./middlewares/rateLimit.middleware.js";
import { requestIdMiddleware } from "./middlewares/requestId.middleware.js";
import { apiRouter } from "./routes/index.js";
import { createHttpLogger } from "./utils/logger.js";
import { trustedProxyHops } from "./utils/public-url.js";

export interface CreateAppOptions {
  nodeEnv?: string;
  apiPrefix?: string;
  corsAllowedOrigins?: string;
  cookieSecret?: string;
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
  authRateLimitMaxRequests?: number;
  publicFormRateLimitMaxRequests?: number;
  enableHttpLogging?: boolean;
  healthChecker?: () => Promise<{ ok: boolean; latencyMs: number }>;
  configureRoutes?: (app: Express) => void;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const isProduction = nodeEnv === "production";
  const apiPrefix = options.apiPrefix ?? process.env.API_PREFIX ?? "/api/v1";
  const allowedOrigins = parseAllowedOrigins(
    options.corsAllowedOrigins ??
      process.env.CORS_ALLOWED_ORIGINS ??
      "http://localhost:3000"
  );
  const cookieSecret =
    options.cookieSecret ?? process.env.COOKIE_SECRET ?? undefined;
  const healthChecker = options.healthChecker ?? checkDatabaseHealth;

  // 1. Reverse proxy trust & hide X-Powered-By
  app.set("trust proxy", trustedProxyHops());
  app.disable("x-powered-by");

  // 2. Request correlation ID (x-request-id)
  app.use(requestIdMiddleware);

  // 3. Security headers (Helmet: CSP, HSTS in prod, noSniff, frameguard deny, referrerPolicy)
  app.use(helmet(buildHelmetOptions(isProduction)));

  // 4. Strict CORS allowlist with credentials (never wildcard '*')
  app.use(cors(buildCorsOptions(allowedOrigins)));

  // 5. Structured Pino HTTP logger with automatic sensitive-field redaction
  if (options.enableHttpLogging ?? nodeEnv !== "test") {
    app.use(createHttpLogger());
  }

  // 6. Compression, JSON body limit (5mb to support flyer image uploads), signed/unsigned cookie parser
  app.use(compression());
  app.use(express.json({ limit: "5mb" }));
  app.use(cookieParser(cookieSecret));

  // 7. Strict Origin / Referer + CSRF protection for state-changing requests
  app.use(createCsrfOriginMiddleware(allowedOrigins));

  // 8. Health & readiness probes (zero secrets exposed)
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "songa-scholars-api" });
  });

  app.get("/health/ready", async (_req, res) => {
    try {
      const db = await healthChecker();
      res.json({
        status: "ready",
        service: "songa-scholars-api",
        database: db.ok ? "ok" : "degraded",
        latencyMs: db.latencyMs,
      });
    } catch {
      res.status(503).json({
        status: "not_ready",
        service: "songa-scholars-api",
        database: "unavailable",
      });
    }
  });

  // Optional hook for mounting extra test routes before rate-limit / 404 handlers
  if (options.configureRoutes) {
    options.configureRoutes(app);
  }

  // 9. Tiered rate limiters
  const windowMs =
    options.rateLimitWindowMs ?? Number(process.env.RATE_LIMIT_WINDOW_MS || 900_000);
  const globalLimiter = createApiRateLimiter({
    windowMs,
    max:
      options.rateLimitMaxRequests ??
      Number(process.env.RATE_LIMIT_MAX_REQUESTS || 300),
  });
  const authLimiter = createAuthRateLimiter({
    windowMs,
    max:
      options.authRateLimitMaxRequests ??
      Number(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || 15),
  });
  const publicFormLimiter = createPublicFormRateLimiter({
    windowMs,
    max:
      options.publicFormRateLimitMaxRequests ??
      Number(process.env.PUBLIC_FORM_RATE_LIMIT_MAX_REQUESTS || 20),
  });

  app.use(apiPrefix, globalLimiter);
  app.use(`${apiPrefix}/auth/login`, authLimiter);
  app.use(`${apiPrefix}/auth/register`, authLimiter);
  app.use(`${apiPrefix}/auth/forgot-password`, authLimiter);
  app.use(`${apiPrefix}/public/contact`, publicFormLimiter);
  app.use(`${apiPrefix}/public/newsletter`, publicFormLimiter);
  app.use(`${apiPrefix}/public/events/:slug/register`, publicFormLimiter);

  // 10. Master API router + 404 + production-safe global error handler
  app.use(apiPrefix, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
