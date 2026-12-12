// Phase 2+: Master v1 API router.
// SECURITY RULE: All non-public routers MUST mount `authenticate` before handlers.

import { Router } from "express";
import { authRoutes } from "./auth.routes.js";
import { publicRoutes } from "./public.routes.js";
import { mediaRoutes } from "./media.routes.js";
import { applicationsRoutes } from "./applications.routes.js";
import { programsRoutes } from "./programs.routes.js";
import { learningRoutes } from "./learning.routes.js";
import { cmsRoutes } from "./cms.routes.js";
import { financeRoutes } from "./finance.routes.js";
import { adminRoutes } from "./admin.routes.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRoutes);
apiRouter.use("/public", publicRoutes);
apiRouter.use("/media", mediaRoutes);
apiRouter.use("/applications", applicationsRoutes);
apiRouter.use("/programs", programsRoutes);
apiRouter.use("/learning", learningRoutes);
apiRouter.use("/cms", cmsRoutes);
apiRouter.use("/finance", financeRoutes);
apiRouter.use("/admin", adminRoutes);
