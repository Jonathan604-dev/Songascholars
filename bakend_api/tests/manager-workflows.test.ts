import type { Request, Response } from "express";
import type { QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { QueryExecutor } from "../src/config/database.js";
import {
  authorizeAny,
  setRbacDeps,
  type AuthorizedRequest,
} from "../src/middlewares/rbac.middleware.js";
import {
  recordMinorDataReveal,
  requestAccountDeactivation,
  setApplicationsServiceDeps,
  submitApplication,
} from "../src/services/applications.service.js";
import { listBudgets, setFinanceServiceDeps } from "../src/services/finance.service.js";
import {
  createActivity,
  createCohort,
  createProgram,
  getCoordinatorCoursesSummary,
  getCoordinatorWorkspace,
  listEvaluations,
  setProgramsServiceDeps,
} from "../src/services/programs.service.js";
import type { AuthenticatedRequestUser, RoleKey } from "../src/types/index.js";

const MINE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function person(role: RoleKey, assignedProgramIds: string[] = []) {
  return {
    id: `${role}-id`,
    email: `${role}@example.test`,
    role,
    sessionId: "s",
    assignedProgramIds,
  } as unknown as AuthenticatedRequestUser;
}

describe("Manager workflows", () => {
  let calls: Array<{ sql: string; params: readonly unknown[] }>;
  /** First matching fragment answers the query; everything else returns no rows. */
  let answers: Array<[fragment: string, rows: QueryResultRow[]]>;

  const ran = (fragment: string) => calls.filter((c) => c.sql.includes(fragment));

  beforeEach(() => {
    calls = [];
    answers = [];
    const query = (async (text: string, params: readonly unknown[] = []) => {
      const sql = text.replace(/\s+/g, " ").trim();
      calls.push({ sql, params });
      const rows = answers.find(([f]) => sql.includes(f))?.[1] ?? [];
      return { rows, rowCount: rows.length, command: "", oid: 0, fields: [] };
    }) as unknown as QueryExecutor["query"];
    const deps = {
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn({ query }),
    };
    setProgramsServiceDeps(deps);
    setFinanceServiceDeps(deps);
    setApplicationsServiceDeps(deps);
    setRbacDeps({ query });
  });

  afterEach(() => {
    setProgramsServiceDeps(null);
    setFinanceServiceDeps(null);
    setApplicationsServiceDeps(null);
    setRbacDeps(null);
  });

  describe("cohorts", () => {
    const input = {
      activityId: "a1",
      name: "Cohort 1",
      startDate: "2027-01-01T00:00:00.000Z",
      endDate: "2027-02-01T00:00:00.000Z",
      location: "Kigali",
      capacity: 20,
    };

    async function gate(role: RoleKey) {
      const req = { user: person(role) } as unknown as AuthorizedRequest;
      let error: unknown;
      await authorizeAny([
        ["training", "create"],
        ["programs", "edit"],
      ])(req as Request, {} as Response, (err?: unknown) => {
        error = err;
      });
      return { error, scope: req.permissionScope };
    }

    it("lets managers and coordinators through, but not participants", async () => {
      expect(await gate("manager")).toEqual({ error: undefined, scope: "assigned" });
      expect((await gate("coordinator")).error).toBeUndefined();
      expect((await gate("participant")).error).toMatchObject({ statusCode: 403 });
    });

    it("only creates cohorts in programs the person is assigned to", async () => {
      answers = [
        ["FROM program_activities WHERE id", [{ id: "a1", program_id: MINE }]],
        ["INSERT INTO cohorts", [{ id: "c1" }]],
      ];
      await expect(
        createCohort(person("manager", [OTHER]), "assigned", input)
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(ran("INSERT INTO cohorts")).toHaveLength(0);

      await createCohort(person("manager", [MINE]), "assigned", input);
      expect(ran("INSERT INTO cohorts")).toHaveLength(1);
    });

    it("answers 404 when the activity does not exist", async () => {
      await expect(
        createCohort(person("manager", [MINE]), "assigned", input)
      ).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe("activities", () => {
    const input = { programId: MINE, name: "Coding", description: "Learn to code", type: "training" };

    it("creates an activity in an assigned program and audits it", async () => {
      answers = [["INSERT INTO program_activities", [{ id: "a9" }]]];
      await createActivity(person("manager", [MINE]), "assigned", input);
      expect(ran("'activity_created'")).toHaveLength(1);
    });

    it("refuses other programs and duplicate names", async () => {
      await expect(
        createActivity(person("manager", [OTHER]), "assigned", input)
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(
        createActivity(person("manager", [MINE]), "assigned", input)
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe("new programs", () => {
    it("assigns the program to the manager who created it", async () => {
      answers = [["INSERT INTO programs", [{ id: MINE }]]];
      await createProgram(person("manager"), { name: "P", managerId: "someone-else" });
      expect(ran("INSERT INTO programs")[0]?.params[7]).toBe("manager-id");
      expect(ran("INSERT INTO program_staff_assignments")[0]?.params).toEqual(["manager-id", MINE]);
    });

    it("does not assign administrators to programs they create", async () => {
      answers = [["INSERT INTO programs", [{ id: MINE }]]];
      await createProgram(person("admin"), { name: "P" });
      expect(ran("INSERT INTO program_staff_assignments")).toHaveLength(0);
    });
  });

  describe("minor data access", () => {
    it("records the view for an assigned application", async () => {
      answers = [["FROM applications WHERE id", [{ id: "app", program_id: MINE }]]];
      await recordMinorDataReveal(person("manager", [MINE]), "assigned", { applicationId: "app" });
      expect(ran("'reveal_minor_data'")[0]?.params).toEqual(["manager-id", "applications", "app"]);
    });

    it("refuses participants outside the assigned programs, recording nothing", async () => {
      answers = [["FROM enrollments e", [{ program_id: OTHER }]]];
      await expect(
        recordMinorDataReveal(person("manager", [MINE]), "assigned", { participantId: "p" })
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(ran("INSERT INTO audit_logs")).toHaveLength(0);
    });
  });

  it("saves a deactivation request and alerts administrators, once", async () => {
    const account: [string, QueryResultRow[]] = [
      "SELECT first_name, last_name, phone FROM users",
      [{ first_name: "Ann", last_name: "Lee", phone: null }],
    ];
    answers = [
      account,
      ["INSERT INTO contact_messages", [{ id: "msg" }]],
      ["role IN ('admin', 'super_admin')", [{ id: "a", role: "admin" }, { id: "s", role: "super_admin" }]],
    ];
    await requestAccountDeactivation(person("participant"));
    expect(ran("'deactivation_requested'")).toHaveLength(1);
    expect(ran("INSERT INTO notifications").map((c) => [c.params[0], c.params[3]])).toEqual([
      ["a", "/admin/users"],
      ["s", "/super-admin/users"],
    ]);

    calls = [];
    answers = [account, ["SELECT id FROM contact_messages", [{ id: "msg" }]]];
    expect(await requestAccountDeactivation(person("participant"))).toMatchObject({ requestId: "msg" });
    expect(ran("INSERT INTO")).toHaveLength(0);
  });

  it("notifies the program's manager and coordinators of a new application", async () => {
    answers = [
      [
        "FROM applications WHERE id",
        [
          {
            id: "app",
            applicant_id: "applicant-id",
            program_id: MINE,
            status: "draft",
            personal_info: { dateOfBirth: "1999-01-01" },
          },
        ],
      ],
      ["UPDATE applications SET status = 'submitted'", [{ id: "app", reference: "APP-1" }]],
      [
        "FROM program_staff_assignments psa",
        [
          { id: "m", role: "manager" },
          { id: "c", role: "coordinator" },
        ],
      ],
    ];
    await submitApplication(person("applicant"), "app");
    const sent = ran("INSERT INTO notifications").map((c) => [c.params[0], c.params[3]]);
    expect(sent).toEqual([
      ["m", "/manager/applications/app"],
      ["c", "/coordinator/applications/app"],
    ]);
  });

  it("sends managers only the budgets and reviews of their own department", async () => {
    await listBudgets(person("manager", [MINE]));
    await listEvaluations(person("manager", [MINE]));
    await listBudgets(person("finance"));
    expect(ran("FROM budgets").map((c) => c.params)).toEqual([
      [true, [MINE]],
      [false, []],
    ]);
    expect(ran("FROM program_evaluations")[0].params).toEqual([true, [MINE]]);
  });

  it("choosing a department never opens a program the person may not see", async () => {
    answers = [["FROM programs WHERE id = ANY", [{ id: MINE, name: "Mine" }]]];
    const other = await getCoordinatorCoursesSummary(person("coordinator", [MINE]), "assigned", OTHER);
    expect(other).toMatchObject({ courses: [], stats: { totalCourses: 0 } });
    expect(ran("FROM opportunities")).toEqual([]);
  });

  it("sends the edit form every detail of an opportunity, so saving never resets one", async () => {
    answers = [
      ["FROM programs", [{ id: MINE, name: "Mine" }]],
      [
        "FROM opportunities",
        [
          {
            id: "o1",
            program_id: MINE,
            location: "Huye campus",
            mode: "online",
            gender_focus: "female",
            start_date: new Date("2027-03-01T09:00:00Z"),
            cover_image_url: "/images/mine.jpg",
          },
        ],
      ],
    ];
    const workspace = await getCoordinatorWorkspace(person("admin"), "all");
    expect((workspace.opportunities as unknown[])[0]).toMatchObject({
      location: "Huye campus",
      mode: "online",
      genderFocus: "female",
      startDate: "2027-03-01T09:00:00.000Z",
      coverImage: "/images/mine.jpg",
    });
  });
});
