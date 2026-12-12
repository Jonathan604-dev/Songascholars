// Phase 2: Express application factory with security-first middleware chain.
import express from "express";
import { apiRouter } from "./routes/index.js";
import { errorHandler } from "./middlewares/error.middleware.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "songa-scholars-api" });
  });

  app.use(process.env.API_PREFIX || "/api/v1", apiRouter);
  app.use(errorHandler);
  return app;
}
