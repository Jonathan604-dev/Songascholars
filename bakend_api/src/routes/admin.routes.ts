// Phase 9: Authenticated Admin & Super Admin governance routes (users, roles, permission matrix, staff, settings, audit logs, encrypted backups, notifications).
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const adminRoutes = Router();
adminRoutes.use(authenticate);
