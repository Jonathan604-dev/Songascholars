import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  StudentQuizDialog,
  quizActionLabel,
} from "@/features/student/StudentQuizDialog";
import type { StudentQuizItem } from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";

const quiz: StudentQuizItem = {
  id: "quiz",
  cohortId: "cohort",
  cohortName: "Cohort",
  title: "Timed quiz",
  description: "",
  passingScore: 70,
  maxAttempts: 2,
  timeLimitMinutes: 1,
  availability: "open",
  canStart: true,
  questionCount: 1,
  questions: [],
  latestAttempt: null,
  attemptsCount: 0,
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("shows questions after starting and submits when time runs out", async () => {
  vi.spyOn(liveLearningApi, "startQuiz").mockResolvedValue({
    secondsRemaining: 60,
    questions: [
      { id: "q1", type: "multiple_choice", prompt: "What is 2+2?", options: ["3", "4"] },
    ],
  });
  const attempt = vi.spyOn(liveLearningApi, "attemptQuiz").mockResolvedValue({
    resultsReleased: true,
    answersReleased: false,
    score: 1,
    maxScore: 1,
    percent: 100,
    passed: true,
    review: [
      { questionId: "q1", type: "multiple_choice", prompt: "What is 2+2?", options: ["3", "4"], selectedAnswer: 1, correct: true },
    ],
  });
  render(<StudentQuizDialog quiz={quiz} onClose={() => {}} onSubmitted={async () => {}} />);

  expect(screen.queryByText(/What is 2\+2/)).toBeNull();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start Quiz" }));
  });
  expect(screen.getByRole("timer").textContent).toContain("1:00");
  fireEvent.click(screen.getByLabelText("4"));

  await act(async () => {
    await vi.advanceTimersByTimeAsync(61_000);
  });
  expect(attempt).toHaveBeenCalledTimes(1);
  expect(attempt).toHaveBeenCalledWith("quiz", { q1: 1 });
  expect(screen.getByText(/You Passed/)).toBeTruthy();
  expect(screen.queryByText("Correct Answer")).toBeNull();
});

it("offers only the actions a learner can take", () => {
  expect(quizActionLabel(quiz)).toBe("Take Quiz");
  expect(quizActionLabel({ ...quiz, inProgress: true })).toBe("Resume Quiz");
  expect(quizActionLabel({ ...quiz, canStart: false })).toBeNull();
});
