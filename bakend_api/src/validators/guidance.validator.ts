import { z } from "zod";
import { uuidSchema } from "./common.validator.js";
import { quizQuestionSchema } from "./learning.validator.js";

const topicSchema = z.string().trim().min(2).max(120);

export const learningPathBodySchema = z
  .object({
    programId: uuidSchema,
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(1000).default(""),
    status: z.enum(["draft", "published"]),
    courseIds: z.array(uuidSchema).max(30),
  })
  .strict();

export const bankListQuerySchema = z.object({ cohortId: uuidSchema.optional() }).strict();

export const addBankQuestionsBodySchema = z
  .object({
    programId: uuidSchema.optional(),
    cohortId: uuidSchema.optional(),
    topic: topicSchema,
    questions: z.array(quizQuestionSchema).min(1).max(100),
  })
  .strict()
  .refine((v) => Boolean(v.programId) !== Boolean(v.cohortId), {
    message: "Give either programId or cohortId",
  });

export const updateBankQuestionBodySchema = z
  .object({ topic: topicSchema, question: quizQuestionSchema })
  .strict();

export const placementTestBodySchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    isActive: z.boolean(),
    intermediateFrom: z.number().int().min(1).max(99),
    advancedFrom: z.number().int().min(2).max(100),
    questions: z.array(quizQuestionSchema).max(50),
  })
  .strict()
  .refine((v) => v.intermediateFrom < v.advancedFrom, {
    message: "The advanced score must be higher than the intermediate score",
  });

export const placementAnswersBodySchema = z
  .object({ answers: z.record(z.string(), z.unknown()) })
  .strict();
