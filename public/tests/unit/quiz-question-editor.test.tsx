import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuizQuestionEditor } from "@/features/coordinators/QuizQuestionEditor";
import {
  makeEmptyQuestion,
  questionProblem,
  toSavedQuestion,
  type QuizQuestionDraft,
} from "@/features/coordinators/quiz-questions";

const question = (patch: Partial<QuizQuestionDraft>): QuizQuestionDraft => ({
  ...makeEmptyQuestion(patch.type),
  prompt: "Pick one",
  ...patch,
});

describe("quiz questions", () => {
  it("keeps the correct answer when a blank option before it is dropped", () => {
    const saved = toSavedQuestion(
      question({ type: "multiple_choice", options: ["A", "", "C", "D"], correctIndex: 2 })
    );
    expect(saved.options).toEqual(["A", "C", "D"]);
    expect(saved.correctIndex).toBe(1);

    const multi = toSavedQuestion(
      question({ type: "multi_select", options: ["", "B", "", "D"], correctIndices: [1, 3] })
    );
    expect(multi.correctIndices).toEqual([0, 1]);
  });

  it("refuses a blank correct answer", () => {
    const q = question({ type: "multiple_choice", options: ["A", "B", ""], correctIndex: 2 });
    expect(questionProblem(q)).toMatch(/correct answer/);
    expect(questionProblem({ ...q, correctIndex: 0 })).toBeNull();
  });

  it("lets staff type several accepted answers with commas", () => {
    let latest = question({ type: "fill_blank", acceptedAnswers: [] });
    function Harness() {
      const [q, setQ] = React.useState(latest);
      latest = q;
      return <QuizQuestionEditor question={q} label="Q1" onChange={setQ} />;
    }
    render(<Harness />);
    const input = screen.getByLabelText("Accepted answers") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "HTML," } });
    expect(input.value).toBe("HTML,");
    fireEvent.change(input, { target: { value: "HTML, Hyper Text" } });
    expect(latest.acceptedAnswers).toEqual(["HTML", "Hyper Text"]);
  });
});
