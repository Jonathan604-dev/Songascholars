import { describe, expect, it } from "vitest";
import { courseSteps, nextInPath } from "@/features/student/course-steps";
import type {
  StudentEnrolledCourse,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";

const course = (over: Partial<StudentEnrolledCourse> = {}) =>
  ({
    courseId: "c1",
    cohortId: "room",
    totalLessons: 2,
    completedLessons: 1,
    nextLessonId: "l2",
    openQuizzes: 1,
    openAssignments: 1,
    ...over,
  }) as StudentEnrolledCourse;

const lesson = (id: string, over = {}) => ({
  id,
  cohortId: "room",
  chapterId: "ch1",
  title: id,
  moduleName: "Money",
  completed: false,
  isLocked: false,
  durationMinutes: null,
  ...over,
});

const data = {
  chapters: [
    { id: "ch2", cohortId: "room", title: "Later", chapterOrder: 2 },
    { id: "ch1", cohortId: "room", title: "Money", chapterOrder: 1 },
  ],
  materials: [
    lesson("l1", { completed: true, durationMinutes: 5 }),
    lesson("l2"),
    lesson("l3", { isLocked: true, chapterId: "ch2" }),
    lesson("other", { cohortId: "another-room" }),
  ],
  quizzes: [
    { id: "q1", cohortId: "room", lessonId: "l1", title: "Quiz", questionCount: 1, passed: false, canStart: true, latestAttempt: null },
  ],
  assignments: [
    { id: "a1", cohortId: "room", title: "Budget", dueDate: "2027-01-10", canSubmit: true, submission: null },
  ],
  enrolledCourses: [],
  catalogCourses: [],
  applications: [],
} as unknown as StudentWorkspaceData;

describe("steps of a course", () => {
  it("lists lessons and tasks by chapter, in order, for this course only", () => {
    const groups = courseSteps(data, course());
    expect(groups.map((g) => [g.title, g.steps.map((s) => `${s.id}:${s.state}`)])).toEqual([
      ["Money", ["l1:done", "l2:open", "q1:open"]],
      ["Later", ["l3:locked"]],
      ["Quizzes and assignments", ["a1:open"]],
    ]);
    expect(groups[0].steps[1].href).toBe("/applicant/my-courses/room?lesson=l2");
    expect(groups[0].steps[2].href).toBe("/applicant/my-courses/room?tab=tasks");
    expect(groups[1].steps[0].href).toBeNull();
  });

  it("opens nothing when the time to study is over", () => {
    const steps = courseSteps(data, course({ accessExpired: true })).flatMap((g) => g.steps);
    expect(steps.every((s) => s.href === null)).toBe(true);
    expect(steps.map((s) => s.state)).toEqual(["done", "closed", "closed", "closed", "closed"]);
  });

  it("marks tasks the course does not ask for as extra", () => {
    const steps = courseSteps(data, course({ openQuizzes: 0 })).flatMap((g) => g.steps);
    expect(steps.find((s) => s.id === "q1")?.detail).toContain("Extra");
    expect(steps.find((s) => s.id === "a1")?.detail).not.toContain("Extra");
  });
});

describe("next course in a path", () => {
  const withCourses = (
    enrolledCourses: StudentEnrolledCourse[],
    availability: Record<string, string>
  ) =>
    ({
      ...data,
      enrolledCourses,
      catalogCourses: Object.entries(availability).map(([id, a]) => ({ id, availability: a })),
    }) as unknown as StudentWorkspaceData;

  it("skips finished, ended and closed courses", () => {
    const d = withCourses(
      [course({ courseId: "a", isFinished: true }), course({ courseId: "b", accessExpired: true })],
      { a: "open", b: "open", c: "closed", d: "open" }
    );
    expect(nextInPath(["a", "b", "c", "d"], d)).toBe("d");
    expect(nextInPath(["a", "b", "c"], d)).toBeNull();
  });

  it("stays on a course that still has a quiz or assignment", () => {
    const d = withCourses([course({ courseId: "a", completedLessons: 2, nextLessonId: null })], {
      a: "open",
      b: "open",
    });
    expect(nextInPath(["a", "b"], d)).toBe("a");
  });
});
