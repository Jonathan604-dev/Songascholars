import { describe, expect, it } from "vitest";
import { personLine } from "@/features/messages/conversations";
import { activityText, personName } from "@/lib/config/plain-words";
import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";

describe("simple words for super admins", () => {
  it("never shows a role code next to a name", () => {
    expect(personLine("applicant", "applicant")).toBe("Student");
    expect(personLine("participant", "Career Compass")).toBe("Student · Career Compass");
    expect(personLine("manager", null)).toBe("Program team");
  });

  it("says in words what happened", () => {
    const text = (action: string) => activityText({ action, description: "" });
    expect(text("course_status_changed")).toBe("Opened, hid or closed a course");
    expect(text("something_new")).not.toContain("_");
  });
});

describe("who did something", () => {
  it("tells an admin that it was a super admin, not the website", () => {
    const names = new Map([["u1", "Mary Manager"]]);
    expect(personName(names, "u1", "admin")).toBe("Mary Manager");
    expect(personName(names, "hidden", "admin")).toBe("A super admin");
    expect(personName(names, "", "admin")).toBe("The website");
  });
});

describe("putting back the first choices", () => {
  it("keeps what coordinators need for their work", () => {
    const c = DEFAULT_PERMISSION_MATRIX.coordinator;
    for (const area of ["materials", "assignments", "assessments"] as const) {
      expect(c?.[area]).toEqual({ actions: ["view", "create", "edit", "delete"], scope: "assigned" });
    }
    expect(c?.certificates?.actions).toContain("approve");
  });
});
