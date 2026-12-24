import { describe, expect, it } from "vitest";
import { assessStudentRisk } from "../src/services/student-risk.js";

const now = new Date("2026-06-30T12:00:00Z");
const day = (d: string) => `2026-${d}T12:00:00Z`;
const base = {
  enrolledAt: day("06-01"),
  courseStart: day("06-01"),
  courseEnd: day("09-30"),
  lastActivityAt: day("06-29"),
  progressPercent: 30,
  workItems: 10,
  overdueAssignments: 0,
  missedSessions: 0,
};

describe("falling behind", () => {
  it("leaves an active student who is on schedule alone", () => {
    expect(assessStudentRisk(base, now).level).toBeNull();
  });
  it("flags a week without activity, and two weeks as high", () => {
    expect(assessStudentRisk({ ...base, lastActivityAt: day("06-22") }, now).level).toBe("medium");
    const high = assessStudentRisk({ ...base, lastActivityAt: day("06-10") }, now);
    expect(high).toMatchObject({ level: "high", reasons: ["No activity for 20 days"] });
  });
  it("counts from enrolment when the student never started", () => {
    expect(assessStudentRisk({ ...base, enrolledAt: day("06-28"), lastActivityAt: null }, now).level).toBeNull();
  });
  it("flags slow progress, overdue work and missed sessions", () => {
    const risk = assessStudentRisk(
      { ...base, courseEnd: day("07-05"), overdueAssignments: 1, missedSessions: 2 },
      now
    );
    expect(risk.level).toBe("high");
    expect(risk.reasons).toHaveLength(3);
  });
  it("does not blame students for an empty course or one that has not started", () => {
    expect(assessStudentRisk({ ...base, workItems: 0, lastActivityAt: null }, now).level).toBeNull();
    expect(assessStudentRisk({ ...base, courseStart: day("08-01"), lastActivityAt: null }, now).level).toBeNull();
  });
  it("ignores finished students", () => {
    expect(assessStudentRisk({ ...base, progressPercent: 100, lastActivityAt: null }, now).level).toBeNull();
  });
});
