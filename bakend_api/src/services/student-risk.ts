// Decides whether a student is falling behind in one course, and why.
const DAY_MS = 86_400_000;

export interface EnrollmentActivity {
  enrolledAt: string | Date;
  courseStart: string | Date;
  courseEnd: string | Date;
  lastActivityAt: string | Date | null;
  progressPercent: number;
  /** Lessons, quizzes and assignments in the course. */
  workItems: number;
  overdueAssignments: number;
  missedSessions: number;
}

export interface StudentRisk {
  level: "high" | "medium" | null;
  reasons: string[];
  daysInactive: number;
  expectedPercent: number;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function assessStudentRisk(input: EnrollmentActivity, now: Date = new Date()): StudentRisk {
  const time = (v: string | Date) => new Date(v).getTime();
  const begin = Math.max(time(input.enrolledAt), time(input.courseStart));
  const end = time(input.courseEnd);
  const none: StudentRisk = { level: null, reasons: [], daysInactive: 0, expectedPercent: 0 };
  if (now.getTime() < begin || input.progressPercent >= 100) return none;

  const lastSeen = Math.max(begin, input.lastActivityAt ? time(input.lastActivityAt) : 0);
  const daysInactive = Math.max(0, Math.floor((now.getTime() - lastSeen) / DAY_MS));
  const expectedPercent =
    end > begin ? Math.min(100, Math.round(((now.getTime() - begin) / (end - begin)) * 100)) : 0;

  const reasons: string[] = [];
  // A course without any content gives the student nothing to be behind on.
  if (input.workItems > 0) {
    if (daysInactive >= 7) reasons.push(`No activity for ${daysInactive} days`);
    if (expectedPercent - input.progressPercent >= 20) {
      reasons.push(`${input.progressPercent}% done, ${expectedPercent}% expected by now`);
    }
  }
  if (input.overdueAssignments > 0) {
    reasons.push(`${plural(input.overdueAssignments, "assignment")} overdue`);
  }
  if (input.missedSessions >= 2) {
    reasons.push(`Missed ${plural(input.missedSessions, "session")} in the last 30 days`);
  }

  const inactiveLong = input.workItems > 0 && daysInactive >= 14;
  const level =
    reasons.length === 0 ? null : inactiveLong || reasons.length >= 2 ? "high" : "medium";
  return { level, reasons, daysInactive, expectedPercent };
}
