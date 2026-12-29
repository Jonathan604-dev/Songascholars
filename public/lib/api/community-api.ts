// Class feedback, skill marks, lesson questions, course reviews, events and leaving a course.
import { apiFetch } from "./client";

export interface MyClassFeedback {
  sessionId: string;
  rating: number;
  wentWell: string;
  couldImprove: string;
  anonymous: boolean;
}

export interface SkillMark {
  id: string;
  cohortId: string;
  courseTitle: string;
  date: string;
  scores: Partial<Record<SkillKey, number>>;
  notes: string;
  teacher: string;
}
export type SkillKey = "communication" | "leadership" | "teamwork" | "technicalOrPreparation";

export interface MyCommunity {
  classFeedback: MyClassFeedback[];
  skills: SkillMark[];
  /** False until the reviews table is installed. */
  reviewsOn: boolean;
  reviews: Array<{ courseId: string; rating: number; comment: string }>;
}

export interface CommunityPost {
  id: string;
  body: string;
  createdAt: string;
  name: string;
  fromTeam: boolean;
  mine: boolean;
}
export interface LessonQuestion extends CommunityPost {
  answers: CommunityPost[];
}
export interface StaffQuestion extends LessonQuestion {
  lessonTitle: string;
  courseTitle: string;
  programId: string;
}

export interface CourseReviews {
  total: number;
  average: number | null;
  items: Array<{ name: string; rating: number; comment: string; date: string }>;
}
export interface StaffReview {
  courseId: string;
  participantId: string;
  courseTitle: string;
  programId: string;
  name: string;
  rating: number;
  comment: string;
  hidden: boolean;
  date: string;
}

export interface ClassFeedbackAnswer {
  id: string;
  rating: number;
  wentWell: string;
  couldImprove: string;
  /** Null when the learner chose to hide it. */
  name: string | null;
}

export interface LearnerEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  mode: string;
  programName: string | null;
  cancelled: boolean;
  coming: boolean;
  placesLeft: number | null;
  mine: boolean;
}

const get = <T>(path: string, userId: string, skipCache: boolean, entity = "community") =>
  apiFetch<T>(`/community${path}`, { entity, userScope: userId, skipCache });
const send = (
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: Record<string, unknown>,
  entity = "community"
) => apiFetch(`/community${path}`, { method, entity, ...(body ? { body } : {}) });

export const communityApi = {
  mine: (userId: string, fresh = false) => get<MyCommunity>("/mine", userId, fresh),
  saveClassFeedback: (sessionId: string, body: Omit<MyClassFeedback, "sessionId">) =>
    send("PUT", `/classes/${sessionId}/feedback`, body),
  lessonQuestions: (lessonId: string, userId: string, fresh = false) =>
    get<{ available: boolean; items: LessonQuestion[] }>(
      `/lessons/${lessonId}/questions`,
      userId,
      fresh
    ),
  ask: (lessonId: string, body: string) => send("POST", `/lessons/${lessonId}/questions`, { body }),
  answer: (questionId: string, body: string) =>
    send("POST", `/questions/${questionId}/answers`, { body }),
  remove: (kind: "questions" | "answers", id: string) => send("DELETE", `/${kind}/${id}`),
  courseReviews: (courseId: string, userId: string, fresh = false) =>
    get<CourseReviews>(`/courses/${courseId}/reviews`, userId, fresh),
  saveReview: (courseId: string, body: { rating: number; comment: string }) =>
    send("PUT", `/courses/${courseId}/review`, body),
  leaveCourse: (cohortId: string) =>
    send("POST", `/classrooms/${cohortId}/leave`, undefined, "learning"),
  events: (userId: string, fresh = false) =>
    get<{ items: LearnerEvent[] }>("/events", userId, fresh, "events"),
  joinEvent: (id: string) => send("POST", `/events/${id}/place`, undefined, "events"),
  leaveEvent: (id: string) => send("DELETE", `/events/${id}/place`, undefined, "events"),

  // --- Staff ---
  classFeedbackTotals: (userId: string, fresh = false) =>
    get<{ items: Array<{ sessionId: string; answers: number; average: number }> }>(
      "/class-feedback",
      userId,
      fresh
    ),
  classFeedback: (sessionId: string, userId: string, fresh = false) =>
    get<{ items: ClassFeedbackAnswer[] }>(`/classes/${sessionId}/feedback`, userId, fresh),
  staffQuestions: (userId: string, fresh = false) =>
    get<{ available: boolean; items: StaffQuestion[] }>("/questions", userId, fresh),
  staffReviews: (userId: string, fresh = false) =>
    get<{ items: StaffReview[] }>("/reviews", userId, fresh),
  hideReview: (body: { courseId: string; participantId: string; hidden: boolean }) =>
    send("PATCH", "/reviews", body),
};
