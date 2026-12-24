import type { StudentQuizItem } from "@/features/student/useStudentWorkspace";
import { formatDateTime } from "@/lib/utils/formatters";

export type TaskStage = "todo" | "later" | "waiting" | "done" | "closed";

/** What the learner still has to do for a quiz, or where it is. */
export function quizStage(quiz: StudentQuizItem): TaskStage {
  if (quiz.passed) return "done";
  if (quiz.inProgress) return "todo";
  const last = quiz.latestAttempt;
  if (last && (last.gradingStatus === "pending_manual" || last.resultsReleased === false)) {
    return "waiting";
  }
  if (quiz.canStart !== false) return "todo";
  return quiz.availability === "not_open" ? "later" : "closed";
}

/** Label for the button that opens a quiz, or null when it cannot be taken now. */
export function quizActionLabel(quiz: StudentQuizItem): string | null {
  if (quiz.canStart === false) return null;
  if (quiz.inProgress) return "Go on with quiz";
  return quiz.latestAttempt ? "Try again" : "Start quiz";
}

export function quizUnavailableLabel(quiz: StudentQuizItem): string {
  if (quiz.availability === "not_open") {
    return quiz.availableFrom ? `Opens ${formatDateTime(quiz.availableFrom)}` : "Not open yet";
  }
  if (quiz.availability === "closed") return "Closed";
  // Open, with tries left: only the end of the course can stop the learner.
  return quiz.maxAttempts !== undefined && quiz.attemptsCount >= quiz.maxAttempts
    ? "No tries left"
    : "Your time in this course is over";
}

/** Counts the questions without a full answer. */
export function countUnanswered(
  questions: StudentQuizItem["questions"],
  answers: Record<string, unknown>
): number {
  return questions.filter((q) => {
    const answer = answers[q.id];
    if (answer === undefined || answer === null) return true;
    if (typeof answer === "string") return answer.trim() === "";
    if (Array.isArray(answer)) return answer.length === 0;
    if (typeof answer === "object") {
      const pairs = answer as Record<string, string>;
      return (q.matchingLeft ?? Object.keys(pairs)).some((left) => !pairs[left]);
    }
    return false;
  }).length;
}
