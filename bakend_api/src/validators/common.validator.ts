// Phase 2: Shared pagination, search, sorting & ID Zod schemas.
import { z } from "zod";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(200).optional(),
  sortBy: z.string().trim().max(64).optional(),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});
