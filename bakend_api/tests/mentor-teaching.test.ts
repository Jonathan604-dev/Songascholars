import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import {
  createAssignment,
  gradeSubmission,
  setLearningServiceDeps,
  submitAssignment,
  updateSession,
} from "../src/services/learning.service.js";
import {
  getPrivateDocumentDownloadUrl,
  setMediaServiceDeps,
} from "../src/services/media.service.js";
import {
  getMentorWorkspace,
  setMentorWorkspaceQuery,
} from "../src/services/mentor-workspace.service.js";
import type { AuthenticatedRequestUser } from "../src/types/index.js";

type Call = { sql: string; params: readonly unknown[] };

const mentor: AuthenticatedRequestUser = {
  id: "m1",
  role: "mentor",
  email: "mentor@example.test",
  assignedProgramIds: [],
  sessionId: "s1",
};
const learner = { ...mentor, id: "u1", role: "participant" } as AuthenticatedRequestUser;

function fake(handler: (sql: string, params: readonly unknown[]) => unknown[] | undefined) {
  const calls: Call[] = [];
  const query = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = []
  ) => {
    const sql = text.replace(/\s+/g, " ").trim();
    calls.push({ sql, params });
    const rows = handler(sql, params) ?? [];
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };
  return { calls, query };
}

function useLearning(handler: Parameters<typeof fake>[0]) {
  const { calls, query } = fake(handler);
  setLearningServiceDeps({ query, transaction: (fn) => fn({ query }) });
  return calls;
}

const alerts = (calls: Call[]) =>
  JSON.stringify(calls.filter((c) => c.sql.includes("INSERT INTO notifications")));

afterEach(() => {
  setLearningServiceDeps(null);
  setMediaServiceDeps(null);
  setMentorWorkspaceQuery(null);
});

describe("work sent back by a mentor", () => {
  function handIn(status: string) {
    return useLearning((sql) => {
      if (sql.includes("FROM assignments WHERE id = $1")) {
        return [
          {
            id: "a1",
            cohort_id: "c1",
            title: "Tell a story",
            due_date: new Date(Date.now() + 86_400_000),
            late_policy: "allow_with_flag",
            max_attempts: 2,
          },
        ];
      }
      if (sql.includes("FROM cohort_mentors")) return [{ id: "m1", mentor_id: "m1", user_id: "m1" }];
      if (sql.includes("FROM enrollments")) return [{ id: "e1", status: "active" }];
      if (sql.startsWith("SELECT attempt_number")) return [{ attempt_number: 2, status }];
      if (sql.startsWith("INSERT INTO submissions")) return [{ id: "s1", status: "submitted" }];
      return [];
    });
  }

  it("can be handed in again after the last try, and the mentor is told", async () => {
    const calls = handIn("returned_for_revision");
    await expect(submitAssignment(learner, "a1", { textResponse: "Better" })).resolves.toBeTruthy();
    expect(alerts(calls)).toContain("A learner sent changed work");
  });

  it("still stops learners who used all their tries", async () => {
    handIn("submitted");
    await expect(submitAssignment(learner, "a1", { textResponse: "More" })).rejects.toThrow(
      /Maximum submission attempts/
    );
  });

  it("keeps no score", async () => {
    const calls = useLearning((sql) => {
      if (sql.includes("FROM cohort_mentors")) return [{ cohort_id: "c1" }];
      if (sql.startsWith("SELECT") && sql.includes("FROM submissions s")) {
        return [{ id: "s1", cohort_id: "c1", participant_id: "u1", title: "Tell", max_score: 100 }];
      }
      if (sql.startsWith("UPDATE submissions")) return [{ id: "s1" }];
      return [];
    });
    await gradeSubmission(mentor, "s1", {
      score: 0,
      feedback: "Add the ending",
      status: "returned_for_revision",
    });
    expect(calls.find((c) => c.sql.startsWith("UPDATE submissions"))?.params[0]).toBeNull();
  });
});

describe("a new assignment", () => {
  it("tells the learners and works out their progress again", async () => {
    const calls = useLearning((sql) => {
      if (sql.includes("FROM cohort_mentors")) return [{ cohort_id: "c1" }];
      if (sql.includes("FROM enrollments")) return [{ id: "u1", participant_id: "u1" }];
      if (sql.startsWith("INSERT INTO assignments")) {
        return [{ id: "a1", cohort_id: "c1", title: "Greet", due_date: new Date(), max_score: 10 }];
      }
      return [];
    });
    await createAssignment(mentor, {
      cohortId: "c1",
      title: "Greet",
      description: "Greet three people",
      dueDate: "2030-01-01T10:00:00.000Z",
      maxScore: 10,
    } as Parameters<typeof createAssignment>[1]);
    expect(alerts(calls)).toContain("New assignment");
    expect(calls.some((c) => c.sql.startsWith("UPDATE enrollments"))).toBe(true);
  });
});

describe("marking a class as completed", () => {
  function useSession(date: string) {
    useLearning((sql) => {
      if (sql.includes("FROM cohort_mentors")) return [{ cohort_id: "c1" }];
      if (sql.includes("FROM training_sessions WHERE id = $1")) {
        return [{ id: "t1", cohort_id: "c1", title: "Talk", date, start_time: "09:00", end_time: "10:00" }];
      }
      if (sql.startsWith("UPDATE training_sessions")) return [{ id: "t1", title: "Talk", day: date }];
      return [];
    });
  }

  it("is refused before the class starts", async () => {
    useSession("2099-01-01");
    await expect(updateSession(mentor, "t1", { status: "completed" })).rejects.toThrow(
      /has not started yet/
    );
  });

  it("works once the class has started", async () => {
    useSession("2020-01-01");
    await expect(updateSession(mentor, "t1", { status: "completed" })).resolves.toBeTruthy();
  });
});

describe("files learners handed in", () => {
  it("stay closed to mentors of other classes", async () => {
    const { calls, query } = fake((sql) => {
      if (sql.startsWith("SELECT d.id")) {
        return [{ id: "d1", owner_id: "u1", s3_bucket: "b", s3_key: "k", file_name: "f.pdf" }];
      }
      return sql.includes("cohort_mentors") ? [{ ok: false }] : [];
    });
    setMediaServiceDeps({ query } as Parameters<typeof setMediaServiceDeps>[0]);
    await expect(getPrivateDocumentDownloadUrl(mentor, "d1")).rejects.toThrow(/permission/);
    const check = calls.find((c) => c.sql.includes("cohort_mentors"));
    expect(check?.params).toEqual(["d1", "m1"]);
  });
});

describe("mentor workspace", () => {
  it("never sends a minor's phone number", async () => {
    const person = { email: "x@example.test", role: "participant", phone: "+250700000000" };
    const { query } = fake((sql) => {
      if (sql.includes("is_minor")) {
        return [
          { ...person, id: "u1", first_name: "Young", last_name: "One", is_minor: true },
          { ...person, id: "u2", first_name: "Grown", last_name: "Up", is_minor: false },
        ];
      }
      if (sql.includes("cm.mentor_id = $1")) return [{ id: "c1", name: "Class" }];
      if (/FROM enrollments( e)? WHERE/.test(sql)) {
        return [{ participant_id: "u1" }, { participant_id: "u2" }];
      }
      return [];
    });
    setMentorWorkspaceQuery(query as never);
    const ws = JSON.parse(JSON.stringify(await getMentorWorkspace(mentor)));
    const people = Object.values(ws).flat() as Array<Record<string, unknown>>;
    expect(people.find((p) => p.id === "u1")?.isMinor).toBe(true);
    expect(people.find((p) => p.id === "u1")?.phone ?? null).toBeNull();
    expect(people.find((p) => p.id === "u2")?.phone).toBe("+250700000000");
  });
});
