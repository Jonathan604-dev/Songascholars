// Pure rules for the starting test: which questions can be graded, the level, and the suggested courses.
import { gradeQuizQuestion, type QuizQuestion } from "./course-rules.js";

export const COURSE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];

export function toCourseLevel(value: unknown): CourseLevel {
  return COURSE_LEVELS.find((l) => l === value) ?? "beginner";
}

/** Why the computer cannot grade this question by itself, or null when it can. */
export function autoGradeProblem(q: QuizQuestion): string | null {
  const type = q.type ?? "multiple_choice";
  const options = q.options ?? [];
  const inRange = (i: number | undefined) => i !== undefined && i >= 0 && i < options.length;
  switch (type) {
    case "multiple_choice":
    case "true_false":
      return options.length >= 2 && inRange(q.correctIndex) ? null : "choose the correct answer";
    case "multi_select":
      return options.length >= 2 &&
        (q.correctIndices ?? []).length > 0 &&
        (q.correctIndices ?? []).every(inRange)
        ? null
        : "choose at least one correct answer";
    case "fill_blank":
    case "short_answer":
      return (q.acceptedAnswers ?? []).length > 0 ? null : "add at least one accepted answer";
    case "matching":
      return (q.matchingPairs ?? []).length >= 2 ? null : "add at least two pairs";
    default:
      return "use a supported question type";
  }
}

export function scorePlacement(questions: QuizQuestion[], answers: Record<string, unknown>): number {
  let earned = 0;
  let total = 0;
  for (const q of questions) {
    const marks = Number(q.marks ?? 1);
    total += marks;
    if (gradeQuizQuestion(q, answers[q.id]).correct) earned += marks;
  }
  return total > 0 ? Math.round((earned / total) * 100) : 0;
}

export function placementLevel(
  percent: number,
  intermediateFrom: number,
  advancedFrom: number
): CourseLevel {
  if (percent >= advancedFrom) return "advanced";
  return percent >= intermediateFrom ? "intermediate" : "beginner";
}

/** Courses at the student's level; without any, the nearest easier level, then the nearest harder. */
export function suggestCourses<T extends { level: CourseLevel }>(courses: T[], level: CourseLevel): T[] {
  const at = COURSE_LEVELS.indexOf(level);
  const order = [
    ...COURSE_LEVELS.slice(0, at + 1).reverse(),
    ...COURSE_LEVELS.slice(at + 1),
  ];
  for (const candidate of order) {
    const found = courses.filter((c) => c.level === candidate);
    if (found.length > 0) return found.slice(0, 6);
  }
  return [];
}
