// Phase 8: Authenticated CMS routes (public content, articles, events, testimonials safeguarding, newsletter, contact inbox).
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";

export const cmsRoutes = Router();
cmsRoutes.use(authenticate);
