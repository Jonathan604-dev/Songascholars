// Phase 2 & Phase 9: HTTP + Socket.IO server entrypoint with fail-fast env & graceful shutdown.
import http from "node:http";
import { createApp } from "./app.js";
import { assertNeonTlsUrl, disconnectDatabase } from "./config/database.js";
import { loadEnv } from "./config/env.js";
import { startClassReminders, stopClassReminders } from "./services/class-reminders.service.js";
import { attachSocketServer } from "./sockets/index.js";
import { logger } from "./utils/logger.js";

const env = loadEnv();
assertNeonTlsUrl(env.DATABASE_URL, "DATABASE_URL");
assertNeonTlsUrl(env.DIRECT_URL, "DIRECT_URL");

const app = createApp({
  nodeEnv: env.NODE_ENV,
  apiPrefix: env.API_PREFIX,
  corsAllowedOrigins: env.CORS_ALLOWED_ORIGINS,
  cookieSecret: env.COOKIE_SECRET,
  rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
  rateLimitMaxRequests: env.RATE_LIMIT_MAX_REQUESTS,
  authRateLimitMaxRequests: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  publicFormRateLimitMaxRequests: env.PUBLIC_FORM_RATE_LIMIT_MAX_REQUESTS,
});

const server = http.createServer(app);
attachSocketServer(server);
startClassReminders();

let isShuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  stopClassReminders();

  logger.info({ signal }, "Received shutdown signal; closing HTTP server and PostgreSQL pool");

  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out after 10s; forcing exit");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await disconnectDatabase();
    clearTimeout(forceExitTimer);
    logger.info("Graceful shutdown complete");
    process.exit(0);
  } catch (err) {
    logger.error({ err }, "Error during graceful shutdown");
    process.exit(1);
  }
}

process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});

server.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, apiPrefix: env.API_PREFIX },
    "Songa Scholars API listening"
  );
});
