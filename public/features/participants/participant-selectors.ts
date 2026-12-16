import type { DemoDatabase } from "@/lib/types/live-database";

export function getParticipantScope(db: DemoDatabase, participantId?: string) {
  if (!participantId) {
    return {
      enrollments: [],
      cohorts: [],
      cohortIds: new Set<string>(),
      programIds: new Set<string>(),
      sessions: [],
      attendance: [],
      attendanceRate: 0,
      materials: [],
      assignments: [],
      announcements: [],
      certificates: [],
      assessments: [],
    };
  }

  const enrollments = db.enrollments.filter(
    (e) => e.participantId === participantId
  );
  const cohortIds = new Set(enrollments.map((e) => e.cohortId));
  const cohorts = db.cohorts.filter((c) => cohortIds.has(c.id));

  const activityIds = new Set(cohorts.map((c) => c.activityId));
  const programIds = new Set(
    db.activities
      .filter((a) => activityIds.has(a.id))
      .map((a) => a.programId)
  );

  const sessions = db.trainingSessions
    .filter((s) => cohortIds.has(s.cohortId))
    .sort((a, b) => a.date.localeCompare(b.date));

  const attendance = db.attendanceRecords.filter(
    (r) => r.participantId === participantId
  );
  const attendedCount = attendance.filter(
    (r) => r.status === "present" || r.status === "late"
  ).length;
  const attendanceRate =
    attendance.length > 0
      ? Math.round((attendedCount / attendance.length) * 100)
      : 100;

  const materials = db.learningMaterials.filter((m) =>
    cohortIds.has(m.cohortId)
  );

  const assignments = db.assignments
    .filter((a) => cohortIds.has(a.cohortId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const announcements = db.announcements
    .filter(
      (a) =>
        a.audience === "all_participants" ||
        (a.cohortId && cohortIds.has(a.cohortId)) ||
        (a.programId && programIds.has(a.programId))
    )
    .sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );

  const certificates = db.certificates.filter(
    (c) => c.participantId === participantId
  );

  const assessments = db.assessments.filter(
    (a) => a.participantId === participantId
  );

  return {
    enrollments,
    cohorts,
    cohortIds,
    programIds,
    sessions,
    attendance,
    attendanceRate,
    materials,
    assignments,
    announcements,
    certificates,
    assessments,
  };
}
