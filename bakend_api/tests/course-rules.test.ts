import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertCanSelfEnroll,
  assertSeatAvailable,
  effectiveMaxAttempts,
  isAccessExpired,
  lockedLessonIds,
  type EnrollableCourse,
} from "../src/services/course-rules.js";
import {
  attemptQuiz,
  createAnnouncement,
  createSession,
  enrollInCatalogCourse,
  listMaterials,
  listQuizzes,
  setLearningServiceDeps,
  startQuizAttempt,
} from "../src/services/learning.service.js";
import type { AuthenticatedRequestUser } from "../src/types/index.js";
import { updateOpportunityBodySchema } from "../src/validators/operations.validator.js";

const learner = {
  id: "11111111-1111-4111-8111-111111111111",
  role: "applicant",
  assignedProgramIds: [],
} as unknown as AuthenticatedRequestUser;

interface Attempt {
  id: string;
  grading_status: string;
  elapsed_seconds: number;
  score: number;
}

type Handler = (sql: string, params: readonly unknown[]) => unknown[];

function useDb(handler: Handler) {
  const query = async <T extends QueryResultRow>(text: string, params: readonly unknown[] = []) =>
    ({ rows: handler(text.replace(/\s+/g, " ").trim(), params) }) as unknown as QueryResult<T>;
  setLearningServiceDeps({ query, transaction: (fn) => fn({ query }) });
}

function useQuiz(overrides: Record<string, unknown> = {}) {
  const attempts: Attempt[] = [];
  const quiz = {
    id: "quiz",
    cohort_id: "cohort",
    questions_json: [
      { id: "q1", type: "multiple_choice", prompt: "2+2", options: ["3", "4"], correctIndex: 1 },
    ],
    passing_score: 70,
    max_attempts: 2,
    time_limit_minutes: null,
    available_from: null,
    available_until: null,
    show_results_immediately: true,
    allow_answer_review: true,
    course_meta_json: null,
    ...overrides,
  };
  useDb((sql, params) => {
    if (sql.includes("FROM course_quizzes q")) return [quiz];
    if (sql.startsWith("SELECT id, created_at,")) return [{ id: "e" }];
    if (sql.startsWith("SELECT id, attempt_number")) return attempts;
    if (sql.startsWith("INSERT INTO quiz_attempts")) {
      const started = sql.includes("'{}'::jsonb");
      const row = {
        id: `a${attempts.length + 1}`,
        grading_status: String(started ? params[4] : params[5]),
        elapsed_seconds: 0,
        score: started ? 0 : Number(params[1]),
      };
      attempts.push(row);
      return [row];
    }
    if (sql.startsWith("UPDATE quiz_attempts")) {
      const row = attempts.find((a) => a.id === params[params.length - 1])!;
      row.grading_status = params.length === 1 ? "auto_graded" : String(params[5]);
      if (params.length > 1) row.score = Number(params[1]);
    }
    return [];
  });
  return attempts;
}

afterEach(() => setLearningServiceDeps(null));

describe("self-enrolment rules", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const course: EnrollableCourse = {
    status: "open",
    opens_at: "2026-01-01T00:00:00Z",
    deadline: "2026-12-01T00:00:00Z",
    age_min: 15,
    age_max: 35,
    gender_focus: "all",
    course_meta_json: {},
  };
  const person = { dateOfBirth: "2005-01-01", declaredGender: null };
  const check = (c: Partial<EnrollableCourse>, p = {}, confirm = false) => () =>
    assertCanSelfEnroll({ ...course, ...c }, { ...person, ...p }, confirm, now);

  it("accepts an eligible learner and rejects each broken rule", () => {
    expect(check({})).not.toThrow();
    expect(check({ status: "closed" })).toThrow(/not open/);
    expect(check({ opens_at: "2026-07-01T00:00:00Z" })).toThrow(/not opened/);
    expect(check({ deadline: "2026-05-01T00:00:00Z" })).toThrow(/deadline/);
    expect(check({ course_meta_json: { isFree: false, priceAmount: 5000 } })).toThrow(/paid/);
    expect(check({}, { dateOfBirth: "1970-01-01" })).toThrow(/aged 15 to 35/);
    expect(check({}, { dateOfBirth: null })).toThrow(/date of birth/);
  });

  it("asks for confirmation on courses for girls and young women", () => {
    const female = { gender_focus: "female" };
    expect(check(female)).toThrow(/confirm/);
    expect(check(female, {}, true)).not.toThrow();
    expect(check(female, { declaredGender: "Female" })).not.toThrow();
    expect(check(female, { declaredGender: "Male" }, true)).toThrow(/girls/);
  });

  it("uses the course seat limit before the cohort capacity", () => {
    expect(() => assertSeatAvailable({ maxLearners: 2 }, 50, 2)).toThrow(/full/);
    expect(() => assertSeatAvailable({ maxLearners: 80 }, 50, 60)).not.toThrow();
    expect(() => assertSeatAvailable({}, 50, 50)).toThrow(/full/);
  });

  it("creates a separate classroom when the course has none", async () => {
    const enrolledIn: unknown[] = [];
    let cohortParams: readonly unknown[] = [];
    useDb((sql, params) => {
      if (sql.includes("FOR UPDATE OF o")) {
        return [{ ...course, deadline: null, opens_at: null, id: "course", title: "T", activity_id: "act", program_name: "P" }];
      }
      if (sql.includes("FROM users u")) return [{ date_of_birth: "2005-01-01", declared_gender: null }];
      if (sql.startsWith("INSERT INTO cohorts")) {
        cohortParams = params;
        return [{ id: "new-cohort", name: "T" }];
      }
      if (sql.startsWith("INSERT INTO enrollments")) enrolledIn.push(params[0]);
      return [];
    });
    const res = await enrollInCatalogCourse(learner, "course");
    expect(res.cohortId).toBe("new-cohort");
    expect(cohortParams[4]).toBe("course");
    expect(enrolledIn).toEqual(["new-cohort"]);
  });
});

describe("quiz rules", () => {
  it("hides correct answers until no attempts remain", async () => {
    useQuiz();
    const first = await attemptQuiz(learner, "quiz", { q1: 0 });
    expect(first.review[0]).toMatchObject({ correct: false });
    expect(JSON.stringify(first)).not.toContain("correctIndex");
    const second = await attemptQuiz(learner, "quiz", { q1: 1 });
    expect(second.review[0]).toMatchObject({ correct: true, correctIndex: 1 });
    await expect(attemptQuiz(learner, "quiz", { q1: 1 })).rejects.toThrow(/Maximum attempts/);
  });

  it("applies the course retake setting", async () => {
    expect(effectiveMaxAttempts(3, { allowQuizRetakes: false })).toBe(1);
    useQuiz({ course_meta_json: { allowQuizRetakes: false } });
    await attemptQuiz(learner, "quiz", { q1: 0 });
    await expect(attemptQuiz(learner, "quiz", { q1: 1 })).rejects.toThrow(/Maximum attempts \(1\)/);
  });

  it("respects opening and closing dates", async () => {
    useQuiz({ available_from: "2999-01-01T00:00:00Z" });
    await expect(attemptQuiz(learner, "quiz", {})).rejects.toThrow(/not open yet/);
    useQuiz({ available_until: "2000-01-01T00:00:00Z" });
    await expect(startQuizAttempt(learner, "quiz")).rejects.toThrow(/closed/);
  });

  it("holds results back when they are not shown immediately", async () => {
    useQuiz({ show_results_immediately: false });
    const res = await attemptQuiz(learner, "quiz", { q1: 1 });
    expect(res).toMatchObject({ resultsReleased: false, score: 0, passed: false, review: [] });
  });

  it("enforces the time limit and does not restart the clock", async () => {
    const attempts = useQuiz({ time_limit_minutes: 10 });
    await expect(attemptQuiz(learner, "quiz", { q1: 1 })).rejects.toThrow(/start it/);

    const start = await startQuizAttempt(learner, "quiz");
    expect(start.secondsRemaining).toBe(600);
    expect(JSON.stringify(start)).not.toContain("correctIndex");
    attempts[0]!.elapsed_seconds = 240;
    expect((await startQuizAttempt(learner, "quiz")).secondsRemaining).toBe(360);
    expect(attempts).toHaveLength(1);
    expect((await attemptQuiz(learner, "quiz", { q1: 1 })).passed).toBe(true);

    await startQuizAttempt(learner, "quiz");
    attempts[1]!.elapsed_seconds = 700;
    await expect(attemptQuiz(learner, "quiz", { q1: 1 })).rejects.toThrow(/Time is up/);
    expect(attempts[1]).toMatchObject({ grading_status: "auto_graded", score: 0 });
    await expect(startQuizAttempt(learner, "quiz")).rejects.toThrow(/Maximum attempts/);
  });

  it("never lists answer keys to learners", async () => {
    await expect(listQuizzes(learner, "cohort")).rejects.toThrow(/staff only/);
  });
});

describe("course access and notifications", () => {
  const coordinator = {
    id: "22222222-2222-4222-8222-222222222222",
    role: "coordinator",
    assignedProgramIds: ["program-a"],
  } as unknown as AuthenticatedRequestUser;

  it("ends access after the course's access period", async () => {
    const now = new Date("2026-03-01T00:00:00Z");
    expect(isAccessExpired("2026-01-01", { accessDurationDays: 30 }, now)).toBe(true);
    expect(isAccessExpired("2026-01-01", { accessDurationDays: 90 }, now)).toBe(false);
    expect(isAccessExpired("2020-01-01", {}, now)).toBe(false);

    useDb((sql) =>
      sql.startsWith("SELECT id, created_at,")
        ? [{ id: "e", created_at: "2020-01-01", course_meta_json: { accessDurationDays: 30 } }]
        : []
    );
    await expect(listMaterials(learner, "cohort")).rejects.toThrow(/access to this course has ended/);
  });

  it("removes the content of locked lessons from learner responses", async () => {
    expect([...lockedLessonIds(["a", "b", "c", "d"], new Set(["a", "d"]))]).toEqual(["c"]);
    useDb((sql) => {
      if (sql.startsWith("SELECT id, created_at,")) return [{ id: "e" }];
      if (sql.includes("FROM course_chapters")) return [];
      if (sql.includes("FROM material_completions")) return [];
      if (sql.includes("FROM learning_materials")) {
        return ["l1", "l2"].map((id) => ({ id, title: id, url: `secret-${id}`, content_markdown: "text" }));
      }
      return [];
    });
    const rows = await listMaterials(learner, "cohort");
    expect(rows[0]).toMatchObject({ is_locked: false, url: "secret-l1" });
    expect(rows[1]).toMatchObject({ is_locked: true, url: null, content_markdown: null });
  });

  it("saves one notification per learner for a new session", async () => {
    const saved: Array<readonly unknown[]> = [];
    useDb((sql, params) => {
      if (sql.startsWith("SELECT a.program_id")) return [{ program_id: "program-a" }];
      if (sql.startsWith("SELECT participant_id AS id")) return [{ id: "s1" }, { id: "s2" }];
      if (sql.startsWith("INSERT INTO training_sessions")) return [{ id: "session" }];
      if (sql.startsWith("INSERT INTO notifications")) saved.push(params);
      return [];
    });
    await createSession(coordinator, {
      cohortId: "cohort",
      title: "Week 1",
      date: "2026-02-01",
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(saved).toHaveLength(1);
    expect(saved[0]![0]).toEqual(["s1", "s2"]);
    expect(saved[0]![4]).toBe("/applicant/sessions");
  });

  it("blocks announcements to another program", async () => {
    useDb(() => []);
    await expect(
      createAnnouncement(coordinator, {
        programId: "program-b",
        title: "Hello",
        body: "Hello all",
        audience: "all_participants",
      })
    ).rejects.toThrow(/not assigned/);
  });
});

it("accepts the completion rules the course editor sends", () => {
  const parsed = updateOpportunityBodySchema.safeParse({
    completionRules: {
      requireAllLessons: true,
      requireQuizzes: true,
      requireAssignments: true,
      requireModuleGate: true,
      minOverallScore: 70,
    },
  });
  expect(parsed.success).toBe(true);
});
