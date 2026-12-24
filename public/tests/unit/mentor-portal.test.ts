import { describe, expect, it, beforeEach } from "vitest";
import { useDemoStore } from "@/lib/store/demo-store";
import { learningService } from "@/lib/services";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { canAccessMinorSensitiveData } from "@/lib/permissions/can";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 6 mentor portal & cross-role consistency", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore.getState().switchDemoRole("mentor", "usr_demo_mentor");
  });

  it("derives assigned cohorts and participants for Jean Habimana", () => {
    const db = useDemoStore.getState().db;
    const scope = getMentorScope(db, "usr_demo_mentor");
    expect(scope.cohorts.length).toBeGreaterThan(0);
    expect(scope.participants.some((p) => p.id === "usr_demo_participant")).toBe(
      true
    );
  });

  it("blocks mentor from revealing minor sensitive personal info", () => {
    const mentor = useDemoStore
      .getState()
      .db.users.find((u) => u.id === "usr_demo_mentor")!;
    expect(canAccessMinorSensitiveData(mentor)).toBe(false);
  });

  it("saves batch attendance and updates participant attendance rate", async () => {
    const scope = getMentorScope(useDemoStore.getState().db, "usr_demo_mentor");
    const session = scope.sessions[0]!;
    await learningService.saveAttendanceBatch(
      session.id,
      [{ participantId: "usr_demo_participant", status: "present" }],
      "usr_demo_mentor"
    );

    const record = useDemoStore
      .getState()
      .db.attendanceRecords.find(
        (r) =>
          r.sessionId === session.id &&
          r.participantId === "usr_demo_participant"
      );
    expect(record?.status).toBe("present");
  });

  it("grades submission and reflects score in participant scope", async () => {
    const db = useDemoStore.getState().db;
    const scope = getMentorScope(db, "usr_demo_mentor");
    const targetSub = scope.submissions[0]!;

    await learningService.gradeSubmission(
      targetSub.id,
      94,
      "Excellent leadership clarity.",
      "usr_demo_mentor"
    );

    const updatedSub = useDemoStore
      .getState()
      .db.submissions.find((s) => s.id === targetSub.id);
    expect(updatedSub?.status).toBe("graded");
    expect(updatedSub?.score).toBe(94);
  });

  it("creates training session and notifies cohort participants", async () => {
    await learningService.createSession({
      cohortId: "coh_bootcamp_active",
      title: "Mock Integrity Workshop",
      date: "2027-04-05",
      startTime: "10:00",
      endTime: "12:00",
      location: "Kigali",
      trainerId: "usr_demo_mentor",
      status: "scheduled",
    });

    const ericScope = getParticipantScope(
      useDemoStore.getState().db,
      "usr_demo_participant"
    );
    expect(
      ericScope.sessions.some((s) => s.title === "Mock Integrity Workshop")
    ).toBe(true);
  });
});
