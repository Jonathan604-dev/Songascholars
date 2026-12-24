import { hashPassword, verifyPassword } from "../src/utils/password.js";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { setAuthMiddlewareDeps } from "../src/middlewares/auth.middleware.js";
import { setRbacDeps } from "../src/middlewares/rbac.middleware.js";
import {
  setApplicationsServiceDeps,
  type ApplicationStatus,
} from "../src/services/applications.service.js";
import {
  setRealtimeObserver,
  type RealtimeEmittedEvent,
} from "../src/services/realtime.service.js";
import { SOCKET_EVENTS } from "../src/sockets/events.js";
import type { RoleKey } from "../src/types/index.js";
import { signAccessToken } from "../src/utils/jwt.js";

interface MemUser {
  id: string;
  email: string;
  role: RoleKey;
  sessionId: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  bio: string | null;
  assignedPrograms: string[];
}

interface MemApp {
  id: string;
  reference: string;
  applicant_id: string;
  opportunity_id: string;
  program_id: string;
  status: ApplicationStatus;
  current_step: number;
  personal_info: Record<string, unknown>;
  education_info: Record<string, unknown>;
  motivation: Record<string, unknown>;
  experience_info: Record<string, unknown>;
  recommendation: string | null;
  declaration_accepted: boolean;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

// Argon2 hashing is deliberately slow; allow extra time when suites run in parallel.
vi.setConfig({ testTimeout: 20_000 });

describe("Phase 6: Applications Intake, Review Workflow, Safeguarding & Atomic Enrollment", () => {
  const originalJwtSecret = process.env.JWT_ACCESS_SECRET;
  let server: http.Server | null = null;
  let baseUrl = "";

  const programId = crypto.randomUUID();
  const opportunityId = crypto.randomUUID();
  const cohortId = crypto.randomUUID();
  const users = new Map<string, MemUser>();
  const applications = new Map<string, MemApp>();
  const reviewNotes: Array<{
    id: string;
    application_id: string;
    author_id: string;
    author_role: RoleKey;
    note: string;
    visible_to_applicant: boolean;
    created_at: string;
  }> = [];
  const enrollments: Array<{ id: string; participant_id: string; cohort_id: string; status: string }> = [];
  const ownedDocuments = new Map<string, { id: string; owner_id: string; application_id: string | null }>();
  const emittedEvents: RealtimeEmittedEvent[] = [];
  let coordinatorsCanApprove = false;
  let passwordHash = "";
  let revokedSessions: string[] = [];
  const otherSessionId = crypto.randomUUID();

  function createUser(
    email: string,
    role: RoleKey,
    dob: string | null = "2002-05-10",
    assignedPrograms: string[] = []
  ) {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    users.set(id, {
      id,
      email,
      role,
      sessionId,
      first_name: "Test",
      last_name: role,
      date_of_birth: dob,
      bio: null,
      assignedPrograms,
    });
    const token = signAccessToken({ sub: id, role, sid: sessionId });
    return { id, email, role, token };
  }

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = "phase6-test-jwt-access-secret-minimum-32-chars";
    users.clear();
    applications.clear();
    reviewNotes.length = 0;
    enrollments.length = 0;
    ownedDocuments.clear();
    emittedEvents.length = 0;
    coordinatorsCanApprove = false;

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

      if (sql.startsWith("SELECT id, password_hash FROM users WHERE id = $1")) {
        return ok([{ id: params[0], password_hash: passwordHash }]) as unknown as QueryResult<T>;
      }
      if (sql.startsWith("UPDATE users SET password_hash = $1")) {
        passwordHash = String(params[0]);
        return ok() as unknown as QueryResult<T>;
      }
      if (sql.startsWith("UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND id <> $2")) {
        const own = users.get(String(params[0]))!.sessionId;
        revokedSessions = [own, otherSessionId].filter((id) => id !== params[1]);
        return ok() as unknown as QueryResult<T>;
      }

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
        return ok(
          (u?.assignedPrograms ?? []).map((pid) => ({ program_id: pid }))
        ) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT role, module, actions, scope FROM role_permissions")) {
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM opportunities WHERE id = $1")) {
        if (params[0] === opportunityId) {
          return ok([
            {
              id: opportunityId,
              program_id: programId,
              status: "open",
              age_min: 15,
              age_max: 35,
            },
          ]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT date_of_birth FROM users WHERE id = $1")) {
        const u = users.get(String(params[0]));
        return ok(u ? [{ date_of_birth: u.date_of_birth }] : []) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM applications WHERE applicant_id = $1 AND opportunity_id = $2")) {
        const dup = Array.from(applications.values()).find(
          (a) =>
            a.applicant_id === params[0] &&
            a.opportunity_id === params[1] &&
            a.status !== "withdrawn" &&
            a.status !== "rejected"
        );
        return ok(dup ? [{ id: dup.id }] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO applications")) {
        const app: MemApp = {
          id: crypto.randomUUID(),
          reference: String(params[0]),
          applicant_id: String(params[1]),
          opportunity_id: String(params[2]),
          program_id: String(params[3]),
          status: "draft",
          current_step: 1,
          personal_info: {},
          education_info: {},
          motivation: {},
          experience_info: {},
          recommendation: null,
          declaration_accepted: false,
          submitted_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        applications.set(app.id, app);
        return ok([app]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT") && sql.includes("FROM applications WHERE id = $1")) {
        const app = applications.get(String(params[0]));
        return ok(app ? [app] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("SELECT id FROM uploaded_documents WHERE id = ANY")) {
        const ids = (params[0] as string[]) ?? [];
        const ownerId = String(params[1]);
        const matched = ids.filter((id) => ownedDocuments.get(id)?.owner_id === ownerId);
        return ok(matched.map((id) => ({ id }))) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE applications SET current_step = COALESCE")) {
        const app = applications.get(String(params[6]));
        if (app) {
          if (params[0] !== null) app.current_step = Number(params[0]);
          if (params[1] !== null) app.personal_info = JSON.parse(String(params[1]));
          if (params[2] !== null) app.education_info = JSON.parse(String(params[2]));
          if (params[3] !== null) app.motivation = JSON.parse(String(params[3]));
          if (params[4] !== null) app.experience_info = JSON.parse(String(params[4]));
          if (params[5] !== null) app.declaration_accepted = Boolean(params[5]);
        }
        return ok(app ? [app] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE applications SET status = 'submitted'")) {
        const app = applications.get(String(params[0]));
        if (app) {
          app.status = "submitted";
          app.declaration_accepted = true;
          app.submitted_at = new Date().toISOString();
        }
        return ok(app ? [app] : []) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE applications SET recommendation = $1")) {
        const app = applications.get(String(params[2]));
        if (app) {
          app.recommendation = String(params[0]);
          app.status = String(params[1]) as ApplicationStatus;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE applications SET status = $1, updated_at = NOW()")) {
        const app = applications.get(String(params[1]));
        if (app) app.status = String(params[0]) as ApplicationStatus;
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE applications SET status = 'enrolled'")) {
        const app = applications.get(String(params[0]));
        if (app) app.status = "enrolled";
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO application_review_notes")) {
        const note = {
          id: crypto.randomUUID(),
          application_id: String(params[0]),
          author_id: String(params[1]),
          author_role: String(params[2]) as RoleKey,
          note: String(params[3]),
          visible_to_applicant: Boolean(params[4] ?? false),
          created_at: new Date().toISOString(),
        };
        reviewNotes.push(note);
        return ok([note]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM application_review_notes WHERE application_id = $1")) {
        const onlyVisible = sql.includes("visible_to_applicant = TRUE");
        const matched = reviewNotes.filter(
          (n) =>
            n.application_id === params[0] &&
            (!onlyVisible || n.visible_to_applicant === true)
        );
        return ok(matched) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM platform_settings WHERE id = 'default'")) {
        return ok([
          { coordinators_can_approve_applications: coordinatorsCanApprove },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FOR UPDATE OF c")) {
        if (params[0] === cohortId) {
          return ok([{ id: cohortId, capacity: 25, program_id: programId }]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT COUNT(*)::int AS count FROM enrollments")) {
        return ok([{ count: enrollments.length }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO enrollments")) {
        const enr = {
          id: crypto.randomUUID(),
          participant_id: String(params[0]),
          cohort_id: String(params[1]),
          status: "active",
        };
        enrollments.push(enr);
        return ok([{ id: enr.id }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE users SET role = 'participant'")) {
        const u = users.get(String(params[0]));
        if (u && u.role === "applicant") {
          u.role = "participant";
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.startsWith("UPDATE users SET first_name = COALESCE")) {
        const u = users.get(String(params[8]));
        if (u && params[6] !== null) {
          u.bio = String(params[6]);
        }
        return ok(u ? [u] : []) as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const executor: QueryExecutor = { query };
    setAuthMiddlewareDeps({ query });
    setRbacDeps({ query });
    setApplicationsServiceDeps({
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    });

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase6-test-cookie-secret-minimum-32-chars",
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
    setApplicationsServiceDeps(null);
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

  it("enforces IDOR blocking, minor guardian consent, internal note stripping, coordinator approval flag, and atomic enrollment promotion", async () => {
    // Minor applicant (aged 16)
    const applicantA = createUser("minor@example.com", "applicant", "2010-04-01");
    const applicantB = createUser("other@example.com", "applicant", "2002-01-01");
    const coordinator = createUser("coord@songa.org", "coordinator", "1995-01-01", [programId]);
    const manager = createUser("mgr@songa.org", "manager", "1990-01-01", [programId]);

    const otherDocId = crypto.randomUUID();
    ownedDocuments.set(otherDocId, { id: otherDocId, owner_id: applicantB.id, application_id: null });

    // 1. Applicant A creates a draft
    const createRes = await fetch(`${baseUrl}/api/v1/applications`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ opportunityId }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; reference: string; status: string };
    expect(created.reference).toMatch(/^APP-\d{4}-[0-9A-F]{4}$/);
    expect(created.status).toBe("draft");

    // 2. Applicant B cannot view Applicant A's draft (IDOR -> 403)
    const idorView = await fetch(`${baseUrl}/api/v1/applications/${created.id}`, {
      headers: { Authorization: `Bearer ${applicantB.token}` },
    });
    expect(idorView.status).toBe(403);

    // 3. Applicant A cannot attach Applicant B's document (403)
    const badDocAttach = await fetch(`${baseUrl}/api/v1/applications/${created.id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ documentIds: [otherDocId] }),
    });
    expect(badDocAttach.status).toBe(403);

    // 4. Minor submit WITHOUT guardian consent -> 422
    const minorBlocked = await fetch(`${baseUrl}/api/v1/applications/${created.id}/submit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ declarationAccepted: true }),
    });
    expect(minorBlocked.status).toBe(422);

    // 5. Save guardian consent & submit -> 200
    await fetch(`${baseUrl}/api/v1/applications/${created.id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalInfo: {
          dateOfBirth: "2010-04-01",
          guardian: {
            guardianName: "Jean Bosco",
            relationship: "Father",
            guardianPhone: "+250788000111",
            consentGiven: true,
          },
        },
      }),
    });

    const submitOk = await fetch(`${baseUrl}/api/v1/applications/${created.id}/submit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${applicantA.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ declarationAccepted: true }),
    });
    expect(submitOk.status).toBe(200);

    // 6. Coordinator adds internal note (visibleToApplicant=false) + applicant-visible note
    await fetch(`${baseUrl}/api/v1/applications/${created.id}/notes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${coordinator.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ note: "SECRET INTERNAL NOTE", visibleToApplicant: false }),
    });
    await fetch(`${baseUrl}/api/v1/applications/${created.id}/notes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${coordinator.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ note: "PUBLIC APPLICANT FEEDBACK", visibleToApplicant: true }),
    });

    // Applicant A MUST NOT see SECRET INTERNAL NOTE
    const appView = await fetch(`${baseUrl}/api/v1/applications/${created.id}`, {
      headers: { Authorization: `Bearer ${applicantA.token}` },
    });
    expect(appView.status).toBe(200);
    const appViewJson = (await appView.json()) as {
      reviewNotes: Array<{ note: string }>;
      recommendation?: string;
    };
    expect(appViewJson.reviewNotes).toHaveLength(1);
    expect(appViewJson.reviewNotes[0]?.note).toBe("PUBLIC APPLICANT FEEDBACK");
    expect(appViewJson.recommendation).toBeUndefined();

    // 7. Coordinator decision blocked when coordinators_can_approve_applications = false -> 403
    const coordDecision = await fetch(`${baseUrl}/api/v1/applications/${created.id}/decision`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${coordinator.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "accepted" }),
    });
    expect(coordDecision.status).toBe(403);

    // 8. Cannot enroll a 'submitted' application (invalid transition -> 422)
    const prematureEnroll = await fetch(`${baseUrl}/api/v1/applications/${created.id}/enroll`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${manager.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cohortId }),
    });
    expect(prematureEnroll.status).toBe(422);

    // 9. Manager accepts application -> 200, then enrolls -> 201 + promotes applicant -> participant!
    const mgrAccept = await fetch(`${baseUrl}/api/v1/applications/${created.id}/decision`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${manager.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "accepted", note: "Strong leadership potential" }),
    });
    expect(mgrAccept.status).toBe(200);

    const enrollOk = await fetch(`${baseUrl}/api/v1/applications/${created.id}/enroll`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${manager.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cohortId }),
    });
    expect(enrollOk.status).toBe(201);
    expect(enrollments).toHaveLength(1);
    expect(users.get(applicantA.id)?.role).toBe("participant");
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.APPLICATION_UPDATED)).toBe(true);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.LEARNING_UPDATED)).toBe(true);
  });

  it("forbids changing role/email on /users/me/profile while allowing bio update", async () => {
    const applicant = createUser("profile@example.com", "applicant");

    const badPatch = await fetch(`${baseUrl}/api/v1/users/me/profile`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${applicant.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bio: "Hello", role: "super_admin" }),
    });
    expect(badPatch.status).toBe(422);

    const okPatch = await fetch(`${baseUrl}/api/v1/users/me/profile`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${applicant.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bio: "Aspiring young leader from Kigali" }),
    });
    expect(okPatch.status).toBe(200);
    expect(users.get(applicant.id)?.bio).toBe("Aspiring young leader from Kigali");
  });

  it("signs out other devices, but not the current one, when a user changes their password", async () => {
    passwordHash = await hashPassword("OldPassword123!");
    revokedSessions = [];
    const applicant = createUser("password@songa.org", "applicant");
    const change = (currentPassword: string) =>
      fetch(`${baseUrl}/api/v1/users/me/password`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${applicant.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ currentPassword, newPassword: "NewPassword456!" }),
      });

    expect((await change("WrongPassword123!")).status).toBe(401);
    expect(revokedSessions).toEqual([]);

    expect((await change("OldPassword123!")).status).toBe(200);
    expect(revokedSessions).toEqual([otherSessionId]);
    expect(await verifyPassword(passwordHash, "NewPassword456!")).toBe(true);
  });
});
