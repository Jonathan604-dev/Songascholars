import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import "../src/middlewares/validate.middleware.js";
import {
  getMyGuardian,
  setApplicationsServiceDeps,
  updateApplicationDraft,
} from "../src/services/applications.service.js";
import { loginWithPassword, setAuthServiceDeps } from "../src/services/auth.service.js";
import { cacheService } from "../src/services/cache.service.js";
import { keepClassCourses } from "../src/services/course-rules.js";
import {
  lessonGroupName,
  setLearningServiceDeps,
  updateSession,
  upsertBatchAttendance,
} from "../src/services/learning.service.js";
import { classStart, dayText } from "../src/utils/dates.js";
import { hashPassword } from "../src/utils/password.js";

const sendVerificationEmail = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../src/services/mail.service.js", async (original) => ({
  ...(await original<object>()),
  sendVerificationEmail,
}));

type Ran = { sql: string; params: readonly unknown[] };

function database(answer: (sql: string, params: readonly unknown[]) => unknown[]) {
  const ran: Ran[] = [];
  const query = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = []
  ) => {
    const sql = text.replace(/\s+/g, " ").trim();
    ran.push({ sql, params });
    const rows = answer(sql, params);
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };
  return { ran, query, deps: { query, transaction: (fn: (tx: { query: typeof query }) => unknown) => fn({ query }) } };
}

const learner = { id: "u1", role: "applicant" } as never;
const admin = { id: "a1", role: "admin" } as never;

afterEach(() => {
  setApplicationsServiceDeps(null);
  setAuthServiceDeps(null);
  setLearningServiceDeps(null);
  cacheService.clear();
  vi.useRealTimers();
  sendVerificationEmail.mockClear();
});

describe("papers of an application", () => {
  const save = async (status: string, documentIds: string[] | undefined) => {
    const db = database((sql, params) => {
      if (sql.startsWith("SELECT id, applicant_id, status")) return [{ id: "app", applicant_id: "u1", status }];
      if (sql.startsWith("SELECT id FROM uploaded_documents")) return (params[0] as string[]).map((id) => ({ id }));
      return [{ id: "app" }];
    });
    setApplicationsServiceDeps(db.deps as never);
    await updateApplicationDraft(learner, "app", { documentIds });
    return db.ran.filter((r) => r.sql.includes("SET application_id = NULL"));
  };

  it("lets go of a paper that was taken off before sending", async () => {
    expect((await save("draft", ["keep"]))[0].params).toEqual(["app", "u1", ["keep"]]);
    expect((await save("draft", []))[0].params).toEqual(["app", "u1", []]);
  });

  it("keeps papers the team already saw, and papers that were not mentioned", async () => {
    expect(await save("information_required", ["keep"])).toEqual([]);
    expect(await save("draft", undefined)).toEqual([]);
  });
});

describe("the parent or guardian given at sign-up", () => {
  it("is offered to the learner who owns it, or nothing", async () => {
    let rows: unknown[] = [
      { guardian_name: "Rose", relationship: "Mother", guardian_phone: "+250700000000", consent_given: true },
    ];
    const db = database(() => rows);
    setApplicationsServiceDeps(db.deps as never);
    expect(await getMyGuardian(learner)).toEqual({
      guardianName: "Rose",
      relationship: "Mother",
      guardianPhone: "+250700000000",
      consentGiven: true,
    });
    expect(db.ran[0].params).toEqual(["u1"]);
    rows = [];
    expect(await getMyGuardian(learner)).toBeNull();
  });
});

describe("signing in before the email is confirmed", () => {
  const right = "Right-Pass-123!";
  let hash = "";
  beforeAll(async () => {
    hash = await hashPassword(right);
  });

  const signIn = async (password: string, status: string, linkSaved = true) => {
    const db = database((sql) => {
      if (sql.startsWith("SELECT * FROM users")) {
        return [{ id: "u1", email: "f@example.test", first_name: "F", status, password_hash: hash, failed_login_attempts: 0 }];
      }
      return sql.startsWith("INSERT INTO email_verification_tokens") && !linkSaved ? [] : [{ id: "t1" }];
    });
    setAuthServiceDeps(db.deps as never);
    return loginWithPassword({ email: "f@example.test", password }).then(
      () => "signed in",
      (err: Error) => err.message
    );
  };

  it("says what to do and sends a new link", async () => {
    expect(await signIn(right, "pending_verification")).toMatch(/confirm your email first/i);
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it("does not send link after link", async () => {
    expect(await signIn(right, "pending_verification", false)).toMatch(/confirm your email first/i);
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("tells nothing to someone with a wrong password, or about a closed account", async () => {
    expect(await signIn("Wrong-Pass-123!", "pending_verification")).toBe("Email or password is incorrect");
    expect(await signIn(right, "deactivated")).toBe("Email or password is incorrect");
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });
});

describe("attendance and the time of the class", () => {
  // 09:00 in Kigali is 07:00 UTC.
  const mark = async (now: string) => {
    vi.useRealTimers();
    vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
    const db = database((sql) =>
      sql.includes("date::text AS date, start_time FROM training_sessions")
        ? [{ date: "2027-01-10", start_time: "09:00" }]
        : sql.startsWith("SELECT id, cohort_id FROM training_sessions")
          ? [{ id: "s1", cohort_id: "c1" }]
          : []
    );
    setLearningServiceDeps(db.deps as never);
    return upsertBatchAttendance(admin, "s1", []).then(
      () => "ok",
      (err: Error) => err.message
    );
  };

  it("can be marked from one hour before the start", async () => {
    expect(await mark("2027-01-10T05:59:00Z")).toBe(
      "You can mark attendance from one hour before the class starts (10 Jan 2027, 09:00)."
    );
    expect(await mark("2027-01-10T06:01:00Z")).toBe("ok");
  });

  it("is cleared when the class moves to a later time, not when only the link changes", async () => {
    const move = async (patch: Record<string, unknown>) => {
      const row = { id: "s1", cohort_id: "c1", title: "Talk", date: "2030-01-01", start_time: "09:00", end_time: "10:00", status: "scheduled" };
      const db = database((sql) => (sql.includes("training_sessions") ? [{ ...row, to_come: true }] : []));
      setLearningServiceDeps(db.deps as never);
      await updateSession(admin, "s1", patch as never);
      return db.ran.some((r) => r.sql.startsWith("DELETE FROM attendance_records"));
    };
    expect(await move({ startTime: "14:00", endTime: "15:00" })).toBe(true);
    expect(await move({ meetingLink: "https://meet.test/b" })).toBe(false);
  });
});

describe("words and dates", () => {
  it("writes dates the way the website does, in Kigali time", () => {
    expect(dayText("2026-12-30")).toBe("30 Dec 2026");
    expect(new Date(classStart("2027-01-10", "09:00")).toISOString()).toBe("2027-01-10T07:00:00.000Z");
  });

  it("does not show lessons without a chapter as a second first chapter", () => {
    const chapters = [{ title: "Chapter 1: Finding your voice", cohort_id: "c1" }];
    const lesson = { module_name: "Chapter 1", cohort_id: "c1" };
    expect(lessonGroupName(lesson, chapters)).toBe("More lessons");
    expect(lessonGroupName(lesson, [])).toBe("Chapter 1");
    expect(lessonGroupName({ ...lesson, chapter_id: "x" }, chapters)).toBe("Chapter 1");
  });

  it("explains a wrong form in plain words", () => {
    const form = z.object({ name: z.string().min(2), email: z.string().email() });
    const said = form.safeParse({ name: "a", email: "x" });
    expect(said.success ? [] : said.error.issues.map((i) => i.message)).toEqual([
      "write at least 2 letters or numbers",
      "this is not a correct email address",
    ]);
  });
});

describe("saved answers and saved links", () => {
  it("does not keep an answer that was prepared while its data changed", () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T00:00:00Z"), toFake: ["Date"] });
    cacheService.invalidatePrefix("student:u1:");
    cacheService.set("student:u1:home", "old");
    cacheService.set("student:u2:home", "fine");
    expect(cacheService.get("student:u1:home")).toBeFalsy();
    expect(cacheService.get("student:u2:home")).toBe("fine");
    vi.setSystemTime(new Date("2027-01-01T00:00:06Z"));
    cacheService.set("student:u1:home", "new");
    expect(cacheService.get("student:u1:home")).toBe("new");
  });

  it("links older classes to their course only where no link was saved", async () => {
    const db = database(() => []);
    await keepClassCourses(db.query, "act1");
    expect(db.ran[0].params).toEqual(["act1"]);
    expect(db.ran[0].sql).toContain("c.opportunity_id IS NULL");
  });
});
