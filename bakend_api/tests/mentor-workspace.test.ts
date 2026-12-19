import { afterEach, describe, expect, it } from "vitest";
import {
  getMentorWorkspace,
  setMentorWorkspaceQuery,
} from "../src/services/mentor-workspace.service.js";
import type { AuthenticatedRequestUser } from "../src/types/index.js";

const mentor: AuthenticatedRequestUser = {
  id: "11111111-1111-4111-8111-111111111111",
  role: "mentor",
  email: "mentor@example.com",
  assignedProgramIds: [],
  sessionId: "s1",
};

describe("Mentor workspace service", () => {
  afterEach(() => setMentorWorkspaceQuery(null));

  it("refuses roles other than mentor/admin/super_admin", async () => {
    setMentorWorkspaceQuery((async () => ({ rows: [] })) as never);
    await expect(
      getMentorWorkspace({ ...mentor, role: "participant" })
    ).rejects.toThrow(/only available to mentors/);
  });

  it("scopes cohorts to the mentor's cohort_mentors assignments", async () => {
    const calls: Array<{ text: string; params?: readonly unknown[] }> = [];
    setMentorWorkspaceQuery((async (text: string, params?: readonly unknown[]) => {
      calls.push({ text, params });
      return { rows: [] };
    }) as never);

    const ws = await getMentorWorkspace(mentor);
    expect(calls[0].text).toContain("cm.mentor_id = $1");
    expect(calls[0].params).toEqual([mentor.id]);
    expect(ws.cohorts).toEqual([]);
    expect(ws.trainingSessions).toEqual([]);
  });

  it("lets admins see every cohort", async () => {
    const calls: Array<{ text: string; params?: readonly unknown[] }> = [];
    setMentorWorkspaceQuery((async (text: string, params?: readonly unknown[]) => {
      calls.push({ text, params });
      return { rows: [] };
    }) as never);

    await getMentorWorkspace({ ...mentor, role: "admin" });
    expect(calls[0].text).not.toContain("cm.mentor_id = $1");
    expect(calls[0].params).toEqual([]);
  });
});
