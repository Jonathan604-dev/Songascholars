// Phase 7: Strict Zod schemas for cohort learning delivery (Participant & Mentor portals).
import { z } from "zod";
import { uuidSchema } from "./common.validator.js";

export const cohortIdParamSchema = z
  .object({
    cohortId: uuidSchema,
  })
  .strict();

export const createSessionBodySchema = z
  .object({
    cohortId: uuidSchema,
    title: z.string().trim().min(3).max(240),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
    startTime: z.string().trim().min(4).max(16),
    endTime: z.string().trim().min(4).max(16),
    location: z.string().trim().max(200).optional(),
    meetingLink: z.string().trim().url().max(500).optional(),
    trainerId: uuidSchema.optional(),
  })
  .strict();

export const updateSessionBodySchema = z
  .object({
    title: z.string().trim().min(3).max(240).optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    startTime: z.string().trim().min(4).max(16).optional(),
    endTime: z.string().trim().min(4).max(16).optional(),
    location: z.string().trim().max(200).optional(),
    meetingLink: z.string().trim().url().max(500).optional(),
    status: z
      .enum(["scheduled", "completed", "cancelled", "rescheduled"])
      .optional(),
    rescheduleReason: z.string().trim().max(500).optional(),
  })
  .strict();

export const batchAttendanceBodySchema = z
  .object({
    records: z
      .array(
        z
          .object({
            participantId: uuidSchema,
            status: z.enum(["present", "absent", "late", "excused"]),
            note: z.string().trim().max(500).optional(),
          })
          .strict()
      )
      .min(1)
      .max(200),
  })
  .strict();

export const createMaterialBodySchema = z
  .object({
    cohortId: uuidSchema,
    title: z.string().trim().min(2).max(240),
    type: z.enum(["pdf", "video", "slides", "document", "link"]),
    category: z.string().trim().min(2).max(80),
    url: z.string().trim().url().max(1000).optional(),
    mediaId: uuidSchema.optional(),
    moduleName: z.string().trim().min(1).max(120).optional(),
    lessonOrder: z.number().int().min(1).max(500).optional(),
    description: z.string().trim().max(2000).optional(),
    durationMinutes: z.number().int().min(1).max(600).optional(),
  })
  .strict();

export const createQuizBodySchema = z
  .object({
    cohortId: uuidSchema,
    title: z.string().trim().min(3).max(240),
    description: z.string().trim().max(2000).optional(),
    passingScore: z.number().int().min(1).max(100).default(70),
    questions: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(64),
            prompt: z.string().trim().min(3).max(1000),
            options: z.array(z.string().trim().min(1).max(400)).min(2).max(6),
            correctIndex: z.number().int().min(0).max(5),
          })
          .strict()
      )
      .min(1)
      .max(50),
  })
  .strict();

export const attemptQuizBodySchema = z
  .object({
    answers: z.record(z.string(), z.number().int().min(0).max(5)),
  })
  .strict();

export const createAssignmentBodySchema = z
  .object({
    cohortId: uuidSchema,
    title: z.string().trim().min(2).max(240),
    description: z.string().trim().min(5).max(4000),
    dueDate: z.string().datetime(),
    maxScore: z.number().int().min(1).max(1000).default(100),
  })
  .strict();

export const submitAssignmentBodySchema = z
  .object({
    textResponse: z.string().trim().min(1).max(10000).optional(),
    documentId: uuidSchema.optional(),
  })
  .strict();

export const gradeSubmissionBodySchema = z
  .object({
    score: z.number().int().min(0).max(1000),
    feedback: z.string().trim().max(3000).optional(),
  })
  .strict();

export const createAssessmentBodySchema = z
  .object({
    participantId: uuidSchema,
    cohortId: uuidSchema,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    scores: z
      .object({
        communication: z.number().int().min(1).max(5),
        leadership: z.number().int().min(1).max(5),
        teamwork: z.number().int().min(1).max(5),
        technicalOrPreparation: z.number().int().min(1).max(5),
      })
      .strict(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const createFeedbackBodySchema = z
  .object({
    cohortId: uuidSchema,
    sessionId: uuidSchema,
    rating: z.number().int().min(1).max(5),
    wentWell: z.string().trim().min(2).max(2000),
    couldImprove: z.string().trim().min(2).max(2000),
    anonymous: z.boolean().default(false),
  })
  .strict();

export const createAnnouncementBodySchema = z
  .object({
    programId: uuidSchema.optional(),
    cohortId: uuidSchema.optional(),
    title: z.string().trim().min(3).max(240),
    body: z.string().trim().min(5).max(5000),
    audience: z
      .enum(["all_participants", "cohort", "staff"])
      .default("cohort"),
  })
  .strict();

export const sendDirectMessageBodySchema = z
  .object({
    recipientId: uuidSchema,
    subject: z.string().trim().min(2).max(240),
    body: z.string().trim().min(2).max(4000),
  })
  .strict();
