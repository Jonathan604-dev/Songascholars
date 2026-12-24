import { apiFetch } from "./client";

export interface LiveClassSettings {
  bookingOpen: boolean;
  seats: number | null;
  recordingUrl: string | null;
}

export interface LiveClassDetails extends LiveClassSettings {
  /** False until the Stage 4 tables are installed in the database. */
  available: boolean;
  students: Array<{ id: string; name: string; bookedAt: string }>;
}

export const liveClassesApi = {
  get: (sessionId: string) =>
    apiFetch<LiveClassDetails>(`/live-classes/${sessionId}`, { skipCache: true }),
  save: (sessionId: string, settings: LiveClassSettings) =>
    apiFetch(`/live-classes/${sessionId}`, {
      method: "PUT",
      entity: "learning",
      body: settings,
    }),
  book: (sessionId: string) =>
    apiFetch(`/live-classes/${sessionId}/booking`, { method: "POST", entity: "learning" }),
  cancel: (sessionId: string) =>
    apiFetch(`/live-classes/${sessionId}/booking`, { method: "DELETE", entity: "learning" }),
};
