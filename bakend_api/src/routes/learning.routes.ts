// Phase 7: Authenticated learning delivery routes (Participant & Mentor portals).
import { Router } from "express";
import {
  approveCertificateController,
  completeMaterialController,
  createAnnouncementController,
  createAssessmentController,
  createAssignmentController,
  createMaterialController,
  createSessionController,
  deleteMaterialController,
  deleteSessionController,
  getCohortProgressController,
  getMyCohortsController,
  getSessionAttendanceController,
  gradeSubmissionController,
  issueCertificateController,
  listAnnouncementsController,
  listAssessmentsController,
  listAssignmentsController,
  listCertificatesController,
  listDirectMessagesController,
  listFeedbackController,
  listMaterialsController,
  listSessionsController,
  listSubmissionsController,
  markDirectMessageReadController,
  sendDirectMessageController,
  submitAssignmentController,
  submitFeedbackController,
  updateSessionController,
  upsertBatchAttendanceController,
} from "../controllers/learning.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  batchAttendanceBodySchema,
  cohortIdParamSchema,
  createAnnouncementBodySchema,
  createAssessmentBodySchema,
  createAssignmentBodySchema,
  createFeedbackBodySchema,
  createMaterialBodySchema,
  createSessionBodySchema,
  gradeSubmissionBodySchema,
  sendDirectMessageBodySchema,
  submitAssignmentBodySchema,
  updateSessionBodySchema,
} from "../validators/learning.validator.js";

export const learningRoutes = Router();

// SECURITY: Every route under /api/v1/learning requires authentication
learningRoutes.use(authenticate);

// 1. Cohorts & Progress
learningRoutes.get("/cohorts/mine", getMyCohortsController);
learningRoutes.get(
  "/cohorts/:cohortId/progress",
  validateRequest({ params: cohortIdParamSchema }),
  getCohortProgressController
);

// 2. Training Sessions & Batch Attendance
learningRoutes.get("/sessions", authorize("training", "view"), listSessionsController);
learningRoutes.post(
  "/sessions",
  authorize("training", "create"),
  validateRequest({ body: createSessionBodySchema }),
  createSessionController
);
learningRoutes.patch(
  "/sessions/:id",
  authorize("training", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateSessionBodySchema }),
  updateSessionController
);
learningRoutes.delete(
  "/sessions/:id",
  authorize("training", "edit"),
  validateRequest({ params: uuidParamSchema }),
  deleteSessionController
);
learningRoutes.get(
  "/sessions/:id/attendance",
  authorize("attendance", "view"),
  validateRequest({ params: uuidParamSchema }),
  getSessionAttendanceController
);
learningRoutes.put(
  "/sessions/:id/attendance/batch",
  authorize("attendance", "edit"),
  validateRequest({ params: uuidParamSchema, body: batchAttendanceBodySchema }),
  upsertBatchAttendanceController
);

// 3. Learning Materials
learningRoutes.get("/materials", authorize("materials", "view"), listMaterialsController);
learningRoutes.post(
  "/materials",
  authorize("materials", "create"),
  validateRequest({ body: createMaterialBodySchema }),
  createMaterialController
);
learningRoutes.delete(
  "/materials/:id",
  authorize("materials", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteMaterialController
);
learningRoutes.post(
  "/materials/:id/complete",
  authorize("materials", "view"),
  validateRequest({ params: uuidParamSchema }),
  completeMaterialController
);

// 4. Assignments & Submissions
learningRoutes.get("/assignments", authorize("assignments", "view"), listAssignmentsController);
learningRoutes.post(
  "/assignments",
  authorize("assignments", "create"),
  validateRequest({ body: createAssignmentBodySchema }),
  createAssignmentController
);
learningRoutes.get(
  "/assignments/:id/submissions",
  authorize("assignments", "view"),
  validateRequest({ params: uuidParamSchema }),
  listSubmissionsController
);
learningRoutes.post(
  "/assignments/:id/submit",
  authorize("assignments", "create"),
  validateRequest({ params: uuidParamSchema, body: submitAssignmentBodySchema }),
  submitAssignmentController
);
learningRoutes.patch(
  "/submissions/:id/grade",
  authorize("assessments", "edit"),
  validateRequest({ params: uuidParamSchema, body: gradeSubmissionBodySchema }),
  gradeSubmissionController
);

// 5. Assessments, Certificates, Feedback, Announcements & Direct Messages
learningRoutes.get("/assessments", authorize("assessments", "view"), listAssessmentsController);
learningRoutes.post(
  "/assessments",
  authorize("assessments", "create"),
  validateRequest({ body: createAssessmentBodySchema }),
  createAssessmentController
);
learningRoutes.get("/certificates", authorize("certificates", "view"), listCertificatesController);
learningRoutes.post(
  "/certificates/:id/approve",
  authorize("certificates", "approve"),
  validateRequest({ params: uuidParamSchema }),
  approveCertificateController
);
learningRoutes.post(
  "/certificates/:id/issue",
  authorize("certificates", "approve"),
  validateRequest({ params: uuidParamSchema }),
  issueCertificateController
);
learningRoutes.get("/feedback", listFeedbackController);
learningRoutes.post(
  "/feedback",
  validateRequest({ body: createFeedbackBodySchema }),
  submitFeedbackController
);
learningRoutes.get("/announcements", listAnnouncementsController);
learningRoutes.post(
  "/announcements",
  authorize("training", "create"),
  validateRequest({ body: createAnnouncementBodySchema }),
  createAnnouncementController
);
learningRoutes.get("/messages", listDirectMessagesController);
learningRoutes.post(
  "/messages",
  validateRequest({ body: sendDirectMessageBodySchema }),
  sendDirectMessageController
);
learningRoutes.patch(
  "/messages/:id/read",
  validateRequest({ params: uuidParamSchema }),
  markDirectMessageReadController
);
