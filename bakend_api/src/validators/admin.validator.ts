// Phase 9: Strict Zod schemas for Admin & Super-Admin governance endpoints.
import { z } from "zod";
import { uuidSchema } from "./common.validator.js";

const roleEnum = z.enum([
  "applicant",
  "participant",
  "mentor",
  "coordinator",
  "manager",
  "content_editor",
  "finance",
  "admin",
  "super_admin",
]);

const moduleEnum = z.enum([
  "programs",
  "opportunities",
  "applications",
  "participants",
  "training",
  "attendance",
  "materials",
  "assignments",
  "assessments",
  "certificates",
  "events",
  "content",
  "media",
  "newsletter",
  "messages",
  "finance",
  "budgets",
  "shop",
  "reports",
  "users",
  "roles",
  "staff",
  "settings",
  "audit",
]);

const actionEnum = z.enum([
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "manage",
]);

const scopeEnum = z.enum(["own", "assigned", "all"]);

export const createUserBodySchema = z
  .object({
    firstName: z.string().trim().min(2).max(120),
    lastName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    password: z.string().min(10).max(128),
    role: roleEnum,
    phone: z.string().trim().min(7).max(40).optional(),
    country: z.string().trim().min(2).max(100).default("Rwanda"),
    assignedProgramIds: z.array(uuidSchema).max(20).optional(),
  })
  .strict();

export const staffProgramParamsSchema = z
  .object({ id: uuidSchema, programId: uuidSchema })
  .strict();

export const updateUserBodySchema = z
  .object({
    firstName: z.string().trim().min(2).max(120).optional(),
    lastName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().min(7).max(40).optional(),
    country: z.string().trim().min(2).max(100).optional(),
    status: z.enum(["active", "pending_verification", "deactivated"]).optional(),
    role: roleEnum.optional(),
    assignedProgramIds: z.array(uuidSchema).max(20).optional(),
  })
  .strict();

export const updateRoleMatrixBodySchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            role: roleEnum,
            module: moduleEnum,
            actions: z.array(actionEnum),
            scope: scopeEnum,
          })
          .strict()
      )
      .min(1),
  })
  .strict();

export const updatePlatformSettingsBodySchema = z
  .object({
    organizationContactEmail: z.string().trim().email().max(255).optional(),
    coordinatorsCanApproveApplications: z.boolean().optional(),
    defaultPageSize: z.number().int().min(5).max(100).optional(),
    applicationReminderDays: z.number().int().min(1).max(60).optional(),
    passwordMinLength: z.number().int().min(8).max(64).optional(),
    sessionLengthDays: z.number().int().min(1).max(90).optional(),
    lockoutAttempts: z.number().int().min(3).max(20).optional(),
  })
  .strict();

export const auditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    userId: uuidSchema.optional(),
    module: z.string().trim().max(80).optional(),
    action: z.string().trim().max(120).optional(),
    status: z.enum(["success", "failed"]).optional(),
  })
  .strict();

export const restoreBackupBodySchema = z
  .object({
    superAdminPassword: z.string().min(1).max(128),
    encryptedEnvelope: z
      .object({
        schemaVersion: z.literal(1),
        algorithm: z.literal("aes-256-gcm"),
        createdAt: z.string(),
        iv: z.string().min(8),
        authTag: z.string().min(8),
        ciphertext: z.string().min(8),
      })
      .strict(),
  })
  .strict();
