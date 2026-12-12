// Phase 8: Authenticated Finance & Girls' Scrunchies sustainability routes (transactions, budgets, products, sales, reports).
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const financeRoutes = Router();
financeRoutes.use(authenticate);
