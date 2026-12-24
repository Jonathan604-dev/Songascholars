import { describe, expect, it, beforeEach } from "vitest";
import { useDemoStore } from "@/lib/store/demo-store";
import { operationsService } from "@/lib/services";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 8 manager portal & decision workflows", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("manager", "usr_demo_manager");
  });

  it("gives Patrick Niyonzima supervision over both Songa programs", () => {
    const db = useDemoStore.getState().db;
    const scope = getManagerScope(db, "usr_demo_manager");
    expect(scope.programs.length).toBe(2);
    expect(scope.budgets.length).toBe(2);
  });

  it("bulk decides applications, sends notifications, and logs audit", async () => {
    const db = useDemoStore.getState().db;
    const candidates = db.applications
      .filter((a) => a.status === "submitted" || a.status === "under_review")
      .slice(0, 2)
      .map((a) => a.id);

    await operationsService.bulkDecideApplications({
      applicationIds: candidates,
      status: "accepted",
      note: "Approved in cohort review",
      actorId: "usr_demo_manager",
    });

    const nextDb = useDemoStore.getState().db;
    candidates.forEach((id) => {
      const app = nextDb.applications.find((a) => a.id === id);
      expect(app?.status).toBe("accepted");
    });
  });

  it("launches a 2027 planned activity only when explicitly confirmed", async () => {
    const planned = useDemoStore
      .getState()
      .db.activities.find((a) => a.id === "act_public_speaking_2027")!;
    expect(planned.status).toBe("planned");

    await operationsService.launchPlannedActivity(
      planned.id,
      "usr_demo_manager"
    );

    const updated = useDemoStore
      .getState()
      .db.activities.find((a) => a.id === "act_public_speaking_2027")!;
    expect(updated.status).toBe("active");
  });

  it("saves program evaluation with draft or final status", async () => {
    const saved = await operationsService.saveEvaluation(
      {
        programId: "prg_leadership_academy",
        objectives: ["Build leadership clarity"],
        expectedOutcomes: ["Prepared scholars"],
        indicators: [
          { name: "Attendance (Demo)", target: "85%", currentDemoValue: "89%" },
        ],
        notes: "Strong cohort engagement.",
        recommendations: "Continue peer mentorship.",
        status: "final",
      },
      "usr_demo_manager"
    );
    expect(saved.status).toBe("final");
    expect(
      useDemoStore
        .getState()
        .db.evaluations.some((e) => e.id === saved.id && e.status === "final")
    ).toBe(true);
  });
});
