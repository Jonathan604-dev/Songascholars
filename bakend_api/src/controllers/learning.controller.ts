// Phase 7: Cohort Learning Delivery controller (Participant & Mentor portals).
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import {
  approveCertificate,
  attemptQuiz,
  completeMaterial,
  createAnnouncement,
  createAssessment,
  createAssignment,
  createMaterial,
  createQuiz,
  createSession,
  deleteMaterial,
  getCohortProgress,
  getMyCohorts,
  getSessionAttendance,
  getStudentWorkspace,
  gradeSubmission,
  issueCertificate,
  listAnnouncements,
  listAssessments,
  listAssignments,
  listAssignmentSubmissions,
  listCertificates,
  listDirectMessages,
  listMaterials,
  listQuizzes,
  listSessionFeedback,
  listSessions,
  markDirectMessageRead,
  sendDirectMessage,
  submitAssignment,
  submitSessionFeedback,
  updateSession,
  upsertBatchAttendance,
} from "../services/learning.service.js";
import { sendCachedJson } from "../utils/etag.js";
import { BadRequestError, UnauthorizedError } from "../utils/errors.js";

function requireUser(req: Request) {
  const user = (req as AuthenticatedRequest).user;
  if (!user) throw new UnauthorizedError("Authentication required");
  return user;
}

function requireCohortIdQuery(req: Request): string {
  const cohortId = typeof req.query.cohortId === "string" ? req.query.cohortId.trim() : "";
  if (!cohortId) {
    throw new BadRequestError("cohortId query parameter is required");
  }
  return cohortId;
}

export async function getMyCohortsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await getMyCohorts(requireUser(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function getCohortProgressController(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getCohortProgress(requireUser(req), String(req.params.cohortId));
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function listSessionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listSessions(requireUser(req), requireCohortIdQuery(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createSessionController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createSession(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateSessionController(req: Request, res: Response, next: NextFunction) {
  try {
    const updated = await updateSession(requireUser(req), String(req.params.id), req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function getSessionAttendanceController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await getSessionAttendance(requireUser(req), String(req.params.id));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function upsertBatchAttendanceController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await upsertBatchAttendance(
      requireUser(req),
      String(req.params.id),
      req.body.records
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listMaterialsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listMaterials(requireUser(req), requireCohortIdQuery(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createMaterialController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createMaterial(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function deleteMaterialController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await deleteMaterial(requireUser(req), String(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function completeMaterialController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await completeMaterial(requireUser(req), String(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listAssignmentsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listAssignments(requireUser(req), requireCohortIdQuery(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createAssignmentController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createAssignment(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function listSubmissionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listAssignmentSubmissions(requireUser(req), String(req.params.id));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function submitAssignmentController(req: Request, res: Response, next: NextFunction) {
  try {
    const submission = await submitAssignment(
      requireUser(req),
      String(req.params.id),
      req.body
    );
    res.status(201).json(submission);
  } catch (err) {
    next(err);
  }
}

export async function gradeSubmissionController(req: Request, res: Response, next: NextFunction) {
  try {
    const graded = await gradeSubmission(requireUser(req), String(req.params.id), req.body);
    res.json(graded);
  } catch (err) {
    next(err);
  }
}

export async function listAssessmentsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listAssessments(requireUser(req), requireCohortIdQuery(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createAssessmentController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createAssessment(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function listCertificatesController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listCertificates(requireUser(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function approveCertificateController(req: Request, res: Response, next: NextFunction) {
  try {
    const updated = await approveCertificate(requireUser(req), String(req.params.id));
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function issueCertificateController(req: Request, res: Response, next: NextFunction) {
  try {
    const issued = await issueCertificate(requireUser(req), String(req.params.id));
    res.json(issued);
  } catch (err) {
    next(err);
  }
}

export async function listFeedbackController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listSessionFeedback(requireUser(req), requireCohortIdQuery(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function submitFeedbackController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await submitSessionFeedback(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function listAnnouncementsController(req: Request, res: Response, next: NextFunction) {
  try {
    const cohortId =
      typeof req.query.cohortId === "string" && req.query.cohortId.trim()
        ? req.query.cohortId.trim()
        : undefined;
    const items = await listAnnouncements(requireUser(req), cohortId);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncementController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createAnnouncement(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function listDirectMessagesController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listDirectMessages(requireUser(req));
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function sendDirectMessageController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await sendDirectMessage(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function markDirectMessageReadController(req: Request, res: Response, next: NextFunction) {
  try {
    const updated = await markDirectMessageRead(requireUser(req), String(req.params.id));
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function getStudentWorkspaceController(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = await getStudentWorkspace(requireUser(req));
    sendCachedJson(req, res, payload, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function listQuizzesController(req: Request, res: Response, next: NextFunction) {
  try {
    const cohortId =
      typeof req.query.cohortId === "string" && req.query.cohortId.trim()
        ? req.query.cohortId.trim()
        : undefined;
    const items = await listQuizzes(requireUser(req), cohortId);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createQuizController(req: Request, res: Response, next: NextFunction) {
  try {
    const created = await createQuiz(requireUser(req), req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function attemptQuizController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await attemptQuiz(
      requireUser(req),
      String(req.params.id),
      req.body.answers
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export const learningController = {
  getMyCohortsController,
  getCohortProgressController,
  listSessionsController,
  createSessionController,
  updateSessionController,
  getSessionAttendanceController,
  upsertBatchAttendanceController,
  listMaterialsController,
  createMaterialController,
  deleteMaterialController,
  completeMaterialController,
  listAssignmentsController,
  createAssignmentController,
  listSubmissionsController,
  submitAssignmentController,
  gradeSubmissionController,
  listAssessmentsController,
  createAssessmentController,
  listCertificatesController,
  approveCertificateController,
  issueCertificateController,
  listFeedbackController,
  submitFeedbackController,
  listAnnouncementsController,
  createAnnouncementController,
  listDirectMessagesController,
  sendDirectMessageController,
  markDirectMessageReadController,
};
