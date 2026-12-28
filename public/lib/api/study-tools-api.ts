import { apiFetch } from "./client";

export interface VideoPosition {
  lessonId: string;
  positionSeconds: number;
  durationSeconds: number;
}

export interface StudyBadge {
  key: string;
  title: string;
  how: string;
  earned: boolean;
  have: number;
  need: number;
}

export interface StudyTools {
  videoPositions: VideoPosition[];
  streak: { current: number; longest: number; learnedToday: boolean };
  badges: StudyBadge[];
}

export interface ImportRow {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  dateOfBirth: string;
  guardianName?: string;
  guardianPhone?: string;
}

export interface ImportResult {
  email: string;
  name: string;
  outcome: "new" | "existing" | "skipped";
  enrolled: boolean;
  message: string;
  setupLink?: string;
}

export const studyToolsApi = {
  mine: (userId: string, fresh = false) =>
    apiFetch<StudyTools>("/study/mine", { entity: "learning", userScope: userId, skipCache: fresh }),
  saveVideoPosition: (lessonId: string, body: { positionSeconds: number; durationSeconds: number }) =>
    apiFetch<{ saved: boolean }>(`/study/lessons/${lessonId}/position`, { method: "PUT", body }),
  importStudents: (body: {
    students: ImportRow[];
    cohortId?: string;
    guardiansAgreed: boolean;
    preview: boolean;
  }) =>
    apiFetch<{ preview: boolean; emailsSent?: boolean; results: ImportResult[] }>(
      "/admin/students/import",
      { method: "POST", body }
    ),
};
