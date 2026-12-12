// Phase 3: Strict Zod schemas for auth payloads (register, login, reset-password, guardian consent).
import { z } from "zod";

export const loginBodySchema = z
  .object({
    email: z.string().trim().email(),
    password: z.string().min(8),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();
