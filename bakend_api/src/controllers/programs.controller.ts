// Phase 8: Program Operations controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthorizedRequest } from "../middlewares/rbac.middleware.js";
import {
  createActivity,
  createCohort,
  createCoordinatorMentor,
  createEvaluation,
  updateEvaluation,
  createOpportunity,
  createProgram,
  getCoordinatorCourseAnalytics,
  getCoordinatorCoursesSummary,
  getCoordinatorOverview,
  getCoordinatorWorkspace,
  getCourseStructurePreview,
  getProgramKpiReports,
  listCohorts,
  listCoordinatorMentors,
  listEvaluations,
  listOpportunities,
  listPrograms,
  toggleCohortMentorAssignment,
  updateActivityStatus,
  updateCoordinatorEnrollment,
  updateCoursePublishStatus,
  updateOpportunity,
  updateProgram,
} from "../services/programs.service.js";
import { deleteCourse, duplicateCourse } from "../services/course-tools.service.js";
import { generateCourseAiDraft } from "../services/ai-course.service.js";
import { extractSyllabusText } from "../services/syllabus.service.js";
import { UnauthorizedError } from "../utils/errors.js";
import { sendCachedJson } from "../utils/etag.js";

function requireAuth(req: Request): AuthorizedRequest {
  const authReq = req as AuthorizedRequest;
  if (!authReq.user) throw new UnauthorizedError("Authentication required");
  return authReq;
}

export async function listProgramsController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const items = await listPrograms(auth.user!, auth.permissionScope);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createProgramController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createProgram(auth.user!, req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateProgramController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const updated = await updateProgram(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function updateActivityStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const updated = await updateActivityStatus(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function listCohortsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listCohorts();
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createActivityController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createActivity(auth.user!, auth.permissionScope, req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function createCohortController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createCohort(auth.user!, auth.permissionScope, req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function listOpportunitiesController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const items = await listOpportunities(auth.user!, auth.permissionScope);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createOpportunityController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createOpportunity(auth.user!, auth.permissionScope, req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateOpportunityController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const updated = await updateOpportunity(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function listEvaluationsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listEvaluations(requireAuth(req).user!);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function createEvaluationController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createEvaluation(auth.user!, auth.permissionScope, req.body);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateEvaluationController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const updated = await updateEvaluation(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function getProgramReportsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const report = await getProgramKpiReports();
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function getCoordinatorOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const overview = await getCoordinatorOverview(auth.user!, auth.permissionScope);
    sendCachedJson(req, res, overview, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function getCoordinatorWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const workspace = await getCoordinatorWorkspace(auth.user!, auth.permissionScope);
    sendCachedJson(req, res, workspace, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function getCoordinatorCoursesSummaryController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const summary = await getCoordinatorCoursesSummary(
      auth.user!,
      auth.permissionScope,
      typeof req.query.programId === "string" && req.query.programId.trim()
        ? req.query.programId.trim()
        : undefined
    );
    sendCachedJson(req, res, summary, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function getCoordinatorCourseAnalyticsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const data = await getCoordinatorCourseAnalytics(
      auth.user!,
      auth.permissionScope,
      {
        programId:
          typeof req.query.programId === "string" && req.query.programId.trim()
            ? req.query.programId.trim()
            : undefined,
        cohortId:
          typeof req.query.cohortId === "string" && req.query.cohortId.trim()
            ? req.query.cohortId.trim()
            : undefined,
        from:
          typeof req.query.from === "string" && req.query.from.trim()
            ? req.query.from.trim()
            : undefined,
        to:
          typeof req.query.to === "string" && req.query.to.trim()
            ? req.query.to.trim()
            : undefined,
      }
    );
    sendCachedJson(req, res, data, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function getCourseStructurePreviewController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const data = await getCourseStructurePreview(
      auth.user!,
      auth.permissionScope,
      String(req.params.id)
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function extractSyllabusTextController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    requireAuth(req);
    res.json(await extractSyllabusText(req.body));
  } catch (err) {
    next(err);
  }
}

export async function generateCourseAiDraftController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    requireAuth(req);
    const data = await generateCourseAiDraft(req.body);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function updateCoursePublishStatusController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const result = await updateCoursePublishStatus(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body.publishStatus,
      req.body.note
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function duplicateCourseController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    res
      .status(201)
      .json(await duplicateCourse(auth.user!, auth.permissionScope, String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function deleteCourseController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    res.json(await deleteCourse(auth.user!, auth.permissionScope, String(req.params.id)));
  } catch (err) {
    next(err);
  }
}
export async function listCoordinatorMentorsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const data = await listCoordinatorMentors(auth.user!, auth.permissionScope);
    sendCachedJson(req, res, data, "private, no-cache");
  } catch (err) {
    next(err);
  }
}

export async function createCoordinatorMentorController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const created = await createCoordinatorMentor(
      auth.user!,
      auth.permissionScope,
      req.body
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function toggleCohortMentorAssignmentController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const result = await toggleCohortMentorAssignment(
      auth.user!,
      auth.permissionScope,
      req.body
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateCoordinatorEnrollmentController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const updated = await updateCoordinatorEnrollment(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export const programsController = {
  listProgramsController,
  createProgramController,
  updateProgramController,
  updateActivityStatusController,
  listCohortsController,
  createActivityController,
  createCohortController,
  listOpportunitiesController,
  createOpportunityController,
  updateOpportunityController,
  listEvaluationsController,
  createEvaluationController,
  updateEvaluationController,
  getProgramReportsController,
  getCoordinatorOverviewController,
  getCoordinatorWorkspaceController,
};
