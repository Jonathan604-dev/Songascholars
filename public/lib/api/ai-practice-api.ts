import { apiFetch } from "./client";

export interface PracticeFeedback {
  summary: string;
  criteria: Array<{ criterion: string; result: "met" | "partly" | "not_yet"; comment: string }>;
  strengths: string[];
  nextSteps: string[];
}

export interface AiMessage {
  role: "student" | "ai";
  content: string;
}

export interface AiConversation {
  id: string;
  title: string;
  status: "open" | "finished";
  feedback: PracticeFeedback | null;
  concern: boolean;
  messages: AiMessage[];
}

export interface AiReply {
  conversationId: string;
  reply: string;
  concern: boolean;
}

export interface MyAi {
  /** False when the AI is off, not connected, or not allowed for this student's age. */
  available: boolean;
  programs: Array<{ id: string; name: string; messagesLeft: number }>;
  scenarios: Array<{
    id: string;
    programId: string;
    title: string;
    situation: string;
    criteria: string[];
  }>;
  history: Array<{ id: string; title: string; status: "open" | "finished"; updatedAt: string }>;
}

export interface AiSettings {
  enabled: boolean;
  allowMinors: boolean;
  dailyLimit: number;
  monthlyLimit: number;
}

export interface PracticeScenario {
  id: string;
  programId: string;
  title: string;
  situation: string;
  aiRole: string;
  openingLine: string;
  criteria: string[];
  status: "draft" | "published";
}

export interface AiSetup {
  /** False until the Stage 5 tables are installed in the database. */
  available: boolean;
  /** False until the server has an AI account key. */
  connected: boolean;
  programs: Array<{ id: string; name: string }>;
  settings: Array<
    AiSettings & { programId: string; messagesThisMonth: number; studentsThisMonth: number }
  >;
  scenarios: PracticeScenario[];
  concerns: Array<{
    id: string;
    programId: string;
    title: string;
    studentId: string;
    studentName: string;
    updatedAt: string;
    reviewed: boolean;
  }>;
}

export const aiPracticeApi = {
  getMine: () => apiFetch<MyAi>("/ai/mine", { skipCache: true }),
  start: (scenarioId: string) =>
    apiFetch<{ id: string }>("/ai/practice", { method: "POST", body: { scenarioId } }),
  send: (id: string, message: string) =>
    apiFetch<AiReply>(`/ai/practice/${id}/messages`, { method: "POST", body: { message } }),
  finish: (id: string) =>
    apiFetch<{ feedback: PracticeFeedback }>(`/ai/practice/${id}/finish`, { method: "POST" }),
  getConversation: (id: string) =>
    apiFetch<AiConversation>(`/ai/conversations/${id}`, { skipCache: true }),
  askHelper: (input: {
    cohortId: string;
    lessonId: string;
    conversationId?: string;
    message: string;
  }) => apiFetch<AiReply>("/ai/helper", { method: "POST", body: input }),

  getSetup: () => apiFetch<AiSetup>("/ai/setup", { skipCache: true }),
  saveSettings: (programId: string, settings: AiSettings) =>
    apiFetch(`/ai/settings/${programId}`, { method: "PUT", body: settings }),
  saveScenario: (id: string | null, scenario: Omit<PracticeScenario, "id">) =>
    apiFetch<{ id: string }>(id ? `/ai/scenarios/${id}` : "/ai/scenarios", {
      method: id ? "PUT" : "POST",
      body: scenario,
    }),
  deleteScenario: (id: string) => apiFetch(`/ai/scenarios/${id}`, { method: "DELETE" }),
  markReviewed: (id: string) =>
    apiFetch(`/ai/conversations/${id}/reviewed`, { method: "POST" }),
};
