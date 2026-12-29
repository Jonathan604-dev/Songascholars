import { departmentIdsOf } from "@/features/departments/department-scope";
import type { DemoDatabase } from "@/lib/types/live-database";

export function getManagerScope(db: DemoDatabase, userId?: string) {
  const user = db.users.find((u) => u.id === userId);
  // Without a manager this covers every program. A manager without a department sees none.
  const assignedProgramIds = user
    ? departmentIdsOf(db, user)
    : new Set(db.programs.map((p) => p.id));

  const programs = db.programs.filter((p) => assignedProgramIds.has(p.id));
  const activities = db.activities.filter((a) =>
    assignedProgramIds.has(a.programId)
  );
  const activityIds = new Set(activities.map((a) => a.id));
  const cohorts = db.cohorts.filter((c) => activityIds.has(c.activityId));
  const cohortIds = new Set(cohorts.map((c) => c.id));

  const opportunities = db.opportunities.filter((o) =>
    assignedProgramIds.has(o.programId)
  );
  const applications = db.applications.filter((a) =>
    assignedProgramIds.has(a.programId)
  );
  const enrollments = db.enrollments.filter((e) => cohortIds.has(e.cohortId));

  const participantIds = new Set<string>();
  enrollments.forEach((e) => participantIds.add(e.participantId));
  cohorts.forEach((c) =>
    c.participantIds.forEach((id) => participantIds.add(id))
  );
  const participants = db.users.filter((u) => participantIds.has(u.id));

  const coordinators = db.users.filter((u) => u.role === "coordinator");
  const budgets = db.budgets.filter((b) => assignedProgramIds.has(b.programId));
  const evaluations = db.evaluations.filter((e) =>
    assignedProgramIds.has(e.programId)
  );
  const certificates = db.certificates.filter((c) => cohortIds.has(c.cohortId));

  const completedEnrollments = enrollments.filter(
    (e) => e.status === "completed" || e.progressPercent >= 100
  ).length;
  const completionRate =
    enrollments.length > 0
      ? Math.round((completedEnrollments / enrollments.length) * 100)
      : 0;

  return {
    programs,
    assignedProgramIds,
    activities,
    cohorts,
    cohortIds,
    opportunities,
    applications,
    enrollments,
    participants,
    coordinators,
    budgets,
    evaluations,
    certificates,
    completionRate,
  };
}
