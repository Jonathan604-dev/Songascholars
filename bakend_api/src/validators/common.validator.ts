// Phase 2: Shared pagination, search, sorting & ID Zod schemas (strict anti-mass-assignment).
import { z } from "zod";

export const uuidSchema = z.string().uuid("Must be a valid UUID");

export const uuidParamSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const slugParamSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug format"),
  })
  .strict();

export const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(200).optional(),
    sortBy: z.string().trim().max(64).optional(),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
