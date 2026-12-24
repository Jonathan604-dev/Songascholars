import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { markingRule, rightAnswer } from "@/features/assessment/marking";
import {
  AssignmentGuideEditor,
  cleanGuide,
  QuizGuideEditor,
  WrittenAnswersMarker,
} from "@/features/coordinators/MarkingGuide";

it("makes the guide of a quiz from its questions", () => {
  const onNote = vi.fn();
  render(
    <QuizGuideEditor
      onNote={onNote}
      questions={[
        { id: "a", type: "multi_select", prompt: "Pick", options: ["x", "y", "z"], correctIndices: [0, 2], marks: 2, explanation: "" },
        { id: "b", type: "short_answer", prompt: "Say why", options: [], acceptedAnswers: [], marks: 3, explanation: "" },
      ]}
    />
  );
  expect(screen.getByText(/Total: 5 marks/)).toBeTruthy();
  expect(screen.getByText("x, z")).toBeTruthy();
  expect(screen.getByText(/gives up to 3 marks/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("What a good answer says, question 2"), { target: { value: "Two reasons" } });
  expect(onNote).toHaveBeenCalledWith("b", "Two reasons");
});

it("says how fill-in answers are marked", () => {
  const q = { type: "fill_blank", options: [], acceptedAnswers: ["Kigali", "kgl"] };
  expect(rightAnswer(q)).toBe("Kigali / kgl");
  expect(markingRule(q, 1)).toBe("1 mark for any one of these answers. Capital letters do not matter.");
});

it("tells staff when the parts do not add up", () => {
  const parts = [{ criterion: "A", maxMarks: 60 }, { criterion: " ", maxMarks: 5 }];
  render(<AssignmentGuideEditor parts={parts} maxScore={50} onChange={() => {}} />);
  expect(screen.getByText(/add up to 65.*add up to 50/)).toBeTruthy();
  expect(cleanGuide(parts)).toEqual([{ criterion: "A", maxMarks: 60 }]);
});

it("adds the marks of written answers to the automatic marks", () => {
  const onTotal = vi.fn();
  render(
    <WrittenAnswersMarker
      questions={[{ id: "w", prompt: "Why?", marks: 2, explanation: "A reason" }]}
      answers={{ w: "Because" }}
      autoScore={3}
      onTotal={onTotal}
    />
  );
  expect(screen.getByText("Because")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Marks for: Why?"), { target: { value: "9" } });
  expect(onTotal).toHaveBeenLastCalledWith(5);
});
