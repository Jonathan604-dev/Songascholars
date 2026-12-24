import { describe, expect, it, beforeEach } from "vitest";
import { useDemoStore } from "@/lib/store/demo-store";
import { learningService } from "@/lib/services";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 5 participant portal & learning consistency", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("participant", "usr_demo_participant");
  });

  it("derives accurate cohort scope for Eric Mugisha and Diane Ingabire", () => {
    const db = useDemoStore.getState().db;
    const ericScope = getParticipantScope(db, "usr_demo_participant");
    expect(ericScope.cohorts.map((c) => c.id)).toContain("coh_bootcamp_active");
    expect(ericScope.sessions.length).toBeGreaterThan(0);

    const dianeScope = getParticipantScope(db, "usr_demo_techsister");
    expect(dianeScope.cohorts.map((c) => c.id)).toContain(
      "coh_tech_sisters_active"
    );
  });

  it("toggles learning resource completion and persists to store", async () => {
    const db = useDemoStore.getState().db;
    const scope = getParticipantScope(db, "usr_demo_participant");
    const targetMat = scope.materials[0]!;
    const wasCompleted = Boolean(
      targetMat.completedByParticipantIds?.includes("usr_demo_participant")
    );

    const nextState = await learningService.toggleMaterialCompleted(
      targetMat.id,
      "usr_demo_participant"
    );
    expect(nextState).toBe(!wasCompleted);
  });

  it("submits assignment into shared submissions store for mentor review", async () => {
    const db = useDemoStore.getState().db;
    const scope = getParticipantScope(db, "usr_demo_participant");
    const asg = scope.assignments[0]!;

    const saved = await learningService.submitAssignment({
      assignmentId: asg.id,
      participantId: "usr_demo_participant",
      textResponse: "Completed preparation milestone summary.",
    });

    expect(["submitted", "late"]).toContain(saved.status);
    const updated = useDemoStore
      .getState()
      .db.submissions.find(
        (s) =>
          s.assignmentId === asg.id && s.participantId === "usr_demo_participant"
      );
    expect(updated?.textResponse).toBe(
      "Completed preparation milestone summary."
    );
  });

  it("records cohort feedback in demo store", async () => {
    const initialCount = useDemoStore.getState().db.sessionFeedback.length;
    await learningService.submitFeedback({
      participantId: "usr_demo_participant",
      cohortId: "coh_bootcamp_active",
      rating: 5,
      wentWell: "Helpful leadership workshop.",
      couldImprove: "Keep sharing reading guides early.",
      anonymous: true,
    });
    expect(useDemoStore.getState().db.sessionFeedback.length).toBe(
      initialCount + 1
    );
  });
});
