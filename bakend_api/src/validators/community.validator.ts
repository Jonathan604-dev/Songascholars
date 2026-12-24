import { z } from "zod";

const rating = z.number().int().min(1).max(5);

export const classFeedbackBodySchema = z
  .object({
    rating,
    wentWell: z.string().trim().max(2000).default(""),
    couldImprove: z.string().trim().max(2000).default(""),
    anonymous: z.boolean().default(false),
  })
  .strict();

export const postBodySchema = z.object({ body: z.string().trim().min(2).max(2000) }).strict();

export const reviewBodySchema = z
  .object({ rating, comment: z.string().trim().max(1000).default("") })
  .strict();

export const hideReviewBodySchema = z
  .object({
    courseId: z.string().uuid(),
    participantId: z.string().uuid(),
    hidden: z.boolean(),
  })
  .strict();
