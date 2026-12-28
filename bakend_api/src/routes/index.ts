// Phase 2+: Master v1 API router.
// SECURITY RULE: All non-public routers MUST mount `authenticate` before handlers.

import { Router } from "express";
import { authRoutes } from "./auth.routes.js";
import { publicRoutes } from "./public.routes.js";
import { mediaRoutes } from "./media.routes.js";
import { applicationsRoutes } from "./applications.routes.js";
import { programsRoutes } from "./programs.routes.js";
import { learningRoutes } from "./learning.routes.js";
import { studentProgressRoutes } from "./student-progress.routes.js";
import { aiPracticeRoutes } from "./ai-practice.routes.js";
import { guidanceRoutes } from "./guidance.routes.js";
import { liveClassRoutes } from "./live-classes.routes.js";
import { communityRoutes } from "./community.routes.js";
import { studyToolsRoutes } from "./study-tools.routes.js";
import { cmsRoutes } from "./cms.routes.js";
import { financeRoutes } from "./finance.routes.js";
import { adminRoutes } from "./admin.routes.js";
import {
  notificationsRoutes,
  supportRoutes,
  usersSelfServiceRoutes,
} from "./selfService.routes.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRoutes);
apiRouter.use("/public", publicRoutes);
apiRouter.use("/media", mediaRoutes);
apiRouter.use("/applications", applicationsRoutes);
apiRouter.use("/users", usersSelfServiceRoutes);
apiRouter.use("/notifications", notificationsRoutes);
apiRouter.use("/support", supportRoutes);
apiRouter.use("/programs", programsRoutes);
apiRouter.use("/learning", learningRoutes);
apiRouter.use("/student-progress", studentProgressRoutes);
apiRouter.use("/guidance", guidanceRoutes);
apiRouter.use("/live-classes", liveClassRoutes);
apiRouter.use("/community", communityRoutes);
apiRouter.use("/ai", aiPracticeRoutes);
apiRouter.use("/study", studyToolsRoutes);
apiRouter.use("/cms", cmsRoutes);
apiRouter.use("/finance", financeRoutes);
apiRouter.use("/admin", adminRoutes);
