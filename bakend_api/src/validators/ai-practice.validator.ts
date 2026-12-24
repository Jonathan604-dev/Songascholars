import { z } from "zod";
import { uuidSchema } from "./common.validator.js";

const messageSchema = z.string().trim().min(1).max(1500);

export const startPracticeBodySchema = z.object({ scenarioId: uuidSchema }).strict();
export const aiMessageBodySchema = z.object({ message: messageSchema }).strict();
export const lessonHelperBodySchema = z
  .object({
    cohortId: uuidSchema,
    lessonId: uuidSchema,
    conversationId: uuidSchema.optional(),
    message: messageSchema,
  })
  .strict();

export const aiSettingsBodySchema = z
  .object({
    enabled: z.boolean(),
    allowMinors: z.boolean(),
    dailyLimit: z.number().int().min(1).max(500),
    monthlyLimit: z.number().int().min(1).max(1_000_000),
  })
  .strict();

export const scenarioBodySchema = z
  .object({
    programId: uuidSchema,
    title: z.string().trim().min(3).max(200),
    situation: z.string().trim().min(10).max(2000),
    aiRole: z.string().trim().min(5).max(1000),
    openingLine: z.string().trim().min(2).max(500),
    criteria: z.array(z.string().trim().min(3).max(200)).min(1).max(8),
    status: z.enum(["draft", "published"]),
  })
  .strict();
