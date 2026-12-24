import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssignmentHelp, marksLabel } from "@/features/student/AssignmentParts";
import type { StudentAssignmentItem } from "@/features/student/useStudentWorkspace";

const work = (extra: Partial<StudentAssignmentItem> = {}): StudentAssignmentItem => ({
  id: "a",
  cohortId: "c",
  cohortName: "Money basics",
  title: "Budget",
  description: "Write it",
  dueDate: "2026-12-30T10:00:00Z",
  maxScore: 100,
  passingScore: 60,
  rubric: [{ criterion: "Clear numbers", maxMarks: 60 }],
  submission: null,
  ...extra,
});
const graded = {
  id: "s",
  textResponse: "",
  score: 55,
  feedback: null,
  rubricScores: { "Clear numbers": 55 },
  status: "graded",
  submittedAt: "2026-12-20T10:00:00Z",
  gradedAt: "2026-12-21T10:00:00Z",
};

describe("assignment help", () => {
  it("tells how many marks are needed, only when that is possible", () => {
    expect(marksLabel(work())).toBe("100 marks · 60 to pass");
    expect(marksLabel(work({ maxScore: 20 }))).toBe("20 marks");
  });

  it("shows the marking guide before sending and the marks of each part after", () => {
    const { rerender } = render(<AssignmentHelp assignment={work()} />);
    expect(screen.getByText("Marking guide: how your work is marked")).toBeTruthy();
    expect(screen.getByText("60 marks")).toBeTruthy();
    rerender(<AssignmentHelp assignment={work({ submission: graded })} />);
    expect(screen.getByText("55/60")).toBeTruthy();
  });

  it("only opens web links", () => {
    const { container, rerender } = render(
      <AssignmentHelp assignment={work({ resourceUrl: "https://example.com/help" })} />
    );
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.com/help");
    rerender(<AssignmentHelp assignment={work({ resourceUrl: "javascript:alert(1)" })} />);
    expect(container.querySelector("a")).toBeNull();
  });
});
