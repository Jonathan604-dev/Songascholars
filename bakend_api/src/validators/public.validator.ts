// Phase 5: Strict Zod schemas for public read filters and public write submissions.
import { z } from "zod";

export const publicOpportunitiesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
    program: z.string().trim().max(120).optional(),
    status: z.enum(["open", "closing_soon", "closed", "coming_soon"]).optional(),
    category: z.string().trim().max(80).optional(),
    search: z.string().trim().max(200).optional(),
  })
  .strict();

export const publicEventsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
    status: z.enum(["upcoming", "past"]).optional(),
    category: z.string().trim().max(80).optional(),
  })
  .strict();

export const publicNewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
    category: z.string().trim().max(80).optional(),
  })
  .strict();

export const newsletterSubscribeBodySchema = z
  .object({
    email: z.string().trim().email().max(255),
    consent: z.literal(true, {
      errorMap: () => ({ message: "Explicit opt-in consent is required" }),
    }),
  })
  .strict();

export const newsletterUnsubscribeBodySchema = z
  .object({ token: z.string().trim().min(10).max(200) })
  .strict();

export const contactSubmitBodySchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(7).max(40).optional().or(z.literal("")),
    subject: z.string().trim().min(3).max(240),
    message: z.string().trim().min(10).max(4000),
    topic: z
      .enum([
        "General",
        "Programs",
        "Partnership",
        "Volunteering",
        "Media",
        "Stories",
        "Scrunchies Order",
      ])
      .default("General"),
  })
  .strict();

export const eventRsvpBodySchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(7).max(40).optional().or(z.literal("")),
  })
  .strict();

export const notifyMeBodySchema = z
  .object({
    email: z.string().trim().email().max(255),
  })
  .strict();
