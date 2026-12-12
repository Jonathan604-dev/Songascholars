// Phase 4: Authenticated Neon S3 presigned upload/download & media library routes.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const mediaRoutes = Router();
mediaRoutes.use(authenticate);
