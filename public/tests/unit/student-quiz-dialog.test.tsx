import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  countUnanswered,
  quizActionLabel,
  quizStage,
  quizUnavailableLabel,
} from "@/features/student/quiz-status";
import { StudentQuizDialog } from "@/features/student/StudentQuizDialog";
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
  sessionStorage.clear();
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
    attemptId: "a1",
    resultsReleased: true,
    answersReleased: false,
    score: 1,
    maxScore: 1,
    percent: 100,
    passed: true,
    review: [
      { questionId: "q1", type: "multiple_choice", prompt: "What is 2+2?", options: ["3", "4"], selectedAnswer: 1, result: "right", marksAwarded: 1, maxMarks: 1 },
    ],
  });
  render(<StudentQuizDialog quiz={quiz} onClose={() => {}} onSubmitted={async () => {}} />);

  expect(screen.queryByText(/What is 2\+2/)).toBeNull();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start now" }));
  });
  expect(screen.getByRole("timer").textContent).toContain("1:00");
  fireEvent.click(screen.getByLabelText("4"));

  await act(async () => {
    await vi.advanceTimersByTimeAsync(61_000);
  });
  expect(attempt).toHaveBeenCalledTimes(1);
  expect(attempt).toHaveBeenCalledWith("quiz", { q1: 1 });
  expect(screen.getByText(/You passed/)).toBeTruthy();
  expect(screen.queryByText("Right answer")).toBeNull();
});

it("offers only the actions a learner can take", () => {
  expect(quizActionLabel(quiz)).toBe("Start quiz");
  expect(quizActionLabel({ ...quiz, inProgress: true })).toBe("Go on with quiz");
  expect(quizActionLabel({ ...quiz, canStart: false })).toBeNull();
});

it("asks before sending empty answers, and keeps answers when the window closes", async () => {
  const open = {
    ...quiz,
    timeLimitMinutes: null,
    questionCount: 2,
    questions: ["q1", "q2"].map((id) => ({
      id,
      type: "multiple_choice",
      prompt: id,
      options: [`${id} yes`, `${id} no`],
    })),
  };
  const attempt = vi.spyOn(liveLearningApi, "attemptQuiz").mockResolvedValue({
    resultsReleased: true,
    score: 1,
    maxScore: 2,
    percent: 50,
    passed: false,
    review: [],
  } as never);
  const show = () =>
    render(<StudentQuizDialog quiz={open} onClose={() => {}} onSubmitted={async () => {}} />);
  const first = show();
  fireEvent.click(screen.getByLabelText("q1 no"));
  first.unmount();

  show();
  expect((screen.getByLabelText("q1 no") as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Send my answers" }));
  expect(screen.getByRole("alert").textContent).toContain("1 question");
  expect(attempt).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send anyway" }));
  });
  expect(attempt).toHaveBeenCalledWith("quiz", { q1: 1 });
  expect(sessionStorage.length).toBe(0);
});

it("puts each quiz in the right group", () => {
  const last = { gradingStatus: "auto_graded", resultsReleased: true } as StudentQuizItem["latestAttempt"];
  expect(quizStage(quiz)).toBe("todo");
  expect(quizStage({ ...quiz, passed: true, canStart: false })).toBe("done");
  expect(quizStage({ ...quiz, latestAttempt: { ...last!, gradingStatus: "pending_manual" } })).toBe("waiting");
  expect(quizStage({ ...quiz, canStart: false, availability: "not_open" })).toBe("later");
  const used = { ...quiz, canStart: false, latestAttempt: last, attemptsCount: 2 };
  expect(quizStage(used)).toBe("closed");
  expect(quizUnavailableLabel(used)).toBe("No tries left");
  expect(quizUnavailableLabel({ ...quiz, canStart: false })).toBe("Your time in this course is over");
});

it("counts a half-finished matching question as not answered", () => {
  const match = { id: "m", prompt: "", options: [], matchingLeft: ["a", "b"] };
  expect(countUnanswered([match], { m: { a: "1" } })).toBe(1);
  expect(countUnanswered([match], { m: { a: "1", b: "2" } })).toBe(0);
});

it("shows marks and the marking guide, and new marks from the teacher while it is open", () => {
  const sent = (gradingStatus: string, score: number, written: object): StudentQuizItem => ({
    ...quiz,
    timeLimitMinutes: null,
    attemptsCount: 1,
    questions: [
      { id: "q1", type: "multiple_choice", prompt: "2+2?", options: ["3", "4"], marks: 1, correctIndex: 1, explanation: "Count it." },
      { id: "q2", type: "short_answer", prompt: "Why save?", options: [], marks: 2, explanation: "One mark for each reason." },
    ],
    latestAttempt: {
      id: "a1",
      score,
      maxScore: 3,
      passed: false,
      gradingStatus,
      resultsReleased: true,
      answersReleased: true,
      answers: { q1: 0, q2: "For school" },
      results: [
        { questionId: "q1", result: "wrong", marksAwarded: 0, maxMarks: 1 },
        { questionId: "q2", maxMarks: 2, ...written } as never,
      ],
      submittedAt: "2026-12-24T08:00:00Z",
    },
  });
  const show = (q: StudentQuizItem) => (
    <StudentQuizDialog quiz={q} initialMode="review" onClose={() => {}} onSubmitted={async () => {}} />
  );
  const { rerender } = render(show(sent("pending_manual", 0, { result: "waiting", marksAwarded: null })));
  expect(screen.getByText("Wrong (0/1)")).toBeTruthy();
  expect(screen.getByText("Right answer").nextElementSibling?.textContent).toBe("4");
  expect(screen.getByText(/Count it/)).toBeTruthy();
  expect(screen.getByText("Not checked yet")).toBeTruthy();
  expect(screen.getByText(/One mark for each reason/)).toBeTruthy();
  rerender(show(sent("graded", 2, { result: "checked", marksAwarded: 2 })));
  expect(screen.getByText("Checked by your teacher (2/2)")).toBeTruthy();
});
