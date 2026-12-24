// Phase 7: Strict Zod schemas for cohort learning delivery (Participant & Mentor portals).
import { z } from "zod";
import { uuidSchema } from "./common.validator.js";
import { seatsSchema } from "./live-class.validator.js";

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
    booking: z.object({ seats: seatsSchema }).strict().optional(),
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

export const lessonTypeEnum = z.enum([
  "video",
  "text",
  "pdf",
  "slides",
  "practical",
  "link",
  "mixed",
  "document",
]);

export const createMaterialBodySchema = z
  .object({
    cohortId: uuidSchema,
    chapterId: uuidSchema.optional(),
    title: z.string().trim().min(2).max(240),
    type: lessonTypeEnum,
    category: z.string().trim().min(2).max(80).default("Course Lesson"),
    url: z.string().trim().url().max(1500).optional(),
    mediaId: uuidSchema.optional(),
    moduleName: z.string().trim().min(1).max(160).optional(),
    lessonOrder: z.number().int().min(1).max(500).optional(),
    description: z.string().trim().max(4000).optional(),
    contentMarkdown: z.string().max(40000).optional(),
    videoThumbnailUrl: z.string().trim().max(2_500_000).optional(),
    videoTranscript: z.string().max(40000).optional(),
    videoCaptionsUrl: z.string().trim().url().max(1500).optional(),
    practicalInstructions: z.string().max(15000).optional(),
    learningObjectives: z.array(z.string().trim().min(1).max(300)).max(25).optional(),
    isLocked: z.boolean().optional(),
    durationMinutes: z.number().int().min(1).max(600).optional(),
  })
  .strict();

export const updateMaterialBodySchema = z
  .object({
    chapterId: uuidSchema.optional().nullable(),
    title: z.string().trim().min(2).max(240).optional(),
    type: lessonTypeEnum.optional(),
    category: z.string().trim().min(2).max(80).optional(),
    url: z.string().trim().url().max(1500).optional().nullable(),
    mediaId: uuidSchema.optional().nullable(),
    moduleName: z.string().trim().min(1).max(160).optional(),
    lessonOrder: z.number().int().min(1).max(500).optional(),
    description: z.string().trim().max(4000).optional().nullable(),
    contentMarkdown: z.string().max(40000).optional().nullable(),
    videoThumbnailUrl: z.string().trim().max(2_500_000).optional().nullable(),
    videoTranscript: z.string().max(40000).optional().nullable(),
    videoCaptionsUrl: z.string().trim().url().max(1500).optional().nullable(),
    practicalInstructions: z.string().max(15000).optional().nullable(),
    learningObjectives: z.array(z.string().trim().min(1).max(300)).max(25).optional(),
    isLocked: z.boolean().optional(),
    durationMinutes: z.number().int().min(1).max(600).optional().nullable(),
  })
  .strict();

export const reorderMaterialsBodySchema = z
  .object({
    cohortId: uuidSchema,
    chapterId: uuidSchema.optional(),
    orderedIds: z.array(uuidSchema).min(1).max(500),
  })
  .strict();

export const createLessonResourceBodySchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    description: z.string().trim().max(1000).optional(),
    fileType: z.string().trim().min(1).max(80),
    sizeBytes: z.number().int().min(0).max(500_000_000).default(0),
    url: z.string().trim().url().max(1500).optional(),
    mediaId: uuidSchema.optional(),
    documentId: uuidSchema.optional(),
    allowDownload: z.boolean().default(true),
  })
  .strict();

export const updateLessonResourceBodySchema = z
  .object({
    fileName: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(1000).optional().nullable(),
    allowDownload: z.boolean().optional(),
  })
  .strict();

export const saveLessonNoteBodySchema = z
  .object({
    content: z.string().max(20000),
  })
  .strict();

export const approveLearnerCertificateBodySchema = z
  .object({
    participantId: uuidSchema,
    cohortId: uuidSchema,
  })
  .strict();

export const createChapterBodySchema = z
  .object({
    cohortId: uuidSchema,
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(2000).optional(),
    coverImageUrl: z.string().trim().max(2_500_000).optional(),
    learningObjectives: z.array(z.string().trim().min(1).max(300)).max(25).optional(),
    chapterOrder: z.number().int().min(1).max(500).optional(),
  })
  .strict();

export const updateChapterBodySchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    coverImageUrl: z.string().trim().max(2_500_000).optional().nullable(),
    learningObjectives: z.array(z.string().trim().min(1).max(300)).max(25).optional(),
    chapterOrder: z.number().int().min(1).max(500).optional(),
  })
  .strict();

export const reorderChaptersBodySchema = z
  .object({
    cohortId: uuidSchema,
    orderedIds: z.array(uuidSchema).min(1).max(200),
  })
  .strict();

export const quizQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    type: z
      .enum([
        "multiple_choice",
        "multi_select",
        "true_false",
        "short_answer",
        "fill_blank",
        "matching",
      ])
      .default("multiple_choice"),
    prompt: z.string().trim().min(2).max(2000),
    options: z.array(z.string().trim().min(1).max(400)).max(10).optional().default([]),
    correctIndex: z.number().int().min(0).max(9).optional(),
    correctIndices: z.array(z.number().int().min(0).max(9)).max(10).optional(),
    acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(20).optional(),
    matchingPairs: z
      .array(
        z
          .object({
            left: z.string().trim().min(1).max(300),
            right: z.string().trim().min(1).max(300),
          })
          .strict()
      )
      .max(12)
      .optional(),
    marks: z.number().min(0.5).max(100).default(1),
    explanation: z.string().trim().max(2000).optional(),
    imageUrl: z.string().trim().max(1500).optional(),
    difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  })
  .strict();

export const createQuizBodySchema = z
  .object({
    cohortId: uuidSchema,
    chapterId: uuidSchema.optional(),
    lessonId: uuidSchema.optional(),
    title: z.string().trim().min(3).max(240),
    description: z.string().trim().max(2000).optional(),
    instructions: z.string().trim().max(4000).optional(),
    timeLimitMinutes: z.number().int().min(1).max(360).optional(),
    passingScore: z.number().int().min(1).max(100).default(70),
    maxAttempts: z.number().int().min(1).max(50).default(3),
    availableFrom: z.string().datetime().optional(),
    availableUntil: z.string().datetime().optional(),
    randomizeQuestions: z.boolean().default(false),
    showResultsImmediately: z.boolean().default(true),
    allowAnswerReview: z.boolean().default(true),
    questions: z.array(quizQuestionSchema).min(1).max(100),
  })
  .strict();

export const updateQuizBodySchema = z
  .object({
    chapterId: uuidSchema.optional().nullable(),
    lessonId: uuidSchema.optional().nullable(),
    title: z.string().trim().min(3).max(240).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    instructions: z.string().trim().max(4000).optional().nullable(),
    timeLimitMinutes: z.number().int().min(1).max(360).optional().nullable(),
    passingScore: z.number().int().min(1).max(100).optional(),
    maxAttempts: z.number().int().min(1).max(50).optional(),
    availableFrom: z.string().datetime().optional().nullable(),
    availableUntil: z.string().datetime().optional().nullable(),
    randomizeQuestions: z.boolean().optional(),
    showResultsImmediately: z.boolean().optional(),
    allowAnswerReview: z.boolean().optional(),
    questions: z.array(quizQuestionSchema).min(1).max(100).optional(),
  })
  .strict();

export const attemptQuizBodySchema = z
  .object({
    answers: z.record(z.string(), z.unknown()),
  })
  .strict();

export const gradeQuizAttemptBodySchema = z
  .object({
    score: z.number().min(0).max(10000),
    feedback: z.string().trim().max(3000).optional(),
  })
  .strict();

export const assignmentTypeEnum = z.enum([
  "written",
  "practical",
  "coding",
  "research",
  "file_upload",
  "presentation",
  "group",
]);

export const rubricItemSchema = z
  .object({
    criterion: z.string().trim().min(1).max(200),
    maxMarks: z.number().min(1).max(1000),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const createAssignmentBodySchema = z
  .object({
    cohortId: uuidSchema,
    chapterId: uuidSchema.optional(),
    lessonId: uuidSchema.optional(),
    title: z.string().trim().min(2).max(240),
    description: z.string().trim().min(5).max(4000),
    instructions: z.string().trim().max(8000).optional(),
    assignmentType: assignmentTypeEnum.default("written"),
    dueDate: z.string().datetime(),
    maxScore: z.number().int().min(1).max(1000).default(100),
    passingScore: z.number().int().min(0).max(1000).default(60),
    submissionFormat: z
      .enum(["text_or_file", "file_only", "text_only", "url_or_file"])
      .default("text_or_file"),
    allowedFileTypes: z.array(z.string().trim().min(1).max(20)).max(20).optional(),
    maxFileSizeMb: z.number().int().min(1).max(250).default(15),
    maxAttempts: z.number().int().min(1).max(20).default(2),
    latePolicy: z
      .enum(["allow_with_flag", "reject", "allow_without_penalty"])
      .default("allow_with_flag"),
    rubric: z.array(rubricItemSchema).max(30).optional(),
    resourceUrl: z.string().trim().url().max(1500).optional(),
    starterFiles: z
      .array(
        z.object({
          fileName: z.string().trim().min(1).max(255),
          fileType: z.string().trim().max(120).optional().default("application/octet-stream"),
          sizeBytes: z.number().int().min(0).optional().default(0),
          url: z.string().trim().max(2000).optional().default(""),
          documentId: uuidSchema.optional(),
        })
      )
      .max(20)
      .optional(),
  })
  .strict();

export const updateAssignmentBodySchema = z
  .object({
    chapterId: uuidSchema.optional().nullable(),
    lessonId: uuidSchema.optional().nullable(),
    title: z.string().trim().min(2).max(240).optional(),
    description: z.string().trim().min(5).max(4000).optional(),
    instructions: z.string().trim().max(8000).optional().nullable(),
    assignmentType: assignmentTypeEnum.optional(),
    dueDate: z.string().datetime().optional(),
    maxScore: z.number().int().min(1).max(1000).optional(),
    passingScore: z.number().int().min(0).max(1000).optional(),
    submissionFormat: z
      .enum(["text_or_file", "file_only", "text_only", "url_or_file"])
      .optional(),
    allowedFileTypes: z.array(z.string().trim().min(1).max(20)).max(20).optional(),
    maxFileSizeMb: z.number().int().min(1).max(250).optional(),
    maxAttempts: z.number().int().min(1).max(20).optional(),
    latePolicy: z
      .enum(["allow_with_flag", "reject", "allow_without_penalty"])
      .optional(),
    rubric: z.array(rubricItemSchema).max(30).optional(),
    resourceUrl: z.string().trim().url().max(1500).optional().nullable(),
    starterFiles: z
      .array(
        z.object({
          fileName: z.string().trim().min(1).max(255),
          fileType: z.string().trim().max(120).optional().default("application/octet-stream"),
          sizeBytes: z.number().int().min(0).optional().default(0),
          url: z.string().trim().max(2000).optional().default(""),
          documentId: uuidSchema.optional(),
        })
      )
      .max(20)
      .optional(),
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
    feedback: z.string().trim().max(4000).optional(),
    feedbackDocumentId: uuidSchema.optional().nullable(),
    rubricScores: z.record(z.string(), z.number().min(0).max(1000)).optional(),
    status: z
      .enum(["graded", "returned_for_revision", "under_review"])
      .default("graded"),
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
    subject: z.string().trim().min(2).max(240).optional(),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export const weeklyGoalBodySchema = z
  .object({ lessonsPerWeek: z.number().int().min(1).max(20) })
  .strict();

export const followUpNoteBodySchema = z
  .object({ programId: uuidSchema, note: z.string().trim().min(3).max(1000) })
  .strict();
