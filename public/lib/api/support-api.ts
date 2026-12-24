// Help requests: the learner's own page and the answers of the Songa team.
import { apiFetch } from "./client";

export type SupportStatus = "new" | "in_progress" | "replied" | "closed";

export interface SupportTicket {
  id: string;
  reference: string;
  subject: string;
  message: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  replies: Array<{
    id: string;
    fromLearner: boolean;
    name: string;
    body: string;
    createdAt: string;
  }>;
}

const post = <T>(path: string, body?: Record<string, unknown>) =>
  apiFetch<T>(`/support/tickets${path}`, { method: "POST", entity: "support", ...(body ? { body } : {}) });

export const supportApi = {
  listMine: (userId: string, skipCache = false) =>
    apiFetch<{ items: SupportTicket[] }>("/support/tickets", {
      entity: "support",
      userScope: userId,
      skipCache,
    }),
  create: (body: { subject: string; message: string }) =>
    post<{ ticketId: string; status: SupportStatus }>("", body),
  write: (id: string, message: string) => post(`/${id}/messages`, { message }),
  close: (id: string) => post(`/${id}/close`),

  // --- Songa team ---
  getForStaff: (id: string) =>
    apiFetch<SupportTicket & { canAnswer: boolean }>(`/support/tickets/${id}`, { skipCache: true }),
  answer: (id: string, message: string) => post(`/${id}/answer`, { message }),
};
