// Phase 7: Authenticated learning delivery routes (Participant & Mentor portals).
import { Router, type RequestHandler } from "express";
import {
  approveCertificateController,
  approveLearnerCertificateController,
  attemptQuizController,
  completeMaterialController,
  createAnnouncementController,
  createAssessmentController,
  createAssignmentController,
  createChapterController,
  createLessonResourceController,
  createMaterialController,
  createQuizController,
  createSessionController,
  deleteAssignmentController,
  deleteChapterController,
  deleteLessonResourceController,
  deleteMaterialController,
  deleteQuizController,
  duplicateMaterialController,
  enrollInCatalogCourseController,
  evaluateCompletionController,
  getAdminAssessmentsHubController,
  getCohortProgressController,
  getMyCohortsController,
  getSessionAttendanceController,
  getStudentWorkspaceController,
  gradeQuizAttemptController,
  gradeSubmissionController,
  issueCertificateController,
  listAdminCertificatesQueueController,
  listAnnouncementsController,
  listAssessmentsController,
  listAssignmentsController,
  listCertificatesController,
  listChaptersController,
  listDirectMessagesController,
  listFeedbackController,
  listLessonResourcesController,
  listMaterialsController,
  listMessageContactsController,
  listQuizResultsController,
  listQuizzesController,
  listSessionsController,
  listSubmissionsController,
  markDirectMessageReadController,
  reorderChaptersController,
  reorderMaterialsController,
  saveLessonNoteController,
  startQuizController,
  sendDirectMessageController,
  submitAssignmentController,
  submitFeedbackController,
  toggleLessonBookmarkController,
  updateAssignmentController,
  updateChapterController,
  updateLessonResourceController,
  updateMaterialController,
  updateQuizController,
  updateSessionController,
  upsertBatchAttendanceController,
  getMentorWorkspaceController,
} from "../controllers/learning.controller.js";
import { authenticate, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { markConversationRead } from "../services/learning.service.js";
import { handle } from "./handle.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import { uuidParamSchema } from "../validators/common.validator.js";
import {
  approveLearnerCertificateBodySchema,
  attemptQuizBodySchema,
  batchAttendanceBodySchema,
  cohortIdParamSchema,
  createAnnouncementBodySchema,
  createAssessmentBodySchema,
  createAssignmentBodySchema,
  createChapterBodySchema,
  createFeedbackBodySchema,
  createLessonResourceBodySchema,
  createMaterialBodySchema,
  createQuizBodySchema,
  createSessionBodySchema,
  gradeQuizAttemptBodySchema,
  gradeSubmissionBodySchema,
  reorderChaptersBodySchema,
  reorderMaterialsBodySchema,
  saveLessonNoteBodySchema,
  sendDirectMessageBodySchema,
  submitAssignmentBodySchema,
  updateAssignmentBodySchema,
  updateChapterBodySchema,
  updateLessonResourceBodySchema,
  updateMaterialBodySchema,
  updateQuizBodySchema,
  updateSessionBodySchema,
} from "../validators/learning.validator.js";

export const learningRoutes = Router();

// SECURITY: Every route under /api/v1/learning requires authentication
learningRoutes.use(authenticate);

/** Administrators may write to every learner although they do not edit training. */
const authorizeAnnouncements: RequestHandler = (req, res, next) => {
  if ((req as AuthenticatedRequest).user?.role === "admin") return next();
  void authorize("training", "create")(req, res, next);
};

// 1. Cohorts, Progress & Unified Student E-Learning Workspace
learningRoutes.get("/student/workspace", getStudentWorkspaceController);
learningRoutes.get(
  "/mentor/workspace",
  authorize("training", "view"),
  getMentorWorkspaceController
);
learningRoutes.post(
  "/courses/:id/enroll",
  validateRequest({ params: uuidParamSchema }),
  enrollInCatalogCourseController
);
learningRoutes.get("/cohorts/mine", getMyCohortsController);
learningRoutes.get(
  "/cohorts/:cohortId/progress",
  validateRequest({ params: cohortIdParamSchema }),
  getCohortProgressController
);
learningRoutes.post(
  "/cohorts/:cohortId/evaluate-completion",
  validateRequest({ params: cohortIdParamSchema }),
  evaluateCompletionController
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
learningRoutes.patch(
  "/materials/reorder",
  authorize("materials", "edit"),
  validateRequest({ body: reorderMaterialsBodySchema }),
  reorderMaterialsController
);
learningRoutes.patch(
  "/materials/:id",
  authorize("materials", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateMaterialBodySchema }),
  updateMaterialController
);
learningRoutes.post(
  "/materials/:id/duplicate",
  authorize("materials", "create"),
  validateRequest({ params: uuidParamSchema }),
  duplicateMaterialController
);
learningRoutes.delete(
  "/materials/:id",
  authorize("materials", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteMaterialController
);
learningRoutes.post(
  "/materials/:id/complete",
  validateRequest({ params: uuidParamSchema }),
  completeMaterialController
);
learningRoutes.post(
  "/materials/:id/bookmark",
  validateRequest({ params: uuidParamSchema }),
  toggleLessonBookmarkController
);
learningRoutes.put(
  "/materials/:id/note",
  validateRequest({ params: uuidParamSchema, body: saveLessonNoteBodySchema }),
  saveLessonNoteController
);

// 3b. Phase 2: Course Chapters / Modules
learningRoutes.get("/chapters", authorize("materials", "view"), listChaptersController);
learningRoutes.post(
  "/chapters",
  authorize("materials", "create"),
  validateRequest({ body: createChapterBodySchema }),
  createChapterController
);
learningRoutes.patch(
  "/chapters/reorder",
  authorize("materials", "edit"),
  validateRequest({ body: reorderChaptersBodySchema }),
  reorderChaptersController
);
learningRoutes.patch(
  "/chapters/:id",
  authorize("materials", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateChapterBodySchema }),
  updateChapterController
);
learningRoutes.delete(
  "/chapters/:id",
  authorize("materials", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteChapterController
);

// 3c. Phase 4: Lesson Downloadable Resources
learningRoutes.get(
  "/lessons/:id/resources",
  authorize("materials", "view"),
  validateRequest({ params: uuidParamSchema }),
  listLessonResourcesController
);
learningRoutes.post(
  "/lessons/:id/resources",
  authorize("materials", "create"),
  validateRequest({ params: uuidParamSchema, body: createLessonResourceBodySchema }),
  createLessonResourceController
);
learningRoutes.patch(
  "/resources/:id",
  authorize("materials", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateLessonResourceBodySchema }),
  updateLessonResourceController
);
learningRoutes.delete(
  "/resources/:id",
  authorize("materials", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteLessonResourceController
);

// 4. Assignments & Submissions
learningRoutes.get("/assignments", authorize("assignments", "view"), listAssignmentsController);
learningRoutes.post(
  "/assignments",
  authorize("assignments", "create"),
  validateRequest({ body: createAssignmentBodySchema }),
  createAssignmentController
);
learningRoutes.patch(
  "/assignments/:id",
  authorize("assignments", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateAssignmentBodySchema }),
  updateAssignmentController
);
learningRoutes.delete(
  "/assignments/:id",
  authorize("assignments", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteAssignmentController
);
learningRoutes.get(
  "/assignments/:id/submissions",
  authorize("assignments", "view"),
  validateRequest({ params: uuidParamSchema }),
  listSubmissionsController
);
learningRoutes.post(
  "/assignments/:id/submit",
  validateRequest({ params: uuidParamSchema, body: submitAssignmentBodySchema }),
  submitAssignmentController
);
learningRoutes.patch(
  "/submissions/:id/grade",
  authorize("assessments", "edit"),
  validateRequest({ params: uuidParamSchema, body: gradeSubmissionBodySchema }),
  gradeSubmissionController
);

// 4b. Auto-Graded & Manual-Graded Course Quizzes (Phase 5)
learningRoutes.get("/quizzes", listQuizzesController);
learningRoutes.post(
  "/quizzes",
  authorize("assignments", "create"),
  validateRequest({ body: createQuizBodySchema }),
  createQuizController
);
learningRoutes.patch(
  "/quizzes/:id",
  authorize("assignments", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateQuizBodySchema }),
  updateQuizController
);
learningRoutes.delete(
  "/quizzes/:id",
  authorize("assignments", "delete"),
  validateRequest({ params: uuidParamSchema }),
  deleteQuizController
);
learningRoutes.get(
  "/quizzes/:id/results",
  authorize("assessments", "view"),
  validateRequest({ params: uuidParamSchema }),
  listQuizResultsController
);
learningRoutes.post(
  "/quizzes/:id/start",
  validateRequest({ params: uuidParamSchema }),
  startQuizController
);
learningRoutes.post(
  "/quizzes/:id/attempt",
  validateRequest({ params: uuidParamSchema, body: attemptQuizBodySchema }),
  attemptQuizController
);
learningRoutes.patch(
  "/quiz-attempts/:id/grade",
  authorize("assessments", "edit"),
  validateRequest({ params: uuidParamSchema, body: gradeQuizAttemptBodySchema }),
  gradeQuizAttemptController
);

// 5. Assessments, Certificates, Feedback, Announcements & Direct Messages
learningRoutes.get(
  "/assessments/admin-hub",
  authorize("assessments", "view"),
  getAdminAssessmentsHubController
);
learningRoutes.get("/assessments", authorize("assessments", "view"), listAssessmentsController);
learningRoutes.post(
  "/assessments",
  authorize("assessments", "create"),
  validateRequest({ body: createAssessmentBodySchema }),
  createAssessmentController
);
learningRoutes.get("/certificates", authorize("certificates", "view"), listCertificatesController);
learningRoutes.get(
  "/certificates/admin-queue",
  authorize("certificates", "view"),
  listAdminCertificatesQueueController
);
learningRoutes.post(
  "/certificates/approve-learner",
  authorize("certificates", "approve"),
  validateRequest({ body: approveLearnerCertificateBodySchema }),
  approveLearnerCertificateController
);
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
  authorizeAnnouncements,
  validateRequest({ body: createAnnouncementBodySchema }),
  createAnnouncementController
);
learningRoutes.get("/messages", listDirectMessagesController);
learningRoutes.post(
  "/messages/from/:id/read",
  validateRequest({ params: uuidParamSchema }),
  handle((user, req) => markConversationRead(user, String(req.params.id)))
);
learningRoutes.get("/messages/contacts", listMessageContactsController);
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
