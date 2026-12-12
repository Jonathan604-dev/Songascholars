// Phase 7: Authenticated learning delivery routes (enrollments, sessions, attendance, materials, assignments, submissions, assessments, certificates, feedback, messages).
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const learningRoutes = Router();
learningRoutes.use(authenticate);
