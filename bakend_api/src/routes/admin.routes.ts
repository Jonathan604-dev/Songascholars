// Phase 9: Authenticated Admin & Super Admin governance routes.
// Note: audit-logs is strictly read-only (ZERO PUT/PATCH/DELETE routes exist).
import { Router } from "express";
import {
  assignStaffProgramController,
  createUserController,
  exportBackupController,
  getExecutiveReportsController,
  getRoleMatrixController,
  getSettingsController,
  listAuditLogsController,
  listStaffController,
  listUsersController,
  restoreBackupController,
  unassignStaffProgramController,
  updateRoleMatrixController,
  updateSettingsController,
  updateUserController,
} from "../controllers/admin.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/rbac.middleware.js";
import { importStudents } from "../services/student-import.service.js";
import { importStudentsBodySchema } from "../validators/study-tools.validator.js";
import { handle } from "./handle.js";
import { validateRequest } from "../middlewares/validate.middleware.js";
import {
  auditLogsQuerySchema,
  createUserBodySchema,
  restoreBackupBodySchema,
  staffProgramParamsSchema,
  updatePlatformSettingsBodySchema,
  updateRoleMatrixBodySchema,
  updateUserBodySchema,
} from "../validators/admin.validator.js";
import { uuidParamSchema } from "../validators/common.validator.js";

export const adminRoutes = Router();
adminRoutes.use(authenticate);

// User & Staff Management
adminRoutes.get("/users", authorize("users", "view"), listUsersController);
adminRoutes.post(
  "/users",
  authorize("users", "create"),
  validateRequest({ body: createUserBodySchema }),
  createUserController
);
adminRoutes.post(
  "/students/import",
  authorize("users", "create"),
  validateRequest({ body: importStudentsBodySchema }),
  handle((user, req) => importStudents(user, req.body))
);
adminRoutes.patch(
  "/users/:id",
  authorize("users", "edit"),
  validateRequest({ params: uuidParamSchema, body: updateUserBodySchema }),
  updateUserController
);
adminRoutes.get("/staff", authorize("staff", "view"), listStaffController);
adminRoutes.put(
  "/staff/:id/programs/:programId",
  authorize("staff", "edit"),
  validateRequest({ params: staffProgramParamsSchema }),
  assignStaffProgramController
);
adminRoutes.delete(
  "/staff/:id/programs/:programId",
  authorize("staff", "edit"),
  validateRequest({ params: staffProgramParamsSchema }),
  unassignStaffProgramController
);

// Roles & Dynamic Permission Matrix (Super Admin ONLY for writes)
adminRoutes.get("/roles/matrix", authorize("roles", "view"), getRoleMatrixController);
adminRoutes.put(
  "/roles/matrix",
  authorize("roles", "manage"),
  validateRequest({ body: updateRoleMatrixBodySchema }),
  updateRoleMatrixController
);

// Platform Settings (Super Admin ONLY for writes)
adminRoutes.get("/settings", authorize("settings", "view"), getSettingsController);
adminRoutes.patch(
  "/settings",
  authorize("settings", "manage"),
  validateRequest({ body: updatePlatformSettingsBodySchema }),
  updateSettingsController
);

// Immutable Audit Logs (READ-ONLY — zero update/delete endpoints)
adminRoutes.get(
  "/audit-logs",
  authorize("audit", "view"),
  validateRequest({ query: auditLogsQuerySchema }),
  listAuditLogsController
);

adminRoutes.get("/reports", authorize("reports", "view"), getExecutiveReportsController);

// AES-256-GCM Encrypted Backup & Restore (Super Admin ONLY)
adminRoutes.post(
  "/backup/export",
  authorize("settings", "manage"),
  exportBackupController
);
adminRoutes.post(
  "/backup/restore",
  authorize("settings", "manage"),
  validateRequest({ body: restoreBackupBodySchema }),
  restoreBackupController
);
