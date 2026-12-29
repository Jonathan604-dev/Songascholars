import { beforeEach, describe, expect, it } from "vitest";
import {
  departmentsOf,
  filterDbByDepartment,
  needsDepartment,
} from "@/features/departments/department-scope";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { useDemoStore } from "@/lib/store/demo-store";
import type { User } from "@/types";
import { loadSampleData } from "../fixtures/seed";

describe("departments", () => {
  beforeEach(() => loadSampleData());
  const db = () => useDemoStore.getState().db;
  const staff = (role: User["role"], patch: Partial<User> = {}): User => ({
    ...db().users[0],
    id: "usr_new_staff",
    role,
    status: "active",
    assignedProgramIds: [],
    ...patch,
  });

  it("shows everything when no department is chosen", () => {
    expect(filterDbByDepartment(db(), null)).toBe(db());
  });

  it("splits classes, applications and money without losing or sharing any", () => {
    const all = db();
    const parts = all.programs.map((p) => filterDbByDepartment(all, p.id));
    const total = (key: "cohorts" | "enrollments" | "applications" | "opportunities" | "budgets") =>
      parts.reduce((sum, part) => sum + part[key].length, 0);
    for (const key of ["cohorts", "enrollments", "applications", "opportunities", "budgets"] as const) {
      expect(all[key].length).toBeGreaterThan(0);
      expect(total(key)).toBe(all[key].length);
    }
    for (const [i, part] of parts.entries()) {
      expect(part.programs.map((p) => p.id)).toEqual([all.programs[i].id]);
      expect(part.transactions.every((t) => t.programId === all.programs[i].id)).toBe(true);
    }
  });

  it("keeps staff who work for all of Songa and hides staff of the other department", () => {
    const [first, second] = db().programs;
    const other = staff("coordinator", { assignedProgramIds: [second.id] });
    const finance = staff("finance", { id: "usr_new_finance" });
    const ids = filterDbByDepartment({ ...db(), users: [other, finance] }, first.id).users.map(
      (u) => u.id
    );
    expect(ids).toEqual(["usr_new_finance"]);
  });

  it("finds staff without a department", () => {
    expect(needsDepartment(db(), staff("coordinator"))).toBe(true);
    expect(needsDepartment(db(), staff("coordinator", { status: "deactivated" }))).toBe(false);
    expect(needsDepartment(db(), staff("finance"))).toBe(false);
    expect(
      needsDepartment(db(), staff("manager", { assignedProgramIds: [db().programs[0].id] }))
    ).toBe(false);
  });

  it("gives a mentor the department of the class they teach", () => {
    const mentor = staff("mentor");
    const cohort = db().cohorts[0];
    const withClass = {
      ...db(),
      cohorts: [{ ...cohort, mentorIds: [mentor.id] }, ...db().cohorts.slice(1)],
    };
    const programId = db().activities.find((a) => a.id === cohort.activityId)?.programId;
    expect(departmentsOf(withClass, mentor).map((p) => p.id)).toEqual([programId]);
  });

  it("shows a manager without a department nothing, instead of everything", () => {
    const manager = staff("manager");
    const users = [...db().users, manager];
    expect(getManagerScope({ ...db(), users }, manager.id).programs).toEqual([]);
    expect(getManagerScope({ ...db(), users }).programs.length).toBe(db().programs.length);
  });
});
