// Phase 8: Authenticated program, activity, cohort, opportunity & evaluation management routes.
import { Router } from "express";
import {
  createActivityController,
  createCohortController,
  createCoordinatorMentorController,
  createEvaluationController,
  updateEvaluationController,
  createOpportunityController,
  createProgramController,
  deleteCourseController,
  generateCourseAiDraftController,
  extractSyllabusTextController,
  getCoordinatorCourseAnalyticsController,
  getCoordinatorCoursesSummaryController,
  getCoordinatorOverviewController,
  getCoordinatorWorkspaceController,
  duplicateCourseController,
  getCourseStructurePreviewController,
  getProgramReportsController,
  listCohortsController,
  listCoordinatorMentorsController,
  listEvaluationsController,
  listOpportunitiesController,
  listProgramsController,
  toggleCohortMentorAssignmentController,
  updateActivityStatusController,
  updateCoordinatorEnrollmentController,
  updateCoursePublishStatusController,
  updateOpportunityController,
  updateProgramController,
} from "../controllers/programs.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize, authorizeAny } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  createActivityBodySchema,
  createCohortBodySchema,
  createCoordinatorMentorBodySchema,
  createEvaluationBodySchema,
  createOpportunityBodySchema,
  createProgramBodySchema,
  generateCourseAiDraftBodySchema,
  syllabusTextBodySchema,
  toggleCohortMentorBodySchema,
  updateActivityStatusBodySchema,
  updateCoursePublishStatusBodySchema,
  updateEnrollmentBodySchema,
  updateEvaluationBodySchema,
  updateOpportunityBodySchema,
  updateProgramBodySchema,
} from "../validators/operations.validator.js";

export const programsRoutes = Router();
programsRoutes.use(authenticate);

// Sub-resources mounted BEFORE /:id so static paths never collide
programsRoutes.get(
  "/coordinator/overview",
  authorize("programs", "view"),
  getCoordinatorOverviewController
);
programsRoutes.get(
  "/coordinator/workspace",
  authorize("programs", "view"),
  getCoordinatorWorkspaceController
);
programsRoutes.get(
  "/coordinator/courses/summary",
  authorize("programs", "view"),
  getCoordinatorCoursesSummaryController
);
programsRoutes.get(
  "/coordinator/courses/analytics",
  authorize("programs", "view"),
  getCoordinatorCourseAnalyticsController
);
programsRoutes.post(
  "/courses/syllabus-text",
  authorize("opportunities", "create"),
  validateRequest({ body: syllabusTextBodySchema }),
  extractSyllabusTextController
);
programsRoutes.post(
  "/courses/ai-draft",
  authorize("opportunities", "create"),
  validateRequest({ body: generateCourseAiDraftBodySchema }),
  generateCourseAiDraftController
);
programsRoutes.get(
  "/courses/:id/structure",
  authorize("programs", "view"),
  validateRequest({ params: uuidParamSchema }),
  getCourseStructurePreviewController
);
programsRoutes.patch(
  "/courses/:id/publish-status",
  authorize("opportunities", "edit"),
  validateRequest({
    params: uuidParamSchema,
    body: updateCoursePublishStatusBodySchema,
  }),
  updateCoursePublishStatusController
);
programsRoutes.post(
  "/courses/:id/duplicate",
  authorize("opportunities", "create"),
  validateRequest({ params: uuidParamSchema }),
  duplicateCourseController
);
// "edit" lets coordinators remove their own drafts; the service limits everyone else.
programsRoutes.delete(
  "/courses/:id",
  authorize("opportunities", "edit"),
  validateRequest({ params: uuidParamSchema }),
  deleteCourseController
);
programsRoutes.get(
  "/coordinator/mentors",
  authorize("programs", "view"),
  listCoordinatorMentorsController
);
programsRoutes.post(
  "/coordinator/mentors",
  authorize("training", "create"),
  validateRequest({ body: createCoordinatorMentorBodySchema }),
  createCoordinatorMentorController
);
programsRoutes.post(
  "/coordinator/mentors/assignment",
  authorize("training", "edit"),
  validateRequest({ body: toggleCohortMentorBodySchema }),
  toggleCohortMentorAssignmentController
);
programsRoutes.patch(
  "/coordinator/enrollments/:id",
  authorize("training", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateEnrollmentBodySchema }),
  updateCoordinatorEnrollmentController
);
programsRoutes.get("/cohorts", authorize("programs", "view"), listCohortsController);
programsRoutes.post(
  "/activities",
  authorize("programs", "edit"),
  validateRequest({ body: createActivityBodySchema }),
  createActivityController
);
programsRoutes.post(
  "/cohorts",
  // Managers run cohorts through programs:edit; coordinators through training:create
  authorizeAny([
    ["training", "create"],
    ["programs", "edit"],
  ]),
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

programsRoutes.get("/evaluations", authorize("reports", "view"), listEvaluationsController);
programsRoutes.post(
  "/evaluations",
  authorize("programs", "edit"),
  validateRequest({ body: createEvaluationBodySchema }),
  createEvaluationController
);
programsRoutes.patch(
  "/evaluations/:id",
  authorize("programs", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateEvaluationBodySchema }),
  updateEvaluationController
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
