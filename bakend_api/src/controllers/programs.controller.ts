// Phase 8: Program Operations controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthorizedRequest } from "../middlewares/rbac.middleware.js";
import {
  assignMentorToCohort,
  createCohort,
  createCoordinatorMentor,
  createEvaluation,
  createOpportunity,
  createProgram,
  deleteOpportunity,
  getCoordinatorDashboard,
  getCoordinatorMentors,
  getCoordinatorParticipants,
  getProgramKpiReports,
  listCohorts,
  listEvaluations,
  listOpportunities,
  listPrograms,
  unassignMentorFromCohort,
  updateActivityStatus,
  updateCoordinatorEnrollment,
  updateOpportunity,
  updateProgram,
} from "../services/programs.service.js";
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

export async function createCohortController(req: Request, res: Response, next: NextFunction) {
  try {
    const auth = requireAuth(req);
    const created = await createCohort(auth.user!, req.body);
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

export async function deleteOpportunityController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const result = await deleteOpportunity(
      auth.user!,
      auth.permissionScope,
      String(req.params.id)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listEvaluationsController(_req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listEvaluations();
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

export async function getCoordinatorDashboardController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const payload = await getCoordinatorDashboard(auth.user!, auth.permissionScope);
    sendCachedJson(req, res, payload, "private, max-age=0, must-revalidate");
  } catch (err) {
    next(err);
  }
}

export async function getCoordinatorParticipantsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const payload = await getCoordinatorParticipants(
      auth.user!,
      auth.permissionScope
    );
    sendCachedJson(req, res, payload, "private, max-age=0, must-revalidate");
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

export async function getCoordinatorMentorsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const payload = await getCoordinatorMentors(
      auth.user!,
      auth.permissionScope
    );
    sendCachedJson(req, res, payload, "private, max-age=0, must-revalidate");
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

export async function assignMentorToCohortController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const result = await assignMentorToCohort(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      String(req.body.mentorId)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unassignMentorFromCohortController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const auth = requireAuth(req);
    const result = await unassignMentorFromCohort(
      auth.user!,
      auth.permissionScope,
      String(req.params.id),
      String(req.params.mentorId)
    );
    res.json(result);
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

export const programsController = {
  listProgramsController,
  createProgramController,
  updateProgramController,
  updateActivityStatusController,
  listCohortsController,
  createCohortController,
  listOpportunitiesController,
  createOpportunityController,
  updateOpportunityController,
  deleteOpportunityController,
  listEvaluationsController,
  createEvaluationController,
  getCoordinatorDashboardController,
  getCoordinatorParticipantsController,
  updateCoordinatorEnrollmentController,
  getProgramReportsController,
};
