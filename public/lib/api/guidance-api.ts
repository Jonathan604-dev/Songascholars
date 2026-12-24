import type { QuizReviewEntry } from "@/features/assessment/QuizReviewList";
import type { QuizQuestionDraft } from "@/features/coordinators/quiz-questions";
import type { StudentQuizQuestion } from "@/features/student/useStudentWorkspace";
import { apiFetch } from "./client";

export type CourseLevel = "beginner" | "intermediate" | "advanced";

export interface PlacementOutcome {
  percent: number;
  level: CourseLevel;
  score: number;
  maxScore: number;
  review: QuizReviewEntry[];
}

export interface LearningPath {
  id: string;
  programId: string;
  title: string;
  description: string;
  status: "draft" | "published";
  courseIds: string[];
}

export interface PlacementTest {
  programId: string;
  title: string;
  isActive: boolean;
  intermediateFrom: number;
  advancedFrom: number;
  questions: QuizQuestionDraft[];
  results: { taken: number; beginner: number; intermediate: number; advanced: number };
}

export interface GuidanceSetup {
  /** False until the Stage 3 tables are installed in the database. */
  available: boolean;
  programs: Array<{ id: string; name: string }>;
  courses: Array<{
    id: string;
    title: string;
    programId: string;
    publishStatus: string;
    level: CourseLevel;
  }>;
  paths: LearningPath[];
  tests: PlacementTest[];
}

export interface BankQuestion {
  id: string;
  programId: string;
  topic: string;
  question: QuizQuestionDraft;
}

export interface GuidanceCourse {
  id: string;
  title: string;
  summary: string;
  level: CourseLevel;
  open: boolean;
  cohortId: string | null;
  progressPercent: number;
  state: "completed" | "in_progress" | "not_started";
}

export interface MyGuidance {
  available: boolean;
  paths: Array<{
    id: string;
    title: string;
    description: string;
    programName: string;
    courses: GuidanceCourse[];
  }>;
  tests: Array<{
    programId: string;
    programName: string;
    title: string;
    questionCount: number;
    result: {
      percent: number;
      level: CourseLevel;
      takenAt: string;
      retakeAt: string;
      suggestions: GuidanceCourse[];
    } | null;
  }>;
}

const BASE = "/guidance";
type SavedQuestion = Record<string, unknown>;

export const guidanceApi = {
  getSetup: () => apiFetch<GuidanceSetup>(`${BASE}/setup`, { skipCache: true }),
  savePath: (id: string | null, path: Omit<LearningPath, "id">) =>
    apiFetch<{ id: string }>(id ? `${BASE}/paths/${id}` : `${BASE}/paths`, {
      method: id ? "PUT" : "POST",
      body: path,
    }),
  deletePath: (id: string) => apiFetch(`${BASE}/paths/${id}`, { method: "DELETE" }),
  saveTest: (
    programId: string,
    test: Omit<PlacementTest, "programId" | "results" | "questions"> & {
      questions: SavedQuestion[];
    }
  ) => apiFetch(`${BASE}/starting-tests/${programId}`, { method: "PUT", body: test }),
  listQuestions: (cohortId?: string) =>
    apiFetch<{ available: boolean; items: BankQuestion[] }>(
      `${BASE}/questions${cohortId ? `?cohortId=${encodeURIComponent(cohortId)}` : ""}`,
      { skipCache: true }
    ),
  addQuestions: (input: {
    programId?: string;
    cohortId?: string;
    topic: string;
    questions: SavedQuestion[];
  }) =>
    apiFetch<{ added: number; skipped: number }>(`${BASE}/questions`, {
      method: "POST",
      body: input,
    }),
  updateQuestion: (id: string, topic: string, question: SavedQuestion) =>
    apiFetch(`${BASE}/questions/${id}`, { method: "PUT", body: { topic, question } }),
  deleteQuestion: (id: string) => apiFetch(`${BASE}/questions/${id}`, { method: "DELETE" }),

  /** Kept on this device for this learner; cleared together with their other learning data. */
  getMine: (userId?: string) =>
    apiFetch<MyGuidance>(
      `${BASE}/mine`,
      userId ? { entity: "learning", userScope: userId } : { skipCache: true }
    ),
  getTestQuestions: (programId: string) =>
    apiFetch<{ title: string; questions: StudentQuizQuestion[] }>(
      `${BASE}/starting-tests/${programId}`,
      { skipCache: true }
    ),
  submitTest: (programId: string, answers: Record<string, unknown>) =>
    apiFetch<PlacementOutcome>(
      `${BASE}/starting-tests/${programId}/answers`,
      { method: "POST", body: { answers } }
    ),
};
