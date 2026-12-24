// Phase 9: Admin & Super-Admin Governance controller.
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { AuthorizedRequest } from "../middlewares/rbac.middleware.js";
import type { ValidatedPayload } from "../middlewares/validate.middleware.js";
import {
  createStaffOrUser,
  exportEncryptedBackup,
  getExecutiveReports,
  getPlatformSettings,
  getRolePermissionMatrix,
  listAuditLogs,
  listStaffDirectory,
  listUsers,
  restoreEncryptedBackup,
  setStaffProgramAssignment,
  updatePlatformSettings,
  updateRolePermissionMatrix,
  updateUserByAdmin,
} from "../services/admin.service.js";
import { UnauthorizedError } from "../utils/errors.js";

function requireUser(req: Request) {
  const user = (req as AuthenticatedRequest).user;
  if (!user) throw new UnauthorizedError("Authentication required");
  return user;
}

export async function listUsersController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listUsers(requireUser(req)) });
  } catch (err) {
    next(err);
  }
}

export async function createUserController(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await createStaffOrUser(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function updateUserController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateUserByAdmin(requireUser(req), String(req.params.id), req.body));
  } catch (err) {
    next(err);
  }
}

export async function listStaffController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await listStaffDirectory() });
  } catch (err) {
    next(err);
  }
}

export async function assignStaffProgramController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await setStaffProgramAssignment(
      requireUser(req),
      (req as AuthorizedRequest).permissionScope,
      {
        staffId: String(req.params.id),
        programId: String(req.params.programId),
        assign: true,
      }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unassignStaffProgramController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await setStaffProgramAssignment(
      requireUser(req),
      (req as AuthorizedRequest).permissionScope,
      {
        staffId: String(req.params.id),
        programId: String(req.params.programId),
        assign: false,
      }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getRoleMatrixController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await getRolePermissionMatrix() });
  } catch (err) {
    next(err);
  }
}

export async function updateRoleMatrixController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updateRolePermissionMatrix(requireUser(req), req.body.entries));
  } catch (err) {
    next(err);
  }
}

export async function getSettingsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await getPlatformSettings());
  } catch (err) {
    next(err);
  }
}

export async function updateSettingsController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await updatePlatformSettings(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogsController(req: Request, res: Response, next: NextFunction) {
  try {
    const validated = (req as Request & { validated?: ValidatedPayload }).validated;
    const query = (validated?.query ?? req.query) as {
      page: number;
      pageSize: number;
      userId?: string;
      module?: string;
      action?: string;
      status?: string;
    };
    res.json(await listAuditLogs(query));
  } catch (err) {
    next(err);
  }
}

export async function getExecutiveReportsController(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await getExecutiveReports());
  } catch (err) {
    next(err);
  }
}

export async function exportBackupController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await exportEncryptedBackup(requireUser(req)));
  } catch (err) {
    next(err);
  }
}

export async function restoreBackupController(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await restoreEncryptedBackup(requireUser(req), req.body));
  } catch (err) {
    next(err);
  }
}

export const adminController = {
  listUsersController,
  createUserController,
  updateUserController,
  listStaffController,
  getRoleMatrixController,
  updateRoleMatrixController,
  getSettingsController,
  updateSettingsController,
  listAuditLogsController,
  getExecutiveReportsController,
  exportBackupController,
  restoreBackupController,
};
