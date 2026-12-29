// Phase 6: Applications, review workflow, enrollment & applicant self-service controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthorizedRequest } from "../middlewares/rbac.middleware.js";
import type { ValidatedPayload } from "../middlewares/validate.middleware.js";
import {
  addReviewNote,
  recordMinorDataReveal,
  requestAccountDeactivation,
  applyApplicationDecision,
  changeOwnPassword,
  createApplicationDraft,
  enrollAcceptedApplicant,
  getApplicationById,
  getOwnProfile,
  getOwnSettings,
  listApplicationsForReview,
  getMyGuardian,
  listMyApplications,
  listOwnNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  recommendApplication,
  requestAccountDeletion,
  submitApplication,
  updateApplicationDraft,
  updateOwnProfile,
  updateOwnSettings,
  withdrawApplication,
} from "../services/applications.service.js";
import { createSupportTicket } from "../services/support.service.js";
import { UnauthorizedError } from "../utils/errors.js";

function requireAuth(req: Request): AuthorizedRequest {
  const authReq = req as AuthorizedRequest;
  if (!authReq.user) {
    throw new UnauthorizedError("Authentication required");
  }
  return authReq;
}

export async function listMyApplicationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const items = await listMyApplications(authReq.user!);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function getMyGuardianController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    res.json({ guardian: await getMyGuardian(authReq.user!) });
  } catch (err) {
    next(err);
  }
}

export async function createApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const created = await createApplicationDraft(
      authReq.user!,
      req.body.opportunityId
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function getApplicationByIdController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const app = await getApplicationById(
      authReq.user!,
      authReq.permissionScope,
      String(req.params.id)
    );
    res.json(app);
  } catch (err) {
    next(err);
  }
}

export async function updateApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const updated = await updateApplicationDraft(
      authReq.user!,
      String(req.params.id),
      req.body
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function submitApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const submitted = await submitApplication(
      authReq.user!,
      String(req.params.id)
    );
    res.json(submitted);
  } catch (err) {
    next(err);
  }
}

export async function withdrawApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await withdrawApplication(
      authReq.user!,
      String(req.params.id),
      req.body?.reason
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listApplicationsReviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const validated = (req as Request & { validated?: ValidatedPayload }).validated;
    const query = (validated?.query ?? req.query) as {
      page: number;
      pageSize: number;
      status?: string;
      programId?: string;
      opportunityId?: string;
      search?: string;
    };
    const result = await listApplicationsForReview(
      authReq.user!,
      authReq.permissionScope,
      query
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function minorDataAccessController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await recordMinorDataReveal(
      authReq.user!,
      authReq.permissionScope,
      req.body
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function addReviewNoteController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const note = await addReviewNote(
      authReq.user!,
      authReq.permissionScope,
      String(req.params.id),
      req.body
    );
    res.status(201).json(note);
  } catch (err) {
    next(err);
  }
}

export async function recommendApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await recommendApplication(
      authReq.user!,
      authReq.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function decisionApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await applyApplicationDecision(
      authReq.user!,
      authReq.permissionScope,
      String(req.params.id),
      req.body
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function enrollApplicationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await enrollAcceptedApplicant(
      authReq.user!,
      authReq.permissionScope,
      String(req.params.id),
      req.body.cohortId
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// Self-service profile, notifications & support
export async function getOwnProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const profile = await getOwnProfile(authReq.user!.id);
    res.json(profile);
  } catch (err) {
    next(err);
  }
}

export async function updateOwnProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const updated = await updateOwnProfile(authReq.user!.id, req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function requestAccountDeletionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    res.status(201).json(await requestAccountDeletion(authReq.user!.id));
  } catch (err) {
    next(err);
  }
}

export async function changeOwnPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await changeOwnPassword(
      authReq.user!.id,
      authReq.user!.sessionId,
      String(req.body.currentPassword),
      String(req.body.newPassword)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getOwnSettingsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const settings = await getOwnSettings(
      authReq.user!.id,
      authReq.user!.assignedProgramIds
    );
    res.json(settings);
  } catch (err) {
    next(err);
  }
}

export async function updateOwnSettingsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const updated = await updateOwnSettings(authReq.user!.id, req.body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function listNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const items = await listOwnNotifications(authReq.user!.id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationReadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const updated = await markNotificationRead(
      authReq.user!.id,
      String(req.params.id)
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsReadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const result = await markAllNotificationsRead(authReq.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createSupportTicketController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    const ticket = await createSupportTicket(authReq.user!, req.body);
    res.status(201).json(ticket);
  } catch (err) {
    next(err);
  }
}

export async function requestDeactivationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = requireAuth(req);
    res.status(201).json(await requestAccountDeactivation(authReq.user!));
  } catch (err) {
    next(err);
  }
}

export const applicationsController = {
  listMyApplicationsController,
  createApplicationController,
  getApplicationByIdController,
  updateApplicationController,
  submitApplicationController,
  withdrawApplicationController,
  listApplicationsReviewController,
  addReviewNoteController,
  minorDataAccessController,
  recommendApplicationController,
  decisionApplicationController,
  enrollApplicationController,
};
