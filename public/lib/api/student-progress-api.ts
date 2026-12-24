import { apiFetch } from "./client";

export interface WeeklyGoal {
  /** False until the goals table is installed in the database. */
  available: boolean;
  lessonsPerWeek: number | null;
  completedThisWeek: number;
  completedLastWeek: number;
}

export interface StudentCourse {
  enrollmentId: string;
  participantId: string;
  studentName: string;
  status: string;
  progressPercent: number;
  enrolledAt: string;
  cohortId: string;
  courseTitle: string;
  programId: string;
  programName: string;
  lessons: number;
  lessonsDone: number;
  overdueAssignments: number;
  missedSessions: number;
  lastActivityAt: string | null;
  accessEnded: boolean;
  riskLevel: "high" | "medium" | null;
  reasons: string[];
  daysInactive: number;
}

export interface FallingBehind {
  activeStudents: number;
  items: Array<StudentCourse & { lastReminderAt: string | null }>;
}

export interface StaffDashboard {
  activeStudents: number;
  lessonsToday: number;
  fallingBehind: number;
  needHelpFirst: number;
  assignmentsToMark: number;
  quizzesToMark: number;
  classesNext7Days: number;
  classesToday: number;
  completions: number;
  certificatesToApprove: number;
  /** Null until the AI practice tables are installed. */
  chatsToCheck: number | null;
}

export interface StudentProfile {
  student: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    country: string | null;
    school: string | null;
    educationLevel: string | null;
    status: string;
    joinedAt: string;
    isMinor: boolean;
  };
  courses: StudentCourse[];
  quizzes: Array<{
    id: string;
    title: string;
    courseTitle: string;
    attempts: number;
    bestPercent: number;
    passingScore: number;
    passed: boolean;
    lastAttemptAt: string;
  }>;
  assignments: Array<{
    id: string;
    title: string;
    courseTitle: string;
    dueDate: string;
    maxScore: number;
    submittedAt: string | null;
    score: number | null;
    status: string;
  }>;
  attendance: { attended: number; absent: number; excused: number };
  certificates: Array<{ id: string; title: string; status: string; issuedAt: string | null }>;
  activity: Array<{ kind: "lesson" | "quiz" | "assignment"; title: string; happenedAt: string }>;
  weeklyGoal: WeeklyGoal;
  notes: Array<{
    id: string;
    note: string;
    programId: string;
    authorName: string;
    createdAt: string;
  }> | null;
}

const BASE = "/student-progress";

export const studentProgressApi = {
  getGoal: () => apiFetch<WeeklyGoal>(`${BASE}/goal`, { skipCache: true }),
  setGoal: (lessonsPerWeek: number) =>
    apiFetch<WeeklyGoal>(`${BASE}/goal`, { method: "PUT", body: { lessonsPerWeek } }),
  listFallingBehind: () =>
    apiFetch<FallingBehind>(`${BASE}/falling-behind`, { skipCache: true }),
  getDashboard: () => apiFetch<StaffDashboard>(`${BASE}/dashboard`, { skipCache: true }),
  getStudent: (id: string) =>
    apiFetch<StudentProfile>(`${BASE}/students/${id}`, { skipCache: true }),
  addNote: (id: string, programId: string, note: string) =>
    apiFetch(`${BASE}/students/${id}/notes`, { method: "POST", body: { programId, note } }),
  sendReminder: (id: string) =>
    apiFetch(`${BASE}/students/${id}/reminder`, { method: "POST", body: {} }),
};
