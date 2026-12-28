import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setAdminServiceDeps } from "../src/services/admin.service.js";
import { sendDueWorkReminders } from "../src/services/due-reminders.service.js";
import { setMailDeps, type MailMessage } from "../src/services/mail.service.js";
import { emailUsers } from "../src/services/notifications.service.js";
import {
  createOpportunity,
  setProgramsServiceDeps,
  updateOpportunity,
} from "../src/services/programs.service.js";
import { assertRequiredCoursesDone } from "../src/services/required-courses.js";
import { importStudents, type StudentRow } from "../src/services/student-import.service.js";
import { studyBadges, studyStreak } from "../src/services/study-habits.js";

type Handler = (sql: string, params: readonly unknown[]) => unknown[];
const fakeQuery =
  (handler: Handler) =>
  async <T extends QueryResultRow = QueryResultRow>(text: string, params: readonly unknown[] = []) => {
    const rows = handler(text.replace(/\s+/g, " ").trim(), params);
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };

const COURSE = "11111111-1111-4111-8111-111111111111";
const PROGRAM = "22222222-2222-4222-8222-222222222222";
const CLASS = "33333333-3333-4333-8333-333333333333";
const admin = { id: "admin", role: "admin", assignedProgramIds: [] } as unknown as Parameters<
  typeof createOpportunity
>[0];

afterEach(() => {
  setProgramsServiceDeps(null);
  setAdminServiceDeps(null);
  setMailDeps(null);
});

describe("a course cannot go live empty", () => {
  const create = async (status: string) => {
    let saved: readonly unknown[] = [];
    setProgramsServiceDeps({
      query: fakeQuery((sql, params) => {
        if (sql.startsWith("INSERT INTO opportunities")) saved = params;
        return [{ id: COURSE }];
      }),
    } as never);
    await createOpportunity(admin, "all", { programId: PROGRAM, title: "New", status });
    return { status: saved[18], publishStatus: saved[20] };
  };

  it("saves a new course as a draft, also for an administrator", async () => {
    expect(await create("open")).toEqual({ status: "draft", publishStatus: "draft" });
    expect(await create("closing_soon")).toEqual({ status: "draft", publishStatus: "draft" });
  });

  it("still lets an administrator announce a course as coming soon", async () => {
    expect(await create("coming_soon")).toEqual({
      status: "coming_soon",
      publishStatus: "published",
    });
  });

  const change = async (hasLesson: boolean, from: string, to: string) => {
    let updated = false;
    setProgramsServiceDeps({
      query: fakeQuery((sql) => {
        if (sql.startsWith("UPDATE opportunities")) updated = true;
        if (sql.includes("AS cover_image_url")) {
          return [{ id: COURSE, program_id: PROGRAM, title: "Course", description: "A clear course description" }];
        }
        if (sql.includes("AS enrolled_count")) return hasLesson ? [{ id: CLASS, name: "Class" }] : [];
        if (sql.includes("AS resource_count")) return [{ id: "l", title: "One", url: "https://a.b/c" }];
        if (sql.includes("FROM opportunities o WHERE o.id = $1")) {
          return [{ id: COURSE, program_id: PROGRAM, title: "Course", status: from, publish_status: "published" }];
        }
        return sql.startsWith("UPDATE opportunities") ? [{ id: COURSE }] : [];
      }),
    } as never);
    await updateOpportunity(admin, "all", COURSE, { status: to });
    return updated;
  };

  it("opens a course only when it has a class and a lesson", async () => {
    await expect(change(false, "coming_soon", "open")).rejects.toThrow(/Add a class/);
    expect(await change(true, "coming_soon", "open")).toBe(true);
  });

  it("does not stop edits to a course that is open already", async () => {
    expect(await change(false, "open", "open")).toBe(true);
  });
});

describe("required courses", () => {
  const meta = { requiredCourseIds: [COURSE] };
  it("names the course that must be finished first", async () => {
    const query = (done: boolean) => fakeQuery(() => [{ id: COURSE, title: "Basics", done }]);
    await expect(assertRequiredCoursesDone(query(false), "u", meta)).rejects.toThrow(/"Basics"/);
    await expect(assertRequiredCoursesDone(query(true), "u", meta)).resolves.toBeUndefined();
  });
});

describe("streaks and badges", () => {
  it("counts days in a row and keeps the streak until a whole day is missed", () => {
    const days = ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-05"];
    expect(studyStreak(days, "2026-03-05")).toEqual({ current: 1, longest: 3, learnedToday: true });
    expect(studyStreak(days, "2026-03-06").current).toBe(1);
    expect(studyStreak(days, "2026-03-07").current).toBe(0);
    expect(studyStreak([], "2026-03-07")).toEqual({ current: 0, longest: 0, learnedToday: false });
  });

  it("gives a badge once the goal is reached", () => {
    const badges = studyBadges(
      { days: [], lessonsDone: 10, quizzesPassed: 0, perfectQuizzes: 0, workHandedIn: 0, coursesFinished: 0 },
      2
    );
    expect(badges.filter((b) => b.earned).map((b) => b.key)).toEqual(["first-lesson", "ten-lessons"]);
  });
});

describe("adding many students", () => {
  const student = (email: string, extra: Partial<StudentRow> = {}): StudentRow => ({
    firstName: "Test",
    lastName: "Student",
    email,
    dateOfBirth: "2003-05-01",
    ...extra,
  });
  const minor = `${new Date().getUTCFullYear() - 16}-01-01`;
  const setUp = (capacity: number) => {
    const writes: string[] = [];
    const query = fakeQuery((sql) => {
      if (!sql.startsWith("SELECT")) writes.push(sql);
      if (sql.includes("AS active FROM cohorts")) return [{ capacity, active: 0 }];
      if (sql.startsWith("SELECT capacity")) return [{ capacity }];
      if (sql.includes("COUNT(*)")) return [{ count: 0 }];
      if (sql.includes("FROM users u WHERE u.email")) {
        return [
          { id: "s", email: "staff@test.local", role: "mentor", status: "active" },
          { id: "o", email: "old@test.local", role: "applicant", status: "active", minor: false },
        ];
      }
      return sql.startsWith("INSERT INTO users") ? [{ id: "n" }] : [];
    });
    setAdminServiceDeps({ query, transaction: (fn) => fn({ query } as never) });
    return writes;
  };
  const run = (students: StudentRow[], options = {}) =>
    importStudents(admin, { students, guardiansAgreed: false, preview: false, ...options });

  it("explains every student it cannot add, and writes nothing in the check", async () => {
    const writes = setUp(5);
    const { results } = await run(
      [
        student("a@test.local"),
        student("A@test.local "),
        student("staff@test.local"),
        student("old@test.local"),
        student("child@test.local", { dateOfBirth: minor }),
        student("child2@test.local", { dateOfBirth: minor, guardianName: "P", guardianPhone: "07" }),
        student("older@test.local", { dateOfBirth: "1960-01-01" }),
      ],
      { preview: true, cohortId: CLASS }
    );
    expect(results.map((r) => r.outcome)).toEqual([
      "new",
      "skipped",
      "skipped",
      "existing",
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(results[4]!.message).toMatch(/guardian/);
    expect(writes).toEqual([]);
  });

  it("stops at the number of seats in the class", async () => {
    setUp(1);
    const { results } = await run([student("a@test.local"), student("b@test.local")], {
      cohortId: CLASS,
    });
    expect(results.map((r) => r.enrolled)).toEqual([true, false]);
    expect(results[0]).toMatchObject({ setupLink: expect.stringContaining("/reset-password?token=") });
    expect(results[1]!.message).toBe("The class is full.");
  });
});

describe("alerts", () => {
  it("emails people who did not turn emails off, only when a mail server is set up", async () => {
    const sent: MailMessage[] = [];
    const query = vi.fn(fakeQuery(() => [{ email: "a@test.local", first_name: "A <b>" }]));
    const alert = { title: "Marked", body: "You scored 8 out of 10.", link: "/applicant/assignments" };
    setMailDeps({ isConfigured: () => false, send: async (m) => void sent.push(m) });
    emailUsers(query as never, ["u"], alert);
    expect(query).not.toHaveBeenCalled();
    setMailDeps({ isConfigured: () => true, send: async (m) => void sent.push(m) });
    emailUsers(query as never, ["u"], alert);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(query.mock.calls[0]![0]).toContain("email_digest_enabled");
    expect(sent[0]!.html).toContain("A &lt;b&gt;");
    expect(sent[0]!.text).toContain("/applicant/assignments");
  });

  it("tells students which work is due", async () => {
    const notices: (readonly unknown[])[] = [];
    const count = await sendDueWorkReminders(
      fakeQuery((sql, params) => {
        if (sql.startsWith("INSERT INTO notifications")) notices.push(params);
        return sql.startsWith("WITH due")
          ? [{ item_kind: "quiz", kind: "soon", title: "Quiz 1", due_label: "5 Mar, 17:00", recipients: ["u"] }]
          : [];
      })
    );
    expect(count).toBe(1);
    expect(notices[0]!.slice(0, 3)).toEqual([["u"], "Due soon: Quiz 1", "Finish this quiz by 5 Mar, 17:00 (Kigali time)."]);
  });
});
