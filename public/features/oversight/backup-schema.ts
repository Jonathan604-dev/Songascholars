import { z } from "zod";
import type { DemoDatabase } from "@/lib/types/live-database";

export const demoBackupDatasetSchema = z.object({
  users: z.array(
    z.object({
      id: z.string().min(1),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email(),
      role: z.enum([
        "applicant",
        "participant",
        "mentor",
        "coordinator",
        "manager",
        "content_editor",
        "finance",
        "admin",
        "super_admin",
      ]),
      status: z.enum(["active", "pending_verification", "deactivated"]),
    }).passthrough()
  ),
  programs: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  activities: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  cohorts: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  opportunities: z.array(z.object({ id: z.string(), title: z.string() }).passthrough()),
  applications: z.array(z.object({ id: z.string(), reference: z.string() }).passthrough()),
  enrollments: z.array(z.any()),
  trainingSessions: z.array(z.any()),
  attendanceRecords: z.array(z.any()),
  learningMaterials: z.array(z.any()),
  assignments: z.array(z.any()),
  submissions: z.array(z.any()),
  certificates: z.array(z.any()),
  announcements: z.array(z.any()),
  assessments: z.array(z.any()),
  sessionFeedback: z.array(z.any()),
  directMessages: z.array(z.any()),
  evaluations: z.array(z.any()),
  events: z.array(z.any()),
  eventRegistrations: z.array(z.any()),
  articles: z.array(z.any()),
  testimonials: z.array(z.any()),
  mediaItems: z.array(z.any()),
  contactMessages: z.array(z.any()),
  newsletterSubscribers: z.array(z.any()),
  transactions: z.array(z.any()),
  budgets: z.array(z.any()),
  products: z.array(z.any()),
  sales: z.array(z.any()),
  notifications: z.array(z.any()),
  auditLogs: z.array(z.any()),
  publicContent: z.object({
    hero: z.object({ headline: z.string() }).passthrough(),
    vision: z.string(),
    mission: z.string(),
  }).passthrough(),
  permissionMatrix: z.record(z.string(), z.any()),
  platformSettings: z.object({
    coordinatorsCanApproveApplications: z.boolean(),
    organizationContactEmail: z.string(),
    defaultPageSize: z.number(),
    applicationReminderDays: z.number(),
    passwordMinLength: z.number(),
    sessionLengthDays: z.number(),
    lockoutAttempts: z.number(),
  }),
  notifyWaitlist: z.array(z.any()),
});

export function parseAndValidateBackupJson(rawText: string): {
  ok: true;
  data: DemoDatabase;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "File does not contain valid JSON syntax." };
  }

  const candidate =
    parsed &&
    typeof parsed === "object" &&
    "db" in (parsed as Record<string, unknown>)
      ? (parsed as { db: unknown }).db
      : parsed;

  const result = demoBackupDatasetSchema.safeParse(candidate);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return {
      ok: false,
      error: `Schema validation failed at ${firstIssue?.path.join(".") || "root"}: ${firstIssue?.message ?? "invalid dataset"}`,
    };
  }

  // Ensure at least one active super_admin remains so caller isn't locked out
  const hasSuperAdmin = result.data.users.some(
    (u) => u.role === "super_admin" && u.status === "active"
  );
  if (!hasSuperAdmin) {
    return {
      ok: false,
      error:
        "Safety block: Imported dataset must include at least one active Super Administrator.",
    };
  }

  return { ok: true, data: result.data as unknown as DemoDatabase };
}
