// Phase 6: Authenticated application intake, review notes, recommendations, decisions & cohort enrollment routes.
import { Router, type NextFunction, type Request, type Response } from "express";
import {
  addReviewNoteController,
  minorDataAccessController,
  createApplicationController,
  decisionApplicationController,
  enrollApplicationController,
  getApplicationByIdController,
  listApplicationsReviewController,
  getMyGuardianController,
  listMyApplicationsController,
  recommendApplicationController,
  submitApplicationController,
  updateApplicationController,
  withdrawApplicationController,
} from "../controllers/applications.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  authorize,
  getEffectivePermissionsForRole,
  type AuthorizedRequest,
} from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import {
  addReviewNoteBodySchema,
  minorDataAccessBodySchema,
  createApplicationBodySchema,
  decisionApplicationBodySchema,
  enrollApplicationBodySchema,
  listApplicationsQuerySchema,
  recommendApplicationBodySchema,
  submitApplicationBodySchema,
  updateApplicationBodySchema,
  withdrawApplicationBodySchema,
} from "../validators/applications.validator.js";
import { uuidParamSchema } from "../validators/common.validator.js";

export const applicationsRoutes = Router();

// SECURITY: Every route under /api/v1/applications requires authentication
applicationsRoutes.use(authenticate);

// Reviewer decision/enrollment gate: allows roles with applications:approve OR coordinator (further gated by platform_settings)
async function authorizeReviewerAction(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authReq = req as AuthorizedRequest;
  if (!authReq.user) {
    next(new UnauthorizedError("Authentication required"));
    return;
  }
  const perms = await getEffectivePermissionsForRole(authReq.user.role);
  const rule = perms.applications;
  const canAct =
    rule &&
    (rule.actions.includes("approve") ||
      (authReq.user.role === "coordinator" && rule.actions.includes("edit")));
  if (!canAct) {
    next(new ForbiddenError("You do not have permission to review or decide applications"));
    return;
  }
  authReq.permissionScope = rule.scope;
  next();
}

// Applicant self-service
applicationsRoutes.get(
  "/mine",
  authorize("applications", "view"),
  listMyApplicationsController
);
applicationsRoutes.get(
  "/my-guardian",
  authorize("applications", "view"),
  getMyGuardianController
);
applicationsRoutes.post(
  "/",
  authorize("applications", "create"),
  validateRequest({ body: createApplicationBodySchema }),
  createApplicationController
);

// Reviewer list (coordinator / manager / admin / super_admin)
applicationsRoutes.get(
  "/",
  authorizeReviewerAction,
  validateRequest({ query: listApplicationsQuerySchema }),
  listApplicationsReviewController
);

applicationsRoutes.post(
  "/minor-data-access",
  authorizeReviewerAction,
  validateRequest({ body: minorDataAccessBodySchema }),
  minorDataAccessController
);

applicationsRoutes.get(
  "/:id",
  authorize("applications", "view"),
  validateRequest({ params: uuidParamSchema }),
  getApplicationByIdController
);

applicationsRoutes.patch(
  "/:id",
  authorize("applications", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateApplicationBodySchema }),
  updateApplicationController
);

applicationsRoutes.post(
  "/:id/submit",
  authorize("applications", "edit"),
  validateRequest({ params: uuidParamSchema, body: submitApplicationBodySchema }),
  submitApplicationController
);

applicationsRoutes.post(
  "/:id/withdraw",
  authorize("applications", "edit"),
  validateRequest({ params: uuidParamSchema, body: withdrawApplicationBodySchema }),
  withdrawApplicationController
);

// Reviewer actions
applicationsRoutes.post(
  "/:id/notes",
  authorizeReviewerAction,
  validateRequest({ params: uuidParamSchema, body: addReviewNoteBodySchema }),
  addReviewNoteController
);

applicationsRoutes.post(
  "/:id/recommend",
  authorizeReviewerAction,
  validateRequest({ params: uuidParamSchema, body: recommendApplicationBodySchema }),
  recommendApplicationController
);

applicationsRoutes.post(
  "/:id/decision",
  authorizeReviewerAction,
  validateRequest({ params: uuidParamSchema, body: decisionApplicationBodySchema }),
  decisionApplicationController
);

applicationsRoutes.post(
  "/:id/enroll",
  authorizeReviewerAction,
  validateRequest({ params: uuidParamSchema, body: enrollApplicationBodySchema }),
  enrollApplicationController
);
