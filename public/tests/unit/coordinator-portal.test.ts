import { describe, expect, it, beforeEach } from "vitest";
import { useDemoStore } from "@/lib/store/demo-store";
import { applicationsService, operationsService } from "@/lib/services";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { can, canAccessMinorSensitiveData } from "@/lib/permissions/can";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 7 coordinator portal & workflows", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore
      .getState()
      .switchDemoRole("coordinator", "usr_demo_coordinator");
  });

  it("scopes Claudine Mukamana to Leadership Academy only", () => {
    const db = useDemoStore.getState().db;
    const scope = getCoordinatorScope(db, "usr_demo_coordinator");
    expect(scope.programs.map((p) => p.id)).toEqual(["prg_leadership_academy"]);
    expect(
      scope.applications.every((a) => a.programId === "prg_leadership_academy")
    ).toBe(true);
  });

  it("allows assigned coordinator to reveal minor details while blocking direct approval by default", () => {
    const db = useDemoStore.getState().db;
    const coord = db.users.find((u) => u.id === "usr_demo_coordinator")!;
    expect(canAccessMinorSensitiveData(coord, "prg_leadership_academy")).toBe(
      true
    );
    expect(canAccessMinorSensitiveData(coord, "prg_girls_initiative")).toBe(
      false
    );
    expect(
      can(coord, "applications:approve", {
        programId: "prg_leadership_academy",
      })
    ).toBe(false);
  });

  it("recommends application and enrolls accepted applicant into cohort", async () => {
    const db = useDemoStore.getState().db;
    const scope = getCoordinatorScope(db, "usr_demo_coordinator");
    const submittedApp = scope.applications.find(
      (a) => a.status === "submitted"
    )!;

    await operationsService.recommendApplication({
      applicationId: submittedApp.id,
      recommendation: "accept",
      reason: "Strong motivation.",
      actorId: "usr_demo_coordinator",
      actorRole: "coordinator",
    });

    const updated = useDemoStore
      .getState()
      .db.applications.find((a) => a.id === submittedApp.id)!;
    expect(updated.recommendation).toBe("accept");
    expect(updated.status).toBe("under_review");

    // Simulate manager accepting, then coordinator enrolling
    await applicationsService.changeStatus(
      submittedApp.id,
      "accepted",
      "Manager approved"
    );
    const enrollment = await operationsService.enrollApplicantIntoCohort({
      applicationId: submittedApp.id,
      cohortId: "coh_bootcamp_upcoming",
      actorId: "usr_demo_coordinator",
    });

    expect(enrollment.cohortId).toBe("coh_bootcamp_upcoming");
    const enrolledApp = useDemoStore
      .getState()
      .db.applications.find((a) => a.id === submittedApp.id)!;
    expect(enrolledApp.status).toBe("enrolled");
  });
});
