import type { DemoDatabase } from "@/lib/types/live-database";
import type { Program, RoleKey, User } from "@/types";

/** Staff who must belong to a department before they can work. */
const DEPARTMENT_ROLES: RoleKey[] = ["manager", "coordinator", "mentor"];

export function worksInDepartment(role: RoleKey): boolean {
  return DEPARTMENT_ROLES.includes(role);
}

type StaffData = Pick<DemoDatabase, "programs" | "activities" | "cohorts">;

/** The departments a staff member works in, from their programs and the classes they teach. */
export function departmentIdsOf(db: StaffData, user: User): Set<string> {
  const ids = new Set(user.assignedProgramIds ?? []);
  for (const p of db.programs) {
    if (p.coordinatorIds.includes(user.id)) ids.add(p.id);
  }
  if (user.role === "mentor") {
    const programOfActivity = new Map(db.activities.map((a) => [a.id, a.programId]));
    for (const c of db.cohorts) {
      const programId = programOfActivity.get(c.activityId);
      if (programId && c.mentorIds.includes(user.id)) ids.add(programId);
    }
  }
  return ids;
}

export function departmentsOf(db: StaffData, user: User): Program[] {
  const ids = departmentIdsOf(db, user);
  return db.programs.filter((p) => ids.has(p.id));
}

export function needsDepartment(db: StaffData, user: User): boolean {
  return (
    worksInDepartment(user.role) &&
    user.status !== "deactivated" &&
    // Undefined means their departments did not load, not that they have none.
    user.assignedProgramIds !== undefined &&
    departmentIdsOf(db, user).size === 0
  );
}

/**
 * Keeps only what belongs to one department. People who work for all of Songa, staff without a
 * department yet, and events for everyone stay visible.
 */
export function filterDbByDepartment(db: DemoDatabase, programId: string | null): DemoDatabase {
  if (!programId) return db;
  const inProgram = (row: { programId?: string }) => row.programId === programId;

  const activities = db.activities.filter(inProgram);
  const activityIds = new Set(activities.map((a) => a.id));
  const cohorts = db.cohorts.filter((c) => activityIds.has(c.activityId));
  const cohortIds = new Set(cohorts.map((c) => c.id));
  const inCohort = (row: { cohortId: string }) => cohortIds.has(row.cohortId);
  const enrollments = db.enrollments.filter(inCohort);
  const applications = db.applications.filter(inProgram);
  const events = db.events.filter((e) => !e.programId || inProgram(e));
  const eventIds = new Set(events.map((e) => e.id));

  const learnerIds = new Set([
    ...enrollments.map((e) => e.participantId),
    ...cohorts.flatMap((c) => c.participantIds),
    ...applications.map((a) => a.applicantId),
  ]);
  const users = db.users.filter((u) => {
    if (u.role === "applicant" || u.role === "participant") return learnerIds.has(u.id);
    if (!worksInDepartment(u.role)) return true;
    const ids = departmentIdsOf(db, u);
    return ids.size === 0 || ids.has(programId);
  });

  return {
    ...db,
    programs: db.programs.filter((p) => p.id === programId),
    activities,
    cohorts,
    enrollments,
    applications,
    users,
    events,
    eventRegistrations: db.eventRegistrations.filter((r) => eventIds.has(r.eventId)),
    opportunities: db.opportunities.filter(inProgram),
    trainingSessions: db.trainingSessions.filter(inCohort),
    certificates: db.certificates.filter(inCohort),
    transactions: db.transactions.filter(inProgram),
    budgets: db.budgets.filter(inProgram),
    evaluations: db.evaluations.filter(inProgram),
  };
}
