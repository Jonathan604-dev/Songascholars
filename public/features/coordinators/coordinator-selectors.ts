import type { DemoDatabase } from "@/lib/types/live-database";

export function getCoordinatorScope(db: DemoDatabase, userId?: string, allPrograms = false) {
  const user = db.users.find((u) => u.id === userId);
  const assignedProgramIds = new Set(
    allPrograms ? db.programs.map((p) => p.id) : user?.assignedProgramIds ?? []
  );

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

  const sessions = db.trainingSessions
    .filter((s) => cohortIds.has(s.cohortId))
    .sort((a, b) => a.date.localeCompare(b.date));

  const events = db.events.filter(
    (e) => !e.programId || assignedProgramIds.has(e.programId)
  );

  const mentors = db.users.filter((u) => u.role === "mentor");

  const announcements = db.announcements
    .filter(
      (a) =>
        a.audience === "all_participants" ||
        (a.programId && assignedProgramIds.has(a.programId)) ||
        (a.cohortId && cohortIds.has(a.cohortId))
    )
    .sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );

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
    sessions,
    events,
    mentors,
    announcements,
  };
}
