// Phase 8: Authenticated program, activity, cohort, opportunity & evaluation management routes.
import { Router } from "express";
import {
  assignMentorToCohortController,
  createCohortController,
  createCoordinatorMentorController,
  createEvaluationController,
  createOpportunityController,
  createProgramController,
  deleteOpportunityController,
  getCoordinatorDashboardController,
  getCoordinatorMentorsController,
  getCoordinatorParticipantsController,
  getProgramReportsController,
  listCohortsController,
  listEvaluationsController,
  listOpportunitiesController,
  listProgramsController,
  unassignMentorFromCohortController,
  updateActivityStatusController,
  updateCoordinatorEnrollmentController,
  updateOpportunityController,
  updateProgramController,
} from "../controllers/programs.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  assignMentorBodySchema,
  cohortMentorParamsSchema,
  createCohortBodySchema,
  createEvaluationBodySchema,
  createMentorBodySchema,
  createOpportunityBodySchema,
  createProgramBodySchema,
  updateActivityStatusBodySchema,
  updateEnrollmentBodySchema,
  updateOpportunityBodySchema,
  updateProgramBodySchema,
} from "../validators/operations.validator.js";

export const programsRoutes = Router();
programsRoutes.use(authenticate);

// Sub-resources mounted BEFORE /:id so static paths never collide
programsRoutes.get(
  "/coordinator/dashboard",
  authorize("programs", "view"),
  getCoordinatorDashboardController
);
programsRoutes.get(
  "/coordinator/participants",
  authorize("participants", "view"),
  getCoordinatorParticipantsController
);
programsRoutes.patch(
  "/coordinator/enrollments/:id",
  authorize("participants", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateEnrollmentBodySchema }),
  updateCoordinatorEnrollmentController
);
programsRoutes.get(
  "/coordinator/mentors",
  authorize("staff", "view"),
  getCoordinatorMentorsController
);
programsRoutes.post(
  "/coordinator/mentors",
  authorize("training", "create"),
  validateRequest({ body: createMentorBodySchema }),
  createCoordinatorMentorController
);
programsRoutes.post(
  "/coordinator/cohorts/:id/mentors",
  authorize("training", "edit"),
  validateRequest({ params: uuidParamSchema, body: assignMentorBodySchema }),
  assignMentorToCohortController
);
programsRoutes.delete(
  "/coordinator/cohorts/:id/mentors/:mentorId",
  authorize("training", "edit"),
  validateRequest({ params: cohortMentorParamsSchema }),
  unassignMentorFromCohortController
);
programsRoutes.get("/cohorts", authorize("programs", "view"), listCohortsController);
programsRoutes.post(
  "/cohorts",
  authorize("training", "create"),
  validateRequest({ body: createCohortBodySchema }),
  createCohortController
);

programsRoutes.get("/opportunities", authorize("opportunities", "view"), listOpportunitiesController);
programsRoutes.post(
  "/opportunities",
  authorize("opportunities", "create"),
  validateRequest({ body: createOpportunityBodySchema }),
  createOpportunityController
);
programsRoutes.patch(
  "/opportunities/:id",
  authorize("opportunities", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateOpportunityBodySchema }),
  updateOpportunityController
);
programsRoutes.delete(
  "/opportunities/:id",
  authorize("opportunities", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteOpportunityController
);

programsRoutes.get("/evaluations", authorize("reports", "view"), listEvaluationsController);
programsRoutes.post(
  "/evaluations",
  authorize("programs", "edit"),
  validateRequest({ body: createEvaluationBodySchema }),
  createEvaluationController
);

programsRoutes.get("/reports", authorize("reports", "view"), getProgramReportsController);

programsRoutes.patch(
  "/activities/:id/status",
  authorize("programs", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateActivityStatusBodySchema }),
  updateActivityStatusController
);

programsRoutes.get("/", authorize("programs", "view"), listProgramsController);
programsRoutes.post(
  "/",
  authorize("programs", "create"),
  validateRequest({ body: createProgramBodySchema }),
  createProgramController
);
programsRoutes.patch(
  "/:id",
  authorize("programs", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateProgramBodySchema }),
  updateProgramController
);
