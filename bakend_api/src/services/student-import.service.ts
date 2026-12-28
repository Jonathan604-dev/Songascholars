// Adds many students at once from a list, and can place them in a class.
import crypto from "node:crypto";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, NotFoundError, ValidationError } from "../utils/errors.js";
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from "../utils/password.js";
import { calculateAgeYears } from "../validators/auth.validator.js";
import { getAdminDeps } from "./admin.service.js";
import { cacheService, invalidateUserSessionCache } from "./cache.service.js";
import { guardianConsentSql } from "./course-rules.js";
import { frontendUrl, isMailConfigured, sendWelcomeEmail } from "./mail.service.js";
import { realtimeService } from "./realtime.service.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import { logger } from "../utils/logger.js";

export interface StudentRow {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  dateOfBirth: string;
  guardianName?: string;
  guardianPhone?: string;
}

type Outcome = "new" | "existing" | "skipped";
export interface StudentResult {
  email: string;
  name: string;
  outcome: Outcome;
  enrolled: boolean;
  message: string;
  /** Lets a new student choose a password. Works once, for seven days. */
  setupLink?: string;
}

const LINK_DAYS = 7;

export async function importStudents(
  actor: AuthenticatedRequestUser,
  input: {
    students: StudentRow[];
    cohortId?: string;
    guardiansAgreed: boolean;
    preview: boolean;
  }
) {
  const { query, transaction } = getAdminDeps();
  const rows = input.students.map((s) => ({ ...s, email: s.email.trim().toLowerCase() }));

  let seats = Infinity;
  if (input.cohortId) {
    const cohort = await query<{ capacity: number; active: number }>(
      `SELECT c.capacity, (SELECT COUNT(*)::int FROM enrollments e
                           WHERE e.cohort_id = c.id AND e.status = 'active') AS active
       FROM cohorts c WHERE c.id = $1`,
      [input.cohortId]
    );
    const found = cohort.rows[0];
    if (!found) throw new NotFoundError("Class not found");
    seats = Math.max(0, Number(found.capacity) - Number(found.active));
  }

  const known = await query<{
    id: string;
    email: string;
    role: string;
    status: string;
    minor: boolean;
    consent: boolean;
    enrolled: boolean;
  }>(
    `SELECT u.id, u.email, u.role::text AS role, u.status::text AS status,
            COALESCE(u.date_of_birth > CURRENT_DATE - INTERVAL '18 years', FALSE) AS minor,
            ${guardianConsentSql("u.id")} AS consent,
            EXISTS (SELECT 1 FROM enrollments e WHERE e.participant_id = u.id
                      AND e.cohort_id = $2::uuid AND e.status <> 'withdrawn') AS enrolled
     FROM users u WHERE u.email = ANY($1::text[])`,
    [rows.map((r) => r.email), input.cohortId ?? null]
  );
  const byEmail = new Map(known.rows.map((u) => [u.email, u]));

  const seen = new Set<string>();
  const plan = rows.map((row) => {
    const name = `${row.firstName} ${row.lastName}`.trim();
    const skip = (message: string) => ({
      row,
      existing: undefined,
      enrol: false,
      result: { email: row.email, name, outcome: "skipped" as Outcome, enrolled: false, message },
    });
    if (seen.has(row.email)) return skip("This email is in the list twice.");
    seen.add(row.email);
    const existing = byEmail.get(row.email);
    let minorNeedsGuardian = false;
    if (existing) {
      if (existing.role !== "applicant" && existing.role !== "participant") {
        return skip("This email belongs to a staff account.");
      }
      if (existing.status !== "active") return skip("This account is not active.");
      if (existing.enrolled) return skip("Already in this class.");
      if (!input.cohortId) return skip("This student already has an account.");
      minorNeedsGuardian = existing.minor && !existing.consent;
    } else {
      const age = calculateAgeYears(row.dateOfBirth);
      if (Number.isNaN(age) || age < 15 || age > 35) {
        return skip("Students must be 15 to 35 years old.");
      }
      if (age < 18) {
        if (!row.guardianName || !row.guardianPhone) {
          return skip("Under 18: add the name and phone of a parent or guardian.");
        }
        if (!input.guardiansAgreed) {
          return skip("Under 18: confirm first that the parent or guardian agreed.");
        }
      }
    }
    if (minorNeedsGuardian) return skip("Under 18 and no parent or guardian has agreed yet.");
    if (input.cohortId && seats <= 0) return skip("The class is full.");
    if (input.cohortId) seats -= 1;
    return {
      row,
      existing,
      enrol: Boolean(input.cohortId),
      result: {
        email: row.email,
        name,
        outcome: (existing ? "existing" : "new") as Outcome,
        enrolled: Boolean(input.cohortId),
        message: existing ? "Has an account already." : "New account.",
      },
    };
  });

  if (input.preview) return { preview: true, results: plan.map((p) => p.result) };

  const todo = plan.filter((p) => p.result.outcome !== "skipped");
  if (todo.length === 0) throw new ValidationError("There is nobody in this list to add.");

  // Nobody knows this password. Each student chooses their own with the link.
  const unusablePassword = await hashPassword(crypto.randomBytes(32).toString("base64url"));
  const results: StudentResult[] = [];
  for (const item of plan) {
    if (item.result.outcome === "skipped") {
      results.push(item.result);
      continue;
    }
    try {
      const saved = await transaction(async (tx) => {
        let userId = item.existing?.id;
        let token: string | undefined;
        if (!userId) {
          const { row } = item;
          const created = await tx.query<{ id: string }>(
            `INSERT INTO users (first_name, last_name, email, phone, date_of_birth, role, status, password_hash)
             VALUES ($1, $2, $3, $4, $5, 'applicant', 'active', $6)
             ON CONFLICT (email) DO NOTHING RETURNING id`,
            [
              row.firstName,
              row.lastName,
              row.email,
              row.phone || null,
              row.dateOfBirth,
              unusablePassword,
            ]
          );
          userId = created.rows[0]?.id;
          if (!userId) throw new ConflictError("This email just got an account. Try again.");
          if (calculateAgeYears(row.dateOfBirth) < 18) {
            await tx.query(
              `INSERT INTO guardian_consents (user_id, guardian_name, relationship, guardian_phone, consent_given, consent_date)
               VALUES ($1, $2, 'Parent or guardian', $3, TRUE, NOW())`,
              [userId, row.guardianName, row.guardianPhone]
            );
          }
          token = generateOpaqueToken(32);
          await tx.query(
            `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
             VALUES ($1, $2, NOW() + INTERVAL '${LINK_DAYS} days')`,
            [userId, hashOpaqueToken(token)]
          );
        }
        if (item.enrol) {
          // Locking the class keeps the seat count correct when two people add students.
          const cohort = await tx.query<{ capacity: number }>(
            "SELECT capacity FROM cohorts WHERE id = $1 FOR UPDATE",
            [input.cohortId]
          );
          const active = await tx.query<{ count: number }>(
            "SELECT COUNT(*)::int AS count FROM enrollments WHERE cohort_id = $1 AND status = 'active'",
            [input.cohortId]
          );
          if (Number(active.rows[0]?.count ?? 0) >= Number(cohort.rows[0]?.capacity ?? 0)) {
            throw new ConflictError("The class is full.");
          }
          await tx.query(
            `INSERT INTO enrollments (participant_id, cohort_id, status, progress_percent)
             VALUES ($1, $2, 'active', 0)
             ON CONFLICT (participant_id, cohort_id) DO UPDATE SET status = 'active', updated_at = NOW()
             WHERE enrollments.status = 'withdrawn'`,
            [userId, input.cohortId]
          );
          await tx.query(
            "UPDATE users SET role = 'participant', updated_at = NOW() WHERE id = $1 AND role = 'applicant'",
            [userId]
          );
          await tx.query(
            `INSERT INTO notifications (user_id, title, body, category, link)
             VALUES ($1, 'You are in!', 'Your place is confirmed. Open My Courses to start learning.', 'Training', '/applicant/my-courses')`,
            [userId]
          );
        }
        return { userId, token };
      });
      invalidateUserSessionCache(saved.userId);
      cacheService.invalidatePrefix(`learning:student:${saved.userId}`);
      if (item.enrol && input.cohortId) realtimeService.joinCohortRoom(saved.userId, input.cohortId);
      results.push({
        ...item.result,
        ...(saved.token
          ? { setupLink: frontendUrl(`/reset-password?token=${encodeURIComponent(saved.token)}`) }
          : {}),
      });
    } catch (err) {
      const expected = err instanceof ConflictError;
      if (!expected) logger.error({ err }, "Could not add a student from a list");
      results.push({
        ...item.result,
        outcome: "skipped",
        enrolled: false,
        message: expected ? (err as Error).message : "Could not be saved. Try this student again.",
      });
    }
  }

  const added = results.filter((r) => r.outcome === "new");
  const enrolled = results.filter((r) => r.enrolled).length;
  await query(
    `INSERT INTO audit_logs (user_id, action, module, target_id, description, status)
     VALUES ($1, 'students_imported', 'users', $2, $3, 'success')`,
    [
      actor.id,
      input.cohortId ?? null,
      `Added ${added.length} students from a list and placed ${enrolled} in a class`,
    ]
  );
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: [
      "role:admin",
      "role:super_admin",
      "role:manager",
      "role:coordinator",
      ...(input.cohortId ? [`cohort:${input.cohortId}`] : []),
    ],
    entity: "learning",
    scope: "cohort",
    domainEvent: SOCKET_EVENTS.LEARNING_UPDATED,
  });

  const emailsSent = isMailConfigured();
  if (emailsSent) {
    void (async () => {
      for (const s of added) {
        if (s.setupLink) await sendWelcomeEmail({ to: s.email, name: s.name, url: s.setupLink });
      }
    })();
  }
  return { preview: false, emailsSent, results };
}
