import { z } from "zod";
import { uuidSchema } from "./common.validator.js";

const seconds = z.number().int().min(0).max(86_400);

export const videoPositionBodySchema = z
  .object({ positionSeconds: seconds, durationSeconds: seconds.default(0) })
  .strict();

const name = z.string().trim().min(1).max(120);

export const importStudentsBodySchema = z
  .object({
    students: z
      .array(
        z
          .object({
            firstName: name,
            lastName: name,
            email: z.string().trim().email().max(255),
            phone: z.string().trim().max(40).optional(),
            dateOfBirth: z.string().date(),
            guardianName: z.string().trim().max(200).optional(),
            guardianPhone: z.string().trim().max(40).optional(),
          })
          .strict()
      )
      .min(1)
      .max(200),
    cohortId: uuidSchema.optional(),
    guardiansAgreed: z.boolean().default(false),
    preview: z.boolean().default(false),
  })
  .strict();
