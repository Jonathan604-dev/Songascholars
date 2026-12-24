// Phase 6: Strict Zod schemas for applications, review workflow, enrollment, profile & support.
import { z } from "zod";
import { guardianConsentSchema } from "./auth.validator.js";
import { uuidSchema } from "./common.validator.js";

export const createApplicationBodySchema = z
  .object({
    opportunityId: uuidSchema,
  })
  .strict();

export const personalInfoSchema = z
  .object({
    firstName: z.string().trim().min(2).max(120).optional(),
    lastName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().min(7).max(40).optional(),
    country: z.string().trim().min(2).max(100).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "dateOfBirth must be YYYY-MM-DD")
      .optional(),
    gender: z.string().trim().max(40).optional(),
    guardian: guardianConsentSchema.optional(),
  })
  .strict();

export const educationInfoSchema = z
  .object({
    currentLevel: z
      .enum(["Secondary", "TVET", "University", "Graduate", "Not in school"])
      .optional(),
    institution: z.string().trim().max(200).optional(),
    yearOrLevel: z.string().trim().max(80).optional(),
    fieldOfStudy: z.string().trim().max(160).optional(),
    highestQualification: z.string().trim().max(160).optional(),
  })
  .strict();

export const motivationSchema = z
  .object({
    whyOpportunity: z.string().trim().max(3000).optional(),
    whatToGain: z.string().trim().max(3000).optional(),
    howToServe: z.string().trim().max(3000).optional(),
  })
  .strict();

export const experienceInfoSchema = z
  .object({
    leadershipRoles: z.string().trim().max(2000).optional(),
    volunteering: z.string().trim().max(2000).optional(),
    skills: z.array(z.string().trim().max(80)).max(30).optional(),
    codingExperience: z.enum(["none", "beginner", "intermediate"]).optional(),
    hasDeviceAccess: z.boolean().optional(),
    hasInternetAccess: z.boolean().optional(),
    preferredCohortId: uuidSchema.optional(),
    preferredMode: z.enum(["in_person", "online", "hybrid"]).optional(),
    heardFrom: z.string().trim().max(120).optional(),
  })
  .strict();

export const updateApplicationBodySchema = z
  .object({
    currentStep: z.number().int().min(1).max(6).optional(),
    personalInfo: personalInfoSchema.optional(),
    educationInfo: educationInfoSchema.optional(),
    motivation: motivationSchema.optional(),
    experienceInfo: experienceInfoSchema.optional(),
    documentIds: z.array(uuidSchema).max(15).optional(),
    declarationAccepted: z.boolean().optional(),
  })
  .strict();

export const submitApplicationBodySchema = z
  .object({
    declarationAccepted: z.literal(true, {
      errorMap: () => ({ message: "You must accept the declaration before submitting" }),
    }),
  })
  .strict();

export const withdrawApplicationBodySchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const listApplicationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    status: z
      .enum([
        "draft",
        "submitted",
        "under_review",
        "information_required",
        "accepted",
        "waitlisted",
        "rejected",
        "enrolled",
        "withdrawn",
      ])
      .optional(),
    programId: uuidSchema.optional(),
    opportunityId: uuidSchema.optional(),
    search: z.string().trim().max(200).optional(),
  })
  .strict();

export const addReviewNoteBodySchema = z
  .object({
    note: z.string().trim().min(2).max(3000),
    visibleToApplicant: z.boolean().optional().default(false),
  })
  .strict();

export const recommendApplicationBodySchema = z
  .object({
    recommendation: z.enum(["accept", "reject", "waitlist"]),
    reason: z.string().trim().min(5).max(2000),
  })
  .strict();

export const decisionApplicationBodySchema = z
  .object({
    status: z.enum([
      "under_review",
      "information_required",
      "accepted",
      "waitlisted",
      "rejected",
    ]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const enrollApplicationBodySchema = z
  .object({
    cohortId: uuidSchema.optional(),
  })
  .strict();

export const updateOwnProfileBodySchema = z
  .object({
    firstName: z.string().trim().min(2).max(120).optional(),
    lastName: z.string().trim().min(2).max(120).optional(),
    phone: z.union([z.literal(""), z.string().trim().min(7).max(40)]).optional(),
    country: z.string().trim().min(2).max(100).optional(),
    educationLevel: z.string().trim().max(120).optional(),
    schoolOrInstitution: z.string().trim().max(200).optional(),
    bio: z.string().trim().max(1000).optional(),
    // A small picture made by the browser. Empty removes the photo.
    avatarUrl: z
      .union([
        z.literal(""),
        z
          .string()
          .max(100_000)
          .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, "Invalid photo"),
      ])
      .optional(),
  })
  .strict();

export const changeOwnPasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(200),
  })
  .strict();

export const minorDataAccessBodySchema = z
  .object({
    applicationId: z.string().uuid().optional(),
    participantId: z.string().uuid().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.applicationId) !== Boolean(v.participantId), {
    message: "Provide either applicationId or participantId",
  });

export const updateOwnSettingsBodySchema = z
  .object({
    notificationPreferences: z
      .object({
        Application: z.boolean().optional(),
        Training: z.boolean().optional(),
        Event: z.boolean().optional(),
        System: z.boolean().optional(),
        Message: z.boolean().optional(),
        Finance: z.boolean().optional(),
      })
      .strict()
      .optional(),
    compactTables: z.boolean().optional(),
    reducedMotion: z.boolean().optional(),
    emailDigestEnabled: z.boolean().optional(),
    themeMode: z.enum(["light", "dark"]).optional(),
  })
  .strict();

export const createSupportTicketBodySchema = z
  .object({
    subject: z.string().trim().min(3).max(240),
    message: z.string().trim().min(10).max(4000),
  })
  .strict();

export const supportMessageBodySchema = z
  .object({ message: z.string().trim().min(1).max(4000) })
  .strict();
