import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import {
  getEffectivePermissionsForRole,
  setRbacDeps,
} from "../src/middlewares/rbac.middleware.js";
import {
  requestAccountDeletion,
  setApplicationsServiceDeps,
} from "../src/services/applications.service.js";
import { setLearningServiceDeps, submitAssignment, updateSession } from "../src/services/learning.service.js";
import { updateOwnProfileBodySchema } from "../src/validators/applications.validator.js";

type Handler = (sql: string, params: readonly unknown[]) => unknown[];

function fakeQuery(handler: Handler) {
  return async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = []
  ) => {
    const rows = handler(text.replace(/\s+/g, " ").trim(), params);
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };
}

afterEach(() => {
  setLearningServiceDeps(null);
  setApplicationsServiceDeps(null);
});

describe("sending an assignment", () => {
  const learner = { id: "u1", role: "participant" } as Parameters<typeof submitAssignment>[0];

  function useAssignment(
    over: Record<string, unknown>,
    file?: Record<string, unknown>,
    sent?: Record<string, unknown>
  ) {
    const saved: unknown[][] = [];
    const query = fakeQuery((sql, params) => {
      if (sql.includes("FROM assignments WHERE id = $1")) {
        return [
          {
            id: "a1",
            cohort_id: "c1",
            due_date: new Date(Date.now() + 86_400_000),
            late_policy: "accept_late",
            max_attempts: 2,
            submission_format: "text_or_file",
            allowed_file_types: null,
            max_file_size_mb: null,
            ...over,
          },
        ];
      }
      if (sql.includes("FROM enrollments")) return [{ id: "e1", status: "active" }];
      if (sql.includes("FROM uploaded_documents")) return file ? [file] : [];
      if (sql.includes("FROM submissions")) return sent ? [sent] : [];
      if (sql.startsWith("INSERT INTO submissions")) {
        saved.push([...params]);
        return [{ id: "s1", status: params[2] }];
      }
      return [];
    });
    setLearningServiceDeps({ query, transaction: (fn) => fn({ query }) });
    return saved;
  }

  it("follows the format the teacher chose", async () => {
    useAssignment({ submission_format: "file_only" });
    await expect(submitAssignment(learner, "a1", { textResponse: "x" })).rejects.toThrow(/Attach a file/);
    useAssignment({ submission_format: "text_only" });
    await expect(submitAssignment(learner, "a1", { documentId: "d1" })).rejects.toThrow(/Write your answer/);
    useAssignment({});
    await expect(submitAssignment(learner, "a1", {})).rejects.toThrow(/Write your answer or attach/);
  });

  it("checks who owns the file, its type and its size", async () => {
    useAssignment({});
    await expect(submitAssignment(learner, "a1", { documentId: "d1" })).rejects.toThrow(/not belong/);
    useAssignment({ allowed_file_types: [".pdf"] }, { id: "d1", file_name: "a.png", size_bytes: 5 });
    await expect(submitAssignment(learner, "a1", { documentId: "d1" })).rejects.toThrow(/pdf/);
    useAssignment({ max_file_size_mb: 1 }, { id: "d1", file_name: "a.pdf", size_bytes: 2_000_000 });
    await expect(submitAssignment(learner, "a1", { documentId: "d1" })).rejects.toThrow(/1 MB/);
    const saved = useAssignment(
      { allowed_file_types: ["PDF"], max_file_size_mb: 1 },
      { id: "d1", file_name: "a.pdf", size_bytes: 500 }
    );
    await submitAssignment(learner, "a1", { documentId: "d1" });
    expect(saved).toHaveLength(1);
  });

  it("does not let graded work be replaced", async () => {
    const saved = useAssignment({}, undefined, { attempt_number: 1, status: "graded" });
    await expect(submitAssignment(learner, "a1", { textResponse: "x" })).rejects.toThrow(/already graded/);
    expect(saved).toHaveLength(0);
    useAssignment({}, undefined, { attempt_number: 1, status: "returned_for_revision" });
    await expect(submitAssignment(learner, "a1", { textResponse: "x" })).resolves.toBeTruthy();
  });
});

describe("changing a live class", () => {
  const admin = { id: "u9", role: "admin" } as Parameters<typeof updateSession>[0];
  const saved = { id: "s1", title: "Budget", status: "scheduled", start_time: "10:00", end_time: "11:00" };

  async function change(patch: Record<string, string>, after: Record<string, unknown>) {
    const sent: unknown[][] = [];
    const query = fakeQuery((sql, params) => {
      if (sql.includes("FROM training_sessions WHERE id")) {
        return [{ ...saved, cohort_id: "c1", date: "2030-01-01" }];
      }
      if (sql.startsWith("UPDATE training_sessions")) {
        return [{ ...saved, day: "2030-01-01", to_come: true, ...after }];
      }
      if (sql.includes("FROM enrollments")) return [{ id: "u1" }];
      if (sql.startsWith("INSERT INTO notifications")) sent.push([...params]);
      return [];
    });
    setLearningServiceDeps({ query, transaction: (fn) => fn({ query }) });
    const row = await updateSession(admin, "s1", patch);
    expect(row).not.toHaveProperty("to_come");
    return sent.map((p) => `${p[1]} | ${p[2]}`);
  }

  it("tells learners about a new time, but not about a new link or a past class", async () => {
    expect(await change({ startTime: "14:00", endTime: "15:00" }, { start_time: "14:00", end_time: "15:00" })).toEqual([
      "Class moved: Budget | New time: 2030-01-01, 14:00 to 15:00.",
    ]);
    expect(await change({ meetingLink: "https://meet.test/b" }, {})).toEqual([]);
    expect(await change({ startTime: "14:00", endTime: "15:00" }, { start_time: "14:00", to_come: false })).toEqual([]);
    expect(await change({ status: "cancelled" }, { status: "cancelled", to_come: false })).toEqual([
      "Class cancelled: Budget | This class will not take place.",
    ]);
  });
});

describe("a learner who already joined a course", () => {
  afterEach(() => setRbacDeps(null));

  it("can still apply for other courses, but not review applications", async () => {
    setRbacDeps({
      query: fakeQuery(() => [
        { role: "applicant", module: "applications", actions: ["view", "create", "edit"], scope: "own" },
        { role: "participant", module: "materials", actions: ["view"], scope: "own" },
      ]),
    });
    const rights = await getEffectivePermissionsForRole("participant");
    expect(rights.applications).toEqual({ actions: ["view", "create", "edit"], scope: "own" });
    expect((await getEffectivePermissionsForRole("mentor")).applications).toBeUndefined();
  });
});

describe("profile photo", () => {
  const photo = (avatarUrl: string) => updateOwnProfileBodySchema.safeParse({ avatarUrl }).success;

  it("accepts a small picture or none, and nothing else", () => {
    expect(photo("data:image/jpeg;base64,AAAA")).toBe(true);
    expect(photo("")).toBe(true);
    expect(photo("https://example.com/a.jpg")).toBe(false);
    expect(photo("data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(photo("data:text/html;base64,AAAA")).toBe(false);
    expect(photo(`data:image/png;base64,${"A".repeat(100_001)}`)).toBe(false);
  });
});

describe("asking to delete an account", () => {
  function useAccount(requestedAt: string | null) {
    const ran: string[] = [];
    const query = fakeQuery((sql) => {
      ran.push(sql);
      if (sql.startsWith("SELECT first_name"))
        return [{ first_name: "Aline", last_name: "U", email: "a@example.com", requested_at: requestedAt }];
      if (sql.startsWith("INSERT INTO audit_logs")) return [{ created_at: "2026-12-24T10:00:00Z" }];
      if (sql.includes("role IN ('admin', 'super_admin')"))
        return [
          { id: "adm", role: "admin" },
          { id: "sup", role: "super_admin" },
        ];
      return [];
    });
    setApplicationsServiceDeps({ query, transaction: (fn) => fn({ query }) });
    return ran;
  }

  it("records the request and tells the admins", async () => {
    const ran = useAccount(null);
    expect(await requestAccountDeletion("u1")).toEqual({
      requestedAt: "2026-12-24T10:00:00.000Z",
      alreadyRequested: false,
    });
    expect(ran.filter((s) => s.startsWith("INSERT INTO notifications"))).toHaveLength(2);
  });

  it("does not repeat a recent request", async () => {
    const ran = useAccount("2026-12-20T10:00:00Z");
    expect((await requestAccountDeletion("u1")).alreadyRequested).toBe(true);
    expect(ran.some((s) => s.startsWith("INSERT"))).toBe(false);
  });
});
