import { describe, expect, it } from "vitest";
import type { QuizQuestion } from "../src/services/course-rules.js";
import {
  autoGradeProblem,
  placementLevel,
  scorePlacement,
  suggestCourses,
  toCourseLevel,
} from "../src/services/guidance-rules.js";

const choice = (id: string, marks = 1): QuizQuestion => ({
  id,
  type: "multiple_choice",
  prompt: id,
  options: ["a", "b"],
  correctIndex: 1,
  marks,
});

describe("starting test rules", () => {
  it("weighs the score by marks and counts skipped questions as wrong", () => {
    expect(scorePlacement([choice("a", 3), choice("b")], { a: 1 })).toBe(75);
    expect(scorePlacement([choice("a")], {})).toBe(0);
    expect(scorePlacement([], {})).toBe(0);
  });

  it("puts a score on the border in the higher level", () => {
    expect(placementLevel(39, 40, 75)).toBe("beginner");
    expect(placementLevel(40, 40, 75)).toBe("intermediate");
    expect(placementLevel(75, 40, 75)).toBe("advanced");
  });

  it("only accepts questions the computer can grade", () => {
    expect(autoGradeProblem(choice("a"))).toBeNull();
    expect(autoGradeProblem({ ...choice("a"), correctIndex: 5 })).not.toBeNull();
    expect(
      autoGradeProblem({ id: "s", type: "short_answer", prompt: "Why?", options: [], marks: 1 })
    ).not.toBeNull();
  });

  it("suggests the same level, then easier, then harder", () => {
    const easy = { level: "beginner" as const };
    const hard = { level: "advanced" as const };
    expect(suggestCourses([easy, hard], "advanced")).toEqual([hard]);
    expect(suggestCourses([easy, hard], "intermediate")).toEqual([easy]);
    expect(suggestCourses([hard], "beginner")).toEqual([hard]);
    expect(toCourseLevel("unknown")).toBe("beginner");
  });
});
