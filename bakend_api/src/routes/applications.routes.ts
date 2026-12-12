// Phase 6: Authenticated application intake, review notes, recommendations, decisions & cohort enrollment routes.
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const applicationsRoutes = Router();
applicationsRoutes.use(authenticate);
