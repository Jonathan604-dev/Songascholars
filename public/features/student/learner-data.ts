import type {
  StudentApplicationItem,
  StudentEnrolledCourse,
  StudentSessionItem,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

/** Still to come or going on now, in real time. */
export function isUpcomingClass(session: StudentSessionItem, now = new Date()): boolean {
  if (session.status !== "scheduled" && session.status !== "rescheduled") return false;
  return !session.endsAt || new Date(session.endsAt) > now;
}

/** A class that is over stays "scheduled" until staff close it, so the time decides. */
export function classStatus(session: StudentSessionItem, now = new Date()): string {
  const open = session.status === "scheduled" || session.status === "rescheduled";
  return open && !isUpcomingClass(session, now) ? "completed" : session.status;
}

/** The class has started and is not over. */
export function isClassNow(session: StudentSessionItem, now = new Date()): boolean {
  return (
    isUpcomingClass(session, now) &&
    Boolean(session.startsAt) &&
    new Date(session.startsAt ?? "") <= now
  );
}

/** "Today", "Tomorrow", or the date. */
export function classDayLabel(date: string, now = new Date()): string {
  const day = formatDate(date);
  if (day === formatDate(now)) return "Today";
  return day === formatDate(new Date(now.getTime() + 86_400_000)) ? "Tomorrow" : day;
}

export function isCourseFinished(course: StudentEnrolledCourse): boolean {
  return course.isFinished === true;
}

export type CourseStage = "finished" | "ended" | "soon" | "in_progress" | "not_started";

/** Where the learner is in a course. "ended": the time to study it is over. "soon": no lessons yet. */
export function courseStage(course: StudentEnrolledCourse): CourseStage {
  if (isCourseFinished(course)) return "finished";
  if (course.accessExpired) return "ended";
  if (course.completedLessons > 0) return "in_progress";
  return course.totalLessons === 0 ? "soon" : "not_started";
}

const STAGE_ORDER: CourseStage[] = ["in_progress", "not_started", "soon", "finished", "ended"];

/** Courses to work on first, then finished ones, then ended ones. */
export function sortCourses(courses: StudentEnrolledCourse[]): StudentEnrolledCourse[] {
  const place = (c: StudentEnrolledCourse) => STAGE_ORDER.indexOf(courseStage(c));
  return [...courses].sort((a, b) => place(a) - place(b));
}

/** What is left after the lessons, for example "1 quiz and 2 assignments", or "". */
export function workLeft(course: StudentEnrolledCourse): string {
  return [
    course.openQuizzes ? countLabel(course.openQuizzes, "quiz", "quizzes") : "",
    course.openAssignments ? countLabel(course.openAssignments, "assignment") : "",
  ]
    .filter(Boolean)
    .join(" and ");
}

/** True when only quizzes or assignments are left. */
export function onlyTasksLeft(course: StudentEnrolledCourse): boolean {
  return !isCourseFinished(course) && course.totalLessons > 0 && !course.nextLessonId;
}

/** Applications for courses the learner has not joined yet. */
export function waitingApplications(data: StudentWorkspaceData): StudentApplicationItem[] {
  const joined = new Set(data.enrolledCourses.map((c) => c.courseId));
  return data.applications.filter(
    (a) =>
      !joined.has(a.opportunityId) &&
      !["withdrawn", "rejected", "enrolled"].includes(a.status)
  );
}

/** Opens the classroom on a lesson: the given one, or the next unfinished one. */
export function classroomHref(
  course: Pick<StudentEnrolledCourse, "cohortId" | "nextLessonId">,
  lessonId: string | null | undefined = course.nextLessonId
): string {
  const base = `/applicant/my-courses/${course.cohortId}`;
  return lessonId ? `${base}?lesson=${encodeURIComponent(lessonId)}` : base;
}

/** The course to go on with: one already started, else a new one, else the latest finished one. */
export function courseToContinue(
  courses: StudentEnrolledCourse[]
): StudentEnrolledCourse | null {
  return sortCourses(courses)[0] ?? null;
}

export function formatLearningTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function countLabel(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export interface LearnerActivity {
  id: string;
  kind: "done" | "started" | "certificate" | "news";
  title: string;
  date: string;
}

/** What the learner really did, newest first, each with the time it happened. */
export function recentActivities(data: StudentWorkspaceData, limit = 6): LearnerActivity[] {
  const items: LearnerActivity[] = [];
  const add = (
    kind: LearnerActivity["kind"],
    id: string,
    title: string,
    date: string | null | undefined
  ) => {
    if (date && !Number.isNaN(new Date(date).getTime())) items.push({ id, kind, title, date });
  };

  for (const m of data.materials) {
    if (m.completed) add("done", `lesson-${m.id}`, `Finished lesson: ${m.title}`, m.completedAt);
  }
  for (const q of data.quizzes) {
    add("done", `quiz-${q.id}`, `Took quiz: ${q.title}`, q.latestAttempt?.submittedAt);
  }
  for (const a of data.assignments) {
    add("done", `sent-${a.id}`, `Sent assignment: ${a.title}`, a.submission?.submittedAt);
    add("news", `graded-${a.id}`, `Got a grade: ${a.title}`, a.submission?.gradedAt);
  }
  for (const c of data.enrolledCourses) {
    add("started", `course-${c.enrollmentId}`, `Joined: ${c.cohortName}`, c.enrolledAt);
  }
  for (const app of data.applications) {
    add("started", `app-${app.id}`, `Applied for: ${app.opportunityTitle}`, app.submittedAt);
  }
  for (const cert of data.certificates) {
    add("certificate", `cert-${cert.id}`, `Certificate: ${cert.cohortName}`, cert.issuedAt);
  }
  for (const an of data.announcements) {
    add("news", `an-${an.id}`, `Announcement: ${an.title}`, an.publishedAt);
  }

  return items
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, limit);
}
