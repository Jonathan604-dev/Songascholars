// Learning streaks and badges, worked out from what a student has already done.

export interface StudyFacts {
  /** Days with any learning, as YYYY-MM-DD in Kigali time. */
  days: string[];
  lessonsDone: number;
  quizzesPassed: number;
  perfectQuizzes: number;
  workHandedIn: number;
  coursesFinished: number;
}

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

/** A streak stays alive until a whole day has passed without learning. */
export function studyStreak(days: string[], today: string) {
  const sorted = Array.from(new Set(days.map(dayNumber))).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  sorted.forEach((day, i) => {
    run = i > 0 && sorted[i - 1] === day - 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const now = dayNumber(today);
  const last = sorted[sorted.length - 1];
  const alive = last !== undefined && last >= now - 1;
  return { current: alive ? run : 0, longest, learnedToday: last === now };
}

export function studyBadges(facts: StudyFacts, longestStreak: number) {
  const badge = (key: string, title: string, how: string, have: number, need: number) => ({
    key,
    title,
    how,
    earned: have >= need,
    have: Math.min(have, need),
    need,
  });
  return [
    badge("first-lesson", "First step", "Finish your first lesson", facts.lessonsDone, 1),
    badge("ten-lessons", "Steady learner", "Finish 10 lessons", facts.lessonsDone, 10),
    badge("fifty-lessons", "Deep learner", "Finish 50 lessons", facts.lessonsDone, 50),
    badge("first-quiz", "Quiz passed", "Pass a quiz", facts.quizzesPassed, 1),
    badge("full-marks", "Full marks", "Score 100% in a quiz", facts.perfectQuizzes, 1),
    badge("first-work", "Work handed in", "Hand in an assignment", facts.workHandedIn, 1),
    badge("three-days", "3 days in a row", "Learn 3 days in a row", longestStreak, 3),
    badge("seven-days", "7 days in a row", "Learn 7 days in a row", longestStreak, 7),
    badge("course-done", "Course finished", "Finish a course", facts.coursesFinished, 1),
  ];
}
