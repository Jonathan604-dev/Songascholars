// Phase 8: Strict Zod schemas for Program Operations, CMS, Finance & Girls' Scrunchies.
import { z } from "zod";
import { passwordSchema } from "./auth.validator.js";
import { uuidSchema } from "./common.validator.js";

// --- 1. Program Operations ---
export const createProgramBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    name: z.string().trim().min(3).max(200),
    shortName: z.string().trim().min(2).max(120),
    audience: z.string().trim().min(3).max(255),
    description: z.string().trim().min(5).max(4000),
    mission: z.string().trim().min(5).max(2000),
    status: z.enum(["active", "paused", "archived"]).default("active"),
    managerId: uuidSchema.optional(),
  })
  .strict();

export const updateProgramBodySchema = createProgramBodySchema.partial().strict();

export const createActivityBodySchema = z
  .object({
    programId: uuidSchema,
    name: z.string().trim().min(3).max(200),
    description: z.string().trim().min(5).max(4000),
    type: z.enum([
      "bootcamp",
      "school_sessions",
      "course",
      "training",
      "social_enterprise",
    ]),
    status: z.enum(["active", "planned"]).default("planned"),
    plannedYear: z.number().int().min(2025).max(2035).nullable().optional(),
  })
  .strict();

export const updateActivityStatusBodySchema = z
  .object({
    status: z.enum(["active", "planned", "completed"]),
    plannedYear: z.number().int().min(2025).max(2035).nullable().optional(),
  })
  .strict();

export const createCohortBodySchema = z
  .object({
    activityId: uuidSchema,
    name: z.string().trim().min(3).max(200),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    location: z.string().trim().min(2).max(200),
    capacity: z.number().int().min(1).max(500),
    status: z.enum(["upcoming", "in_progress", "completed"]).default("upcoming"),
    mentorIds: z.array(uuidSchema).max(20).optional(),
    opportunityId: uuidSchema.optional(),
  })
  .strict();

export const updateCohortBodySchema = createCohortBodySchema.partial().strict();

export const createCoordinatorMentorBodySchema = z
  .object({
    firstName: z.string().trim().min(2).max(120),
    lastName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    phone: z.union([z.literal(""), z.string().trim().min(7).max(40)]).optional(),
    country: z.string().trim().min(2).max(100).default("Rwanda"),
    password: passwordSchema,
    cohortId: uuidSchema.optional(),
  })
  .strict();

export const toggleCohortMentorBodySchema = z
  .object({
    cohortId: uuidSchema,
    mentorId: uuidSchema,
    assign: z.boolean(),
  })
  .strict();

export const updateEnrollmentBodySchema = z
  .object({
    status: z.enum(["active", "completed", "withdrawn", "deferred"]).optional(),
    progressPercent: z.number().int().min(0).max(100).optional(),
  })
  .strict();

export const createOpportunityBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().trim().min(3).max(240),
    programId: uuidSchema,
    activityId: uuidSchema,
    category: z.string().trim().min(2).max(80),
    summary: z.string().trim().min(5).max(1000),
    description: z.string().trim().min(10).max(5000),
    eligibility: z.array(z.string().trim().min(1)).default([]),
    benefits: z.array(z.string().trim().min(1)).default([]),
    requirements: z.array(z.string().trim().min(1)).default([]),
    ageMin: z.number().int().min(15).max(35).default(15),
    ageMax: z.number().int().min(15).max(35).default(35),
    genderFocus: z.enum(["all", "female"]).default("all"),
    location: z.string().trim().min(2).max(200),
    mode: z.enum(["in_person", "online", "hybrid"]).default("in_person"),
    opensAt: z.string().datetime(),
    deadline: z.string().datetime(),
    startDate: z.string().datetime().optional(),
    status: z
      .enum(["draft", "open", "closing_soon", "closed", "coming_soon"])
      .default("draft"),
    coverMediaId: uuidSchema.optional(),
    coverImageUrl: z.string().trim().max(3_000_000).optional(),
    subtitle: z.string().trim().max(300).optional(),
    level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
    language: z.string().trim().max(60).default("English"),
    durationLabel: z.string().trim().max(120).optional(),
    estimatedHours: z.number().int().min(0).max(2000).default(0),
    instructorName: z.string().trim().max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
    learningObjectives: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
    skills: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    prerequisites: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
    requiredCourseIds: z.array(uuidSchema).max(10).optional(),
    targetAudience: z.string().trim().max(500).optional(),
    isFree: z.boolean().default(true),
    enrolmentMode: z.enum(["apply", "instant"]).optional(),
    priceAmount: z.number().min(0).max(10000000).default(0),
    maxLearners: z.number().int().min(1).max(10000).nullable().optional(),
    endDate: z.string().datetime().nullable().optional(),
    accessDurationDays: z.number().int().min(1).max(3650).nullable().optional(),
    certificateEnabled: z.boolean().default(true),
    certificateSignatoryName: z.string().trim().max(160).optional(),
    certificateSignatoryTitle: z.string().trim().max(160).optional(),
    allowDownloads: z.boolean().default(true),
    allowQuizRetakes: z.boolean().default(true),
    publishStatus: z
      .enum(["draft", "under_review", "published", "unpublished", "archived"])
      .optional(),
    completionRules: z
      .object({
        requireAllLessons: z.boolean().default(true),
        requireQuizzes: z.boolean().default(true),
        requireAssignments: z.boolean().default(true),
        requireModuleGate: z.boolean().default(false),
        minOverallScore: z.number().int().min(0).max(100).default(70),
      })
      .strict()
      .optional(),
  })
  .strict();

export const updateOpportunityBodySchema = createOpportunityBodySchema
  .partial()
  .strict();

export const updateCoursePublishStatusBodySchema = z
  .object({
    publishStatus: z.enum([
      "draft",
      "under_review",
      "published",
      "unpublished",
      "archived",
    ]),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const createEvaluationBodySchema = z
  .object({
    programId: uuidSchema,
    activityId: uuidSchema.optional(),
    objectives: z.array(z.string().trim().min(1)).default([]),
    expectedOutcomes: z.array(z.string().trim().min(1)).default([]),
    indicators: z.array(z.record(z.unknown())).default([]),
    notes: z.string().trim().max(4000).optional(),
    recommendations: z.string().trim().max(4000).optional(),
    status: z.enum(["draft", "final"]).default("draft"),
  })
  .strict();

export const updateEvaluationBodySchema = createEvaluationBodySchema
  .partial()
  .strict();

// --- 2. CMS ---
export const updatePublicContentBodySchema = z
  .object({
    contentJson: z.record(z.unknown()),
  })
  .strict();

export const createArticleBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().trim().min(3).max(240),
    excerpt: z.string().trim().min(5).max(1000),
    body: z.string().trim().min(10).max(50000),
    category: z.string().trim().min(2).max(80),
    coverMediaId: uuidSchema.optional(),
    authorPublicTitle: z.string().trim().max(160).optional(),
    status: z
      .enum(["draft", "scheduled", "published", "archived"])
      .default("draft"),
    publishAt: z.string().datetime().optional(),
  })
  .strict();

export const updateArticleBodySchema = createArticleBodySchema.partial().strict();

export const createEventBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().trim().min(3).max(240),
    category: z.string().trim().min(2).max(80),
    description: z.string().trim().min(5).max(5000),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().trim().min(4).max(16),
    endTime: z.string().trim().min(4).max(16),
    location: z.string().trim().min(2).max(200),
    mode: z.enum(["in_person", "online"]).default("in_person"),
    capacity: z.number().int().min(1).max(10000).nullable().optional(),
    status: z.enum(["upcoming", "past", "cancelled"]).default("upcoming"),
    programId: uuidSchema.optional(),
    coverMediaId: uuidSchema.optional(),
    coverImageUrl: z.string().trim().max(3_000_000).optional(),
  })
  .strict();

export const updateEventBodySchema = createEventBodySchema.partial().strict();

export const createTestimonialBodySchema = z
  .object({
    personName: z.string().trim().min(2).max(200),
    role: z.string().trim().max(160).optional(),
    quote: z.string().trim().min(5).max(2000),
    programId: uuidSchema.optional(),
    consentRecorded: z.boolean().default(false),
    verified: z.boolean().default(false),
    isMinor: z.boolean().default(false),
    status: z.enum(["pending", "approved", "hidden"]).default("pending"),
  })
  .strict();

export const updateTestimonialBodySchema = createTestimonialBodySchema
  .partial()
  .strict();

export const updateContactMessageBodySchema = z
  .object({
    status: z.enum(["new", "in_progress", "replied", "closed"]).optional(),
    assignedTo: uuidSchema.nullable().optional(),
    internalNotes: z.string().trim().max(4000).optional(),
  })
  .strict();

export const sendNewsletterCampaignBodySchema = z
  .object({
    subject: z.string().trim().min(3).max(200),
    preheader: z.string().trim().max(200).optional(),
    headline: z.string().trim().max(200).optional(),
    body: z.string().trim().min(10).max(20000),
  })
  .strict();

// --- 3. Finance & Girls' Scrunchies ---
export const attachReceiptBodySchema = z
  .object({
    documentId: uuidSchema,
    category: z.enum(["Receipt", "Report", "Other"]).optional(),
  })
  .strict();

export const createTransactionBodySchema = z
  .object({
    type: z.enum(["income", "expense"]),
    category: z.string().trim().min(2).max(120),
    amountRwf: z.number().int().positive("amountRwf must be a positive integer in RWF"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    programId: uuidSchema.optional(),
    reference: z.string().trim().min(3).max(80).optional(),
    payeeOrSource: z.string().trim().max(200).optional(),
    approvalStatus: z.enum(["pending", "approved"]).optional(),
    description: z.string().trim().min(3).max(2000),
  })
  .strict();

export const updateTransactionBodySchema = z
  .object({
    category: z.string().trim().min(2).max(120).optional(),
    approvalStatus: z.enum(["pending", "approved"]).optional(),
    description: z.string().trim().min(3).max(2000).optional(),
  })
  .strict();

export const upsertBudgetBodySchema = z
  .object({
    programId: uuidSchema,
    year: z.number().int().min(2024).max(2035),
    allocatedRwf: z.number().int().min(0),
  })
  .strict();

export const createProductBodySchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    colour: z.string().trim().min(2).max(100),
    priceRwf: z.number().int().positive(),
    stock: z.number().int().min(0).default(0),
    status: z.enum(["available", "out_of_stock"]).optional(),
    mediaId: uuidSchema.optional(),
  })
  .strict();

export const updateProductBodySchema = createProductBodySchema.partial().strict();

export const createSaleBodySchema = z
  .object({
    productId: uuidSchema,
    quantity: z.number().int().positive(),
    unitPriceRwf: z.number().int().positive().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    channel: z.enum(["Event", "Direct", "Online enquiry"]).default("Direct"),
  })
  .strict();

export const syllabusTextBodySchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.enum([
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "text/markdown",
      "text/csv",
    ]),
    // ~3.5 MB file once base64-encoded (fits the 5 MB JSON body limit)
    dataBase64: z.string().min(4).max(4_800_000).regex(/^[A-Za-z0-9+/=]+$/, "Invalid file data"),
  })
  .strict();

export const generateCourseAiDraftBodySchema = z
  .object({
    mode: z.enum([
      "full_course",
      "chapters",
      "lesson_content",
      "quiz_questions",
      "assignment",
    ]),
    programName: z.string().trim().min(2).max(200),
    topic: z.string().trim().min(2).max(300),
    level: z.string().trim().max(40).optional(),
    durationLabel: z.string().trim().max(80).optional(),
    moduleCount: z.number().int().min(1).max(8).optional(),
    notes: z.string().trim().max(3000).optional(),
    chapterTitle: z.string().trim().max(240).optional(),
    lessonTitle: z.string().trim().max(240).optional(),
    questionCount: z.number().int().min(1).max(10).optional(),
  })
  .strict();
