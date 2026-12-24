// Phase 3: Strict Zod schemas for auth payloads (register, login, reset-password, guardian consent).
import { z } from "zod";
import { SECURITY_CONSTANTS } from "../config/security.js";

export const passwordSchema = z
  .string()
  .min(
    SECURITY_CONSTANTS.minPasswordLength,
    `Password must be at least ${SECURITY_CONSTANTS.minPasswordLength} characters`
  )
  .max(128, "Password must be at most 128 characters");

export const guardianConsentSchema = z
  .object({
    guardianName: z.string().trim().min(2).max(200),
    relationship: z.string().trim().min(2).max(100),
    guardianPhone: z.string().trim().min(7).max(40),
    guardianEmail: z.string().trim().email().max(255).optional().or(z.literal("")),
    consentGiven: z.boolean(),
  })
  .strict();

export const registerBodySchema = z
  .object({
    firstName: z.string().trim().min(2).max(120),
    lastName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    password: passwordSchema,
    phone: z.string().trim().min(7).max(40).optional(),
    country: z.string().trim().min(2).max(100).default("Rwanda"),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "dateOfBirth must be YYYY-MM-DD"),
    guardian: guardianConsentSchema.optional(),
  })
  .strict();

export const verifyEmailBodySchema = z
  .object({
    token: z.string().trim().min(32).max(256),
  })
  .strict();

export const loginBodySchema = z
  .object({
    email: z.string().trim().email().max(255),
    password: z.string().min(1).max(128),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export const forgotPasswordBodySchema = z
  .object({
    email: z.string().trim().email().max(255),
  })
  .strict();

export const resetPasswordBodySchema = z
  .object({
    token: z.string().trim().min(32).max(256),
    newPassword: passwordSchema,
  })
  .strict();

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

export function calculateAgeYears(
  isoDateOfBirth: string,
  referenceDate: Date = new Date()
): number {
  const parts = isoDateOfBirth.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) {
    return Number.NaN;
  }

  let age = referenceDate.getUTCFullYear() - year;
  const monthDiff = referenceDate.getUTCMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < day)) {
    age -= 1;
  }
  return age;
}
