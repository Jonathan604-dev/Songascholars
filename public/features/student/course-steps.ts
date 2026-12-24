import {
  currentApplication,
  joinBlock,
} from "@/features/student/course-application";
import { assignmentStage } from "@/features/student/assignment-status";
import { classroomHref, countLabel, courseStage } from "@/features/student/learner-data";
import { quizStage, quizUnavailableLabel } from "@/features/student/quiz-status";
import type {
  StudentAssignmentItem,
  StudentEnrolledCourse,
  StudentMaterialItem,
  StudentQuizItem,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

export interface CourseStep {
  id: string;
  kind: "lesson" | "quiz" | "assignment";
  title: string;
  detail: string;
  /** "waiting": sent, the teacher is checking it. "closed": it can no longer be done. */
  state: "done" | "open" | "locked" | "waiting" | "closed";
  /** Where to do it or look at it again; null when it cannot be opened. */
  href: string | null;
  action: string;
}

export interface CourseStepGroup {
  key: string;
  title: string;
  steps: CourseStep[];
}

function lessonStep(lesson: StudentMaterialItem, course: StudentEnrolledCourse): CourseStep {
  const state = lesson.completed ? "done" : lesson.isLocked ? "locked" : "open";
  const minutes = lesson.durationMinutes ? ` · ${lesson.durationMinutes} min` : "";
  return {
    id: lesson.id,
    kind: "lesson",
    title: lesson.title,
    detail: `Lesson${minutes}`,
    state,
    href: lesson.isLocked ? null : classroomHref(course, lesson.id),
    action: lesson.completed ? "Look again" : "Start",
  };
}

function quizStep(quiz: StudentQuizItem, tasksHref: string, optional: boolean): CourseStep {
  const base = {
    id: quiz.id,
    kind: "quiz" as const,
    title: quiz.title,
    detail: `Quiz · ${countLabel(quiz.questionCount, "question")}${optional ? " · Extra" : ""}`,
  };
  const stage = quizStage(quiz);
  if (stage === "done") return { ...base, state: "done", href: tasksHref, action: "Look again" };
  if (stage === "waiting") {
    return {
      ...base,
      detail: `${base.detail} · Waiting for your result`,
      state: "waiting",
      href: tasksHref,
      action: "Look again",
    };
  }
  if (stage === "todo") {
    return {
      ...base,
      state: "open",
      href: tasksHref,
      action: quiz.inProgress ? "Go on" : quiz.latestAttempt ? "Try again" : "Start",
    };
  }
  return {
    ...base,
    detail: `${base.detail} · ${quizUnavailableLabel(quiz)}`,
    state: stage === "later" ? "locked" : "closed",
    href: null,
    action: "",
  };
}

function assignmentStep(
  work: StudentAssignmentItem,
  tasksHref: string,
  optional: boolean
): CourseStep {
  const stage = assignmentStage(work);
  const note = {
    todo: work.dueDate ? ` · Send by ${formatDate(work.dueDate)}` : "",
    waiting: " · Your teacher is checking it",
    graded: "",
    closed: " · The time to send it is over",
  }[stage];
  return {
    id: work.id,
    kind: "assignment",
    title: work.title,
    detail: `Assignment${optional ? " · Extra" : ""}${note}`,
    state: ({ todo: "open", waiting: "waiting", graded: "done", closed: "closed" } as const)[stage],
    href: stage === "closed" ? null : tasksHref,
    action: stage !== "todo" ? "Look again" : work.submission ? "Send again" : "Start",
  };
}

/** Every lesson, quiz and assignment of a course, in the order to study them, by chapter. */
export function courseSteps(
  data: StudentWorkspaceData,
  course: StudentEnrolledCourse
): CourseStepGroup[] {
  const mine = (item: { cohortId: string }) => item.cohortId === course.cohortId;
  const lessons = data.materials.filter(mine);
  const tasksHref = `${classroomHref(course, null)}?tab=tasks`;

  const chapters = (data.chapters ?? [])
    .filter(mine)
    .sort((a, b) => a.chapterOrder - b.chapterOrder);
  const groups: CourseStepGroup[] = chapters.map((c) => ({ key: c.id, title: c.title, steps: [] }));
  const groupOf = (key: string, title: string) => {
    let group = groups.find((g) => g.key === key);
    if (!group) groups.push((group = { key, title, steps: [] }));
    return group;
  };

  const groupByLesson = new Map<string, CourseStepGroup>();
  // The server sends lessons in the order they are studied.
  for (const lesson of lessons) {
    const chapter = chapters.find((c) =>
      lesson.chapterId ? c.id === lesson.chapterId : c.title === lesson.moduleName
    );
    const title = chapter?.title ?? (lesson.moduleName || "Lessons");
    const group = groupOf(chapter?.id ?? `name-${title}`, title);
    group.steps.push(lessonStep(lesson, course));
    groupByLesson.set(lesson.id, group);
  }

  const addTask = (task: { chapterId?: string | null; lessonId?: string | null }, step: CourseStep) => {
    const group =
      groups.find((g) => g.key === task.chapterId) ??
      groupByLesson.get(task.lessonId ?? "") ??
      groupOf("tasks", "Quizzes and assignments");
    group.steps.push(step);
  };
  // Nothing open in the course while a task is not done: the team made that kind of task extra.
  const quizzesExtra = course.openQuizzes === 0;
  const assignmentsExtra = course.openAssignments === 0;
  for (const quiz of data.quizzes.filter(mine)) {
    addTask(quiz, quizStep(quiz, tasksHref, quizzesExtra && !quiz.passed));
  }
  for (const work of data.assignments.filter(mine)) {
    addTask(work, assignmentStep(work, tasksHref, assignmentsExtra && !work.submission));
  }

  const filled = groups.filter((g) => g.steps.length > 0);
  if (!course.accessExpired) return filled;
  // The time to study is over: show what was done, but nothing can be opened.
  return filled.map((g) => ({
    ...g,
    steps: g.steps.map((s) => ({
      ...s,
      href: null,
      state: s.state === "open" || s.state === "locked" ? ("closed" as const) : s.state,
    })),
  }));
}

/** The course of a path to take now: the first unfinished one the learner can study, join or follow. */
export function nextInPath(courseIds: string[], data: StudentWorkspaceData): string | null {
  return (
    courseIds.find((id) => {
      const joined = data.enrolledCourses.find((c) => c.courseId === id);
      if (joined) return !["finished", "ended"].includes(courseStage(joined));
      const course = data.catalogCourses.find((c) => c.id === id);
      if (!course) return false;
      return Boolean(currentApplication(data.applications, id)) || !joinBlock(course);
    }) ?? null
  );
}
