import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { setRbacDeps } from "../src/middlewares/rbac.middleware.js";
import { setLearningServiceDeps } from "../src/services/learning.service.js";
import {
  setRealtimeObserver,
  type RealtimeEmittedEvent,
} from "../src/services/realtime.service.js";
import { SOCKET_EVENTS } from "../src/sockets/events.js";
import type { RoleKey } from "../src/types/index.js";
import { signAccessToken } from "../src/utils/jwt.js";

describe("Phase 7: Cohort Learning Delivery, Anti-IDOR & Anonymous Feedback", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  let server: http.Server | null = null;
  let baseUrl = "";

  const programId = crypto.randomUUID();
  const cohortA = crypto.randomUUID();
  const cohortB = crypto.randomUUID();
  const sessionA = crypto.randomUUID();
  const pastAssignmentA = crypto.randomUUID();
  const certA = crypto.randomUUID();

  const users = new Map<
    string,
    { id: string; email: string; role: RoleKey; sessionId: string; assignedPrograms: string[] }
  >();
  const enrollments = new Map<string, { participant_id: string; cohort_id: string; progress_percent: number }>();
  const cohortMentors = new Set<string>();
  const attendanceRecords: Array<{ session_id: string; participant_id: string; status: string }> = [];
  const submissions = new Map<string, { id: string; assignment_id: string; participant_id: string; status: string; score: number | null }>();
  const feedbacks: Array<{
    id: string;
    participant_id: string;
    participant_name: string;
    participant_email: string;
    cohort_id: string;
    session_id: string;
    rating: number;
    went_well: string;
    could_improve: string;
    anonymous: boolean;
    created_at: string;
  }> = [];
  const directMessages = new Map<string, { id: string; sender_id: string; recipient_id: string; read_at: string | null }>();
  const emittedEvents: RealtimeEmittedEvent[] = [];

  function createUser(email: string, role: RoleKey, assignedPrograms: string[] = []) {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    users.set(id, { id, email, role, sessionId, assignedPrograms });
    const token = signAccessToken({ sub: id, role, sid: sessionId });
    return { id, email, role, token };
  }

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase7-test-jwt-access-secret-minimum-32-chars";
    users.clear();
    enrollments.clear();
    cohortMentors.clear();
    attendanceRecords.length = 0;
    submissions.clear();
    feedbacks.length = 0;
    directMessages.clear();
    emittedEvents.length = 0;

    setRealtimeObserver((evt) => emittedEvents.push(evt));

    const query = async <T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: readonly unknown[] = []
    ): Promise<QueryResult<T>> => {
      const sql = text.replace(/\s+/g, " ").trim();
      const ok = <R extends QueryResultRow>(rows: R[] = []): QueryResult<R> => ({
        rows,
        command: "SELECT",
        rowCount: rows.length,
        oid: 0,
        fields: [],
      });

      if (sql.includes("FROM user_sessions s INNER JOIN users u")) {
        const u = users.get(String(params[1]));
        if (!u || u.sessionId !== params[0]) return ok() as unknown as QueryResult<T>;
        return ok([
          {
            session_id: u.sessionId,
            user_id: u.id,
            email: u.email,
            role: u.role,
            status: "active",
            revoked_at: null,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT program_id FROM program_staff_assignments")) {
        const u = users.get(String(params[0]));
        return ok((u?.assignedPrograms ?? []).map((pid) => ({ program_id: pid }))) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM enrollments WHERE participant_id = $1 AND cohort_id = $2")) {
        const key = `${params[0]}::${params[1]}`;
        const enr = enrollments.get(key);
        return ok(enr ? [{ id: key, status: "active", progress_percent: enr.progress_percent }] : []) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM cohort_mentors WHERE cohort_id = $1 AND mentor_id = $2")) {
        const has = cohortMentors.has(`${params[0]}::${params[1]}`);
        return ok(has ? [{ cohort_id: params[0] }] : []) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT a.program_id FROM cohorts c INNER JOIN program_activities a")) {
        return ok([{ program_id: programId }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT id, cohort_id FROM training_sessions WHERE id = $1")) {
        if (params[0] === sessionA) {
          return ok([{ id: sessionA, cohort_id: cohortA }]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO attendance_records")) {
        attendanceRecords.push({
          session_id: String(params[0]),
          participant_id: String(params[1]),
          status: String(params[2]),
        });
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM attendance_records ar INNER JOIN training_sessions ts")) {
        const mine = attendanceRecords.filter((r) => r.participant_id === params[0]);
        const presentCount = mine.filter((r) => ["present", "late", "excused"].includes(r.status)).length;
        return ok([{ present_count: presentCount, total_count: mine.length }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT COUNT(*)::int AS count FROM learning_materials")) {
        return ok([{ count: 0 }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM material_completions mc")) {
        return ok([{ count: 0 }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE enrollments SET progress_percent = $1")) {
        const key = `${params[1]}::${params[2]}`;
        const enr = enrollments.get(key);
        if (enr) enr.progress_percent = Number(params[0]);
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT id, cohort_id, due_date") && sql.includes("FROM assignments WHERE id = $1")) {
        if (params[0] === pastAssignmentA) {
          return ok([
            {
              id: pastAssignmentA,
              cohort_id: cohortA,
              due_date: new Date(Date.now() - 86_400_000).toISOString(), // yesterday -> late
              late_policy: "allow_with_flag",
              max_attempts: 2,
            },
          ]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO submissions")) {
        const sub = {
          id: crypto.randomUUID(),
          assignment_id: String(params[0]),
          participant_id: String(params[1]),
          status: String(params[2]),
          score: null,
        };
        submissions.set(sub.id, sub);
        return ok([sub]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM submissions s INNER JOIN assignments a")) {
        const sub = submissions.get(String(params[0]));
        if (!sub) return ok() as unknown as QueryResult<T>;
        return ok([
          {
            id: sub.id,
            participant_id: sub.participant_id,
            cohort_id: cohortA,
            max_score: 100,
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE submissions SET score = $1")) {
        const sub = submissions.get(String(params[6]));
        if (sub) {
          sub.score = Number(params[0]);
          sub.status = "graded";
        }
        return ok(sub ? [sub] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT ts.cohort_id, ts.status::text AS status, (ts.status = 'completed'")) {
        return ok([
          { cohort_id: cohortA, status: "completed", over: true, attendance: "present" },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO session_feedback")) {
        const u = users.get(String(params[0]));
        const fb = {
          id: crypto.randomUUID(),
          participant_id: String(params[0]),
          participant_name: "Secret Participant Name",
          participant_email: u?.email ?? "secret@example.com",
          cohort_id: String(params[1]),
          session_id: String(params[2]),
          rating: Number(params[3]),
          went_well: String(params[4]),
          could_improve: String(params[5]),
          anonymous: Boolean(params[6]),
          created_at: new Date().toISOString(),
        };
        feedbacks.push(fb);
        return ok([fb]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM session_feedback sf")) {
        const rows = feedbacks.filter((f) => f.cohort_id === params[0]);
        return ok(rows) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT id, cohort_id, participant_id FROM certificates WHERE id = $1")) {
        if (params[0] === certA) {
          return ok([
            { id: certA, cohort_id: cohortA, participant_id: "part-1" },
          ]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE certificates SET status = 'issued'")) {
        return ok([
          {
            id: params[1],
            status: "issued",
            verification_code: params[0],
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql === "SELECT role::text AS role FROM users WHERE id = $1 AND status = 'active'") {
        return ok([{ role: "participant" }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO direct_messages")) {
        const dm = {
          id: crypto.randomUUID(),
          sender_id: String(params[0]),
          recipient_id: String(params[1]),
          read_at: null,
        };
        directMessages.set(dm.id, dm);
        return ok([dm]) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT id, recipient_id FROM direct_messages WHERE id = $1")) {
        const dm = directMessages.get(String(params[0]));
        return ok(dm ? [dm] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE direct_messages SET read_at = NOW()")) {
        const dm = directMessages.get(String(params[0]));
        if (dm) dm.read_at = new Date().toISOString();
        return ok(dm ? [dm] : []) as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const executor: QueryExecutor = { query };
    setAuthMiddlewareDeps({ query });
    setRbacDeps({ query });
    setLearningServiceDeps({
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    });

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase7-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setAuthMiddlewareDeps(null);
    setRbacDeps(null);
    setLearningServiceDeps(null);
    setRealtimeObserver(null);
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_ACCESS_SECRET;
    } else {
      process.env.JWT_ACCESS_SECRET = originalJwtSecret;
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      server = null;
    }
  });

  it("blocks cross-cohort IDOR access for both participants and mentors (403)", async () => {
    const participantA = createUser("partA@example.com", "participant");
    const mentorA = createUser("mentorA@songa.org", "mentor");

    enrollments.set(`${participantA.id}::${cohortA}`, {
      participant_id: participantA.id,
      cohort_id: cohortA,
      progress_percent: 0,
    });
    cohortMentors.add(`${cohortA}::${mentorA.id}`);

    // Participant enrolled in Cohort A CANNOT read Cohort B materials or progress -> 403
    const crossMaterials = await fetch(
      `${baseUrl}/api/v1/learning/materials?cohortId=${cohortB}`,
      { headers: { Authorization: `Bearer ${participantA.token}` } }
    );
    expect(crossMaterials.status).toBe(403);

    const crossProgress = await fetch(
      `${baseUrl}/api/v1/learning/cohorts/${cohortB}/progress`,
      { headers: { Authorization: `Bearer ${participantA.token}` } }
    );
    expect(crossProgress.status).toBe(403);

    // Mentor assigned to Cohort A CANNOT create session in Cohort B -> 403
    const crossSession = await fetch(`${baseUrl}/api/v1/learning/sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mentorA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cohortId: cohortB,
        title: "Unauthorized Session",
        date: "2026-12-22",
        startTime: "10:00",
        endTime: "12:00",
      }),
    });
    expect(crossSession.status).toBe(403);
  });

  it("strips participant identity when session feedback is marked anonymous=true", async () => {
    const participantA = createUser("secret.student@example.com", "participant");
    const mentorA = createUser("mentorA@songa.org", "mentor");

    enrollments.set(`${participantA.id}::${cohortA}`, {
      participant_id: participantA.id,
      cohort_id: cohortA,
      progress_percent: 0,
    });
    cohortMentors.add(`${cohortA}::${mentorA.id}`);

    // Participant submits anonymous feedback
    const submitFb = await fetch(`${baseUrl}/api/v1/learning/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${participantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cohortId: cohortA,
        sessionId: sessionA,
        rating: 5,
        wentWell: "Clear practical examples",
        couldImprove: "More Q&A time",
        anonymous: true,
      }),
    });
    expect(submitFb.status).toBe(201);

    // Mentor reads cohort feedback -> identity MUST be stripped!
    const readFb = await fetch(
      `${baseUrl}/api/v1/learning/feedback?cohortId=${cohortA}`,
      { headers: { Authorization: `Bearer ${mentorA.token}` } }
    );
    expect(readFb.status).toBe(200);
    const fbJson = (await readFb.json()) as {
      items: Array<{
        participantId: string | null;
        participantName: string;
        participantEmail: string | null;
        anonymous: boolean;
      }>;
    };
    expect(fbJson.items).toHaveLength(1);
    expect(fbJson.items[0]?.anonymous).toBe(true);
    expect(fbJson.items[0]?.participantId).toBeNull();
    expect(fbJson.items[0]?.participantName).toBe("Anonymous");
    expect(fbJson.items[0]?.participantEmail).toBeNull();
  });

  it("supports batch attendance progress recalculation, late assignment tagging, grading, certificate issuance & DM recipient check", async () => {
    const participantA = createUser("partA@example.com", "participant");
    const mentorA = createUser("mentorA@songa.org", "mentor");
    const manager = createUser("mgr@songa.org", "manager", [programId]);

    enrollments.set(`${participantA.id}::${cohortA}`, {
      participant_id: participantA.id,
      cohort_id: cohortA,
      progress_percent: 0,
    });
    cohortMentors.add(`${cohortA}::${mentorA.id}`);

    // 1. Batch attendance upsert recomputes progress_percent -> 100
    const batchRes = await fetch(
      `${baseUrl}/api/v1/learning/sessions/${sessionA}/attendance/batch`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${mentorA.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          records: [{ participantId: participantA.id, status: "present" }],
        }),
      }
    );
    expect(batchRes.status).toBe(200);
    expect(enrollments.get(`${participantA.id}::${cohortA}`)?.progress_percent).toBe(100);

    // 2. Submitting past-due assignment auto-tags status='late'
    const subRes = await fetch(
      `${baseUrl}/api/v1/learning/assignments/${pastAssignmentA}/submit`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${participantA.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ textResponse: "My leadership reflection essay" }),
      }
    );
    expect(subRes.status).toBe(201);
    const subJson = (await subRes.json()) as { id: string; status: string };
    expect(subJson.status).toBe("late");

    // 3. Grading rejects score > maxScore (422) and accepts valid score (200)
    const badGrade = await fetch(
      `${baseUrl}/api/v1/learning/submissions/${subJson.id}/grade`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${mentorA.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ score: 150, feedback: "Too high" }),
      }
    );
    expect(badGrade.status).toBe(422);

    const okGrade = await fetch(
      `${baseUrl}/api/v1/learning/submissions/${subJson.id}/grade`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${mentorA.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ score: 92, feedback: "Well structured reflection" }),
      }
    );
    expect(okGrade.status).toBe(200);

    // 4. Manager issues certificate with unique verification_code
    const issueCert = await fetch(
      `${baseUrl}/api/v1/learning/certificates/${certA}/issue`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${manager.token}` },
      }
    );
    expect(issueCert.status).toBe(200);
    const certJson = (await issueCert.json()) as { verification_code: string };
    expect(certJson.verification_code).toMatch(/^SONGA-CERT-\d{4}-[0-9A-F]{8}$/);

    // 5. Direct message recipient-only read check
    const dmRes = await fetch(`${baseUrl}/api/v1/learning/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mentorA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: participantA.id,
        subject: "Great job",
        body: "Keep up the strong progress in the cohort.",
      }),
    });
    expect(dmRes.status).toBe(201);
    const dmJson = (await dmRes.json()) as { id: string };

    // Sender cannot mark recipient's message as read -> 403
    const senderRead = await fetch(
      `${baseUrl}/api/v1/learning/messages/${dmJson.id}/read`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${mentorA.token}` },
      }
    );
    expect(senderRead.status).toBe(403);

    // Recipient marks message as read -> 200
    const recipRead = await fetch(
      `${baseUrl}/api/v1/learning/messages/${dmJson.id}/read`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${participantA.token}` },
      }
    );
    expect(recipRead.status).toBe(200);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.LEARNING_UPDATED)).toBe(true);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.NOTIFICATION_NEW)).toBe(true);
  });
});
