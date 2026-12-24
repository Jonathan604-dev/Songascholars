import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { setAskAi } from "../src/services/ai-client.js";
import {
  finishPractice,
  getMyAi,
  saveScenario,
  sendPracticeMessage,
} from "../src/services/ai-practice.service.js";
import { setLearningServiceDeps } from "../src/services/learning.service.js";
import { setRealtimeObserver, type RealtimeEmittedEvent } from "../src/services/realtime.service.js";

type User = Parameters<typeof getMyAi>[0];
const learner = { id: "u1", role: "participant" } as User;

/** Answers each question the service asks the database, and remembers the counted messages. */
function useDatabase(over: {
  access?: Record<string, unknown>[];
  enrolled?: Record<string, unknown>[];
  counted?: boolean;
}) {
  const claims: unknown[][] = [];
  const query = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = []
  ) => {
    const sql = text.replace(/\s+/g, " ").trim();
    let rows: unknown[] = [];
    if (sql.startsWith("SELECT DISTINCT p.id")) rows = over.access ?? [];
    else if (sql.startsWith("SELECT s.enabled")) rows = over.enrolled ?? [];
    else if (sql.startsWith("SELECT * FROM ai_conversations")) {
      rows = [
        { id: "c1", user_id: "u1", program_id: "p1", kind: "practice", scenario_id: "s1", status: "open" },
      ];
    } else if (sql.startsWith("SELECT * FROM practice_scenarios")) {
      rows = [{ id: "s1", program_id: "p1", title: "T", situation: "S", ai_role: "R", criteria_json: ["A"] }];
    } else if (sql.startsWith("SELECT role, content")) {
      rows = [
        { role: "ai", content: "Hello" },
        { role: "student", content: "One" },
        { role: "student", content: "Two" },
      ];
    } else if (sql.startsWith("INSERT INTO ai_usage")) {
      claims.push([...params]);
      rows = over.counted === false ? [] : [{ messages: 1 }];
    } else if (/^(UPDATE ai_conversations|INSERT INTO practice_scenarios)/.test(sql)) {
      rows = [{ id: "x" }];
    }
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };
  setLearningServiceDeps({ query, transaction: (fn) => fn({ query }) });
  setAskAi((async () => ({
    output: { summary: "Good", criteria: [], strengths: [], nextSteps: [] },
    inputTokens: 1,
    outputTokens: 1,
  })) as unknown as Parameters<typeof setAskAi>[0]);
  return claims;
}

const access = (over: Record<string, unknown>) => ({
  id: "p1",
  name: "Girls",
  daily_limit: 10,
  used: 4,
  monthly_limit: 100,
  used_by_program: 20,
  ...over,
});

afterEach(() => {
  setLearningServiceDeps(null);
  setAskAi(null);
  setRealtimeObserver(null);
});

describe("AI practice for students", () => {
  it.each([
    [[], "no_course"],
    [[{ enabled: null, has_birth_date: true }], "not_open"],
    [[{ enabled: true, has_birth_date: false }], "no_birth_date"],
    [[{ enabled: true, has_birth_date: true }], "under_18"],
  ])("says why practice is closed (%#)", async (enrolled, reason) => {
    useDatabase({ enrolled });
    expect(await getMyAi(learner)).toMatchObject({ available: false, reason });
  });

  it.each([
    [{}, 6, null],
    [{ used: 10 }, 0, "day"],
    [{ used_by_program: 98 }, 2, null],
    [{ used_by_program: 100 }, 0, "month"],
  ])("shows the messages that are really left (%#)", async (over, messagesLeft, limitReached) => {
    useDatabase({ access: [access(over)] });
    expect((await getMyAi(learner)).programs[0]).toMatchObject({ messagesLeft, limitReached });
  });

  it("says when to come back", async () => {
    useDatabase({ access: [access({ used: 10 })], counted: false });
    await expect(sendPracticeMessage(learner, "c1", "Hi")).rejects.toThrow(/tomorrow/);
    useDatabase({ access: [access({ used_by_program: 100 })], counted: false });
    await expect(sendPracticeMessage(learner, "c1", "Hi")).rejects.toThrow(/next month/);
  });

  it("still gives feedback after the last message of the day", async () => {
    const claims = useDatabase({ access: [access({ used: 10 })] });
    await finishPractice(learner, "c1");
    expect(claims).toEqual([["u1", "p1", true]]);
  });

  it("tells open student pages when staff change a practice", async () => {
    useDatabase({});
    const sent: RealtimeEmittedEvent[] = [];
    setRealtimeObserver((event) => sent.push(event));
    await saveScenario({ id: "a", role: "admin" } as User, null, {
      programId: "p1",
      title: "T",
      situation: "S",
      aiRole: "R",
      openingLine: "O",
      criteria: ["A"],
      status: "published",
    });
    expect(sent[0]).toMatchObject({
      rooms: ["role:applicant", "role:participant"],
      payload: { entity: "practice" },
    });
  });
});
