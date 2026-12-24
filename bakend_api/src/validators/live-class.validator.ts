import { z } from "zod";

export const seatsSchema = z.number().int().min(1).max(5000).nullable();

export const liveClassBodySchema = z
  .object({
    bookingOpen: z.boolean(),
    seats: seatsSchema,
    recordingUrl: z
      .string()
      .trim()
      .url()
      .max(500)
      .refine((v) => /^https?:\/\//i.test(v), "The recording link must start with https://")
      .nullable(),
  })
  .strict();
