import { buildScopedCacheKey, getCachedEntry, setCachedEntry } from "@/lib/cache/idb-cache";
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
  /** Only when a student opens their own practice. */
  practice?: {
    situation: string | null;
    criteria: string[];
    /** Set when this practice can be started again. */
    scenarioId: string | null;
    canContinue: boolean;
    /** Messages the student can still write in this chat. */
    chatLeft: number;
    messagesLeft: number;
    limitReached: LimitReached;
  };
}

export interface AiReply {
  conversationId: string;
  reply: string;
  concern: boolean;
}

/** The message limit that is used up, if any. */
export type LimitReached = "day" | "month" | null;

export interface MyAi {
  /** False when the AI is off, not connected, or not allowed for this student's age. */
  available: boolean;
  /** Why it is not available. */
  reason: "no_course" | "not_open" | "no_birth_date" | "under_18" | null;
  programs: Array<{ id: string; name: string; messagesLeft: number; limitReached: LimitReached }>;
  totals: { finished: number; unfinished: number };
  scenarios: Array<{
    id: string;
    programId: string;
    title: string;
    situation: string;
    criteria: string[];
  }>;
  history: PastPractice[];
}

export interface PastPractice {
  id: string;
  /** Null after staff delete the practice. */
  scenarioId: string | null;
  title: string;
  status: "open" | "finished";
  updatedAt: string;
  skillsDone: number;
  skills: number;
  canContinue: boolean;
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

const MINE = "/ai/mine";
const ENTITY = "practice";

export const aiPracticeApi = {
  /** What this browser showed last time, to fill the page while the newest data loads. */
  getSavedMine: async (userId: string) =>
    (await getCachedEntry<MyAi>(buildScopedCacheKey(userId, ENTITY, MINE)))?.data ?? null,
  getMine: async (userId?: string) => {
    const data = await apiFetch<MyAi>(MINE, { skipCache: true });
    if (userId) await setCachedEntry({ userScope: userId, entity: ENTITY, queryKey: MINE, data });
    return data;
  },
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
