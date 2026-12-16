import type { DemoDatabase } from "@/lib/types/live-database";

export function getMentorScope(db: DemoDatabase, mentorId?: string) {
  if (!mentorId) {
    return {
      cohorts: [],
      cohortIds: new Set<string>(),
      programs: [],
      participants: [],
      sessions: [],
      materials: [],
      assignments: [],
      submissions: [],
      assessments: [],
    };
  }

  const mentor = db.users.find((u) => u.id === mentorId);
  const assignedProgramIds = new Set(mentor?.assignedProgramIds ?? []);

  // Cohorts where mentor is directly listed OR cohort belongs to mentor's assigned program (fallback if no direct cohort)
  let cohorts = db.cohorts.filter((c) => c.mentorIds.includes(mentorId));
  if (cohorts.length === 0 && assignedProgramIds.size > 0) {
    const actIds = new Set(
      db.activities
        .filter((a) => assignedProgramIds.has(a.programId))
        .map((a) => a.id)
    );
    cohorts = db.cohorts.filter((c) => actIds.has(c.activityId));
  }

  const cohortIds = new Set(cohorts.map((c) => c.id));
  const activityIds = new Set(cohorts.map((c) => c.activityId));
  const programIds = new Set(
    db.activities
      .filter((a) => activityIds.has(a.id))
      .map((a) => a.programId)
  );
  const programs = db.programs.filter((p) => programIds.has(p.id));

  const participantIds = new Set<string>();
  cohorts.forEach((c) => c.participantIds.forEach((id) => participantIds.add(id)));
  db.enrollments
    .filter((e) => cohortIds.has(e.cohortId))
    .forEach((e) => participantIds.add(e.participantId));

  const participants = db.users.filter((u) => participantIds.has(u.id));

  const sessions = db.trainingSessions
    .filter((s) => cohortIds.has(s.cohortId) || s.trainerId === mentorId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const materials = db.learningMaterials.filter((m) =>
    cohortIds.has(m.cohortId)
  );

  const assignments = db.assignments
    .filter((a) => cohortIds.has(a.cohortId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const assignmentIds = new Set(assignments.map((a) => a.id));
  const submissions = db.submissions.filter((s) =>
    assignmentIds.has(s.assignmentId)
  );

  const assessments = db.assessments.filter((a) => cohortIds.has(a.cohortId));

  return {
    cohorts,
    cohortIds,
    programs,
    participants,
    sessions,
    materials,
    assignments,
    submissions,
    assessments,
  };
}
