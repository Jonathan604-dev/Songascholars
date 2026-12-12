// Phase 8: Authenticated program, activity, cohort, opportunity & evaluation management routes.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const programsRoutes = Router();
programsRoutes.use(authenticate);
