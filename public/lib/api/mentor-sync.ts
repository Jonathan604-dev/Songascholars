// Loads the mentor workspace from the backend into the shared store, which the
// mentor portal pages read through `getMentorScope`.
import { useDemoStore } from "@/lib/store/demo-store";
import type { DemoDatabase } from "@/lib/types/live-database";
import { liveMentorApi } from "./live-services";

type MentorWorkspace = Pick<
  DemoDatabase,
  | "users"
  | "programs"
  | "activities"
  | "cohorts"
  | "enrollments"
  | "trainingSessions"
  | "attendanceRecords"
  | "learningMaterials"
  | "assignments"
  | "submissions"
  | "assessments"
  | "directMessages"
>;

let inflight: Promise<void> | null = null;

export function syncMentorWorkspace(userId: string): Promise<void> {
  if (inflight) return inflight;
  inflight = liveMentorApi
    .getWorkspace<MentorWorkspace>(userId)
    .then((ws) => {
      useDemoStore.getState().updateDb((prev) => {
        const users = new Map(prev.users.map((u) => [u.id, u]));
        for (const u of ws.users ?? []) {
          users.set(u.id, { ...(users.get(u.id) ?? {}), ...u });
        }
        return {
          ...prev,
          users: Array.from(users.values()),
          programs: ws.programs ?? prev.programs,
          activities: ws.activities ?? prev.activities,
          cohorts: ws.cohorts ?? prev.cohorts,
          enrollments: ws.enrollments ?? prev.enrollments,
          trainingSessions: ws.trainingSessions ?? prev.trainingSessions,
          attendanceRecords: ws.attendanceRecords ?? prev.attendanceRecords,
          learningMaterials: ws.learningMaterials ?? prev.learningMaterials,
          assignments: ws.assignments ?? prev.assignments,
          submissions: ws.submissions ?? prev.submissions,
          assessments: ws.assessments ?? prev.assessments,
          directMessages: ws.directMessages ?? prev.directMessages,
        };
      });
      useDemoStore.setState({ workspaceUserId: userId });
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** After a mentor write: refresh the store so every page reflects the server state. */
export async function refreshAfterMentorWrite(): Promise<void> {
  const session = useDemoStore.getState().session;
  if (session?.role === "mentor") {
    await syncMentorWorkspace(session.userId).catch(() => {});
  }
}
