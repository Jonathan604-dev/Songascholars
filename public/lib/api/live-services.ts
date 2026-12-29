// Phase 10: Live backend API service adapters wired to apiFetch + IndexedDB SWR cache + Socket.IO hygiene.
import type { QuizReviewEntry } from "@/features/assessment/QuizReviewList";
import type { StudentQuizQuestion } from "@/features/student/useStudentWorkspace";
import { apiFetch } from "./client";
import { clearPrivateIndexedDbCache } from "../cache/idb-cache";
import {
  reconnectRealtimeSocket,
  disconnectAndResetRealtime,
} from "../realtime/socket-client";

export const liveAuthApi = {
  async register(payload: Record<string, unknown>) {
    return apiFetch("/auth/register", { method: "POST", body: payload });
  },
  async verifyEmail(token: string) {
    return apiFetch("/auth/verify-email", { method: "POST", body: { token } });
  },
  async login(email: string, password: string, rememberMe = false) {
    const res = await apiFetch<{ user: Record<string, unknown>; csrfToken: string }>(
      "/auth/login",
      {
        method: "POST",
        body: { email, password, rememberMe },
      }
    );
    await clearPrivateIndexedDbCache();
    reconnectRealtimeSocket();
    return res;
  },
  async logout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } finally {
      await disconnectAndResetRealtime();
    }
  },
  async logoutAll() {
    try {
      await apiFetch("/auth/logout-all", { method: "POST" });
    } finally {
      await disconnectAndResetRealtime();
    }
  },
  async me() {
    return apiFetch<{
      user: Record<string, unknown>;
      assignedProgramIds: string[];
      permissions: Record<string, unknown>;
    }>("/auth/me", { skipCache: true });
  },
  async forgotPassword(email: string) {
    return apiFetch("/auth/forgot-password", { method: "POST", body: { email } });
  },
  async resetPassword(token: string, newPassword: string) {
    return apiFetch("/auth/reset-password", {
      method: "POST",
      body: { token, newPassword },
    });
  },
};

export const livePublicApi = {
  getBootstrap: () =>
    apiFetch("/public/bootstrap", { entity: "cms", userScope: "public" }),
  getPrograms: () =>
    apiFetch("/public/programs", { entity: "programs", userScope: "public" }),
  getProgramBySlug: (slug: string) =>
    apiFetch(`/public/programs/${slug}`, { entity: "programs", userScope: "public" }),
  getOpportunities: (query = "") =>
    apiFetch(`/public/opportunities${query}`, {
      entity: "opportunities",
      userScope: "public",
    }),
  /** Every open course. The server returns at most 50 at a time. */
  async getAllOpportunities(): Promise<{ items: unknown[] }> {
    const pageSize = 50;
    const items: unknown[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const res = (await livePublicApi.getOpportunities(
        `?page=${page}&pageSize=${pageSize}`
      )) as { items?: unknown[] };
      const batch = res.items ?? [];
      items.push(...batch);
      if (batch.length < pageSize) break;
    }
    return { items };
  },
  getEvents: (query = "") =>
    apiFetch(`/public/events${query}`, { entity: "events", userScope: "public" }),
  getNews: (query = "") =>
    apiFetch(`/public/news${query}`, { entity: "cms", userScope: "public" }),
  getNewsBySlug: (slug: string) =>
    apiFetch<Record<string, unknown>>(`/public/news/${encodeURIComponent(slug)}`, {
      entity: "cms",
      userScope: "public",
    }),
  getEventBySlug: (slug: string) =>
    apiFetch<Record<string, unknown>>(`/public/events/${encodeURIComponent(slug)}`, {
      entity: "events",
      userScope: "public",
    }),
  getOpportunityBySlug: (slug: string) =>
    apiFetch<Record<string, unknown>>(
      `/public/opportunities/${encodeURIComponent(slug)}`,
      { entity: "opportunities", userScope: "public" }
    ),
  getShopProducts: () =>
    apiFetch("/public/shop/products", { entity: "shop", userScope: "public" }),
  getFaq: () =>
    apiFetch("/public/faq", { entity: "cms", userScope: "public" }),
  submitContact: (payload: Record<string, unknown>) =>
    apiFetch("/public/contact", { method: "POST", body: payload }),
  subscribeNewsletter: (email: string) =>
    apiFetch("/public/newsletter/subscribe", {
      method: "POST",
      body: { email, consent: true },
    }),
  unsubscribeNewsletter: (token: string) =>
    apiFetch("/public/newsletter/unsubscribe", { method: "POST", body: { token } }),
  registerEvent: (slug: string, payload: Record<string, unknown>) =>
    apiFetch(`/public/events/${slug}/register`, {
      method: "POST",
      entity: "events",
      body: payload,
    }),
  notifyMe: (slug: string, email: string) =>
    apiFetch(`/public/opportunities/${slug}/notify-me`, {
      method: "POST",
      body: { email },
    }),
};

export const liveApplicationsApi = {
  listMine: (userId: string) =>
    apiFetch("/applications/mine", { entity: "applications", userScope: userId }),
  getMyGuardian: (userId: string) =>
    apiFetch<{
      guardian: {
        guardianName: string;
        relationship: string;
        guardianPhone: string;
        consentGiven: boolean;
      } | null;
    }>("/applications/my-guardian", {
      entity: "applications",
      userScope: userId,
      skipCache: true,
    }),
  getById: <T = Record<string, unknown>>(id: string, userId: string) =>
    apiFetch<T>(`/applications/${id}`, {
      entity: "applications",
      userScope: userId,
      skipCache: true,
    }),
  /** Saves an audit record before a minor's hidden details are shown. */
  recordMinorDataAccess: (target: { applicationId: string } | { participantId: string }) =>
    apiFetch<{ recorded: boolean }>("/applications/minor-data-access", {
      method: "POST",
      entity: "audit",
      body: target,
    }),
  createDraft: (opportunityId: string) =>
    apiFetch<{ id: string; reference: string; status: string }>("/applications", {
      method: "POST",
      entity: "applications",
      body: { opportunityId },
    }),
  updateDraft: (id: string, patch: Record<string, unknown>) =>
    apiFetch(`/applications/${id}`, {
      method: "PATCH",
      entity: "applications",
      body: patch,
    }),
  submit: (id: string) =>
    apiFetch<{ id: string; reference: string; status: string }>(`/applications/${id}/submit`, {
      method: "POST",
      entity: "applications",
      body: { declarationAccepted: true },
    }),
  withdraw: (id: string, reason?: string) =>
    apiFetch(`/applications/${id}/withdraw`, {
      method: "POST",
      entity: "applications",
      body: reason ? { reason } : {},
    }),
  decide: (id: string, status: string, note?: string) =>
    apiFetch(`/applications/${id}/decision`, {
      method: "POST",
      entity: "applications",
      body: { status, ...(note ? { note } : {}) },
    }),
  recommend: (id: string, recommendation: "accept" | "reject" | "waitlist", reason: string) =>
    apiFetch(`/applications/${id}/recommend`, {
      method: "POST",
      entity: "applications",
      body: { recommendation, reason },
    }),
  addNote: (id: string, note: string, visibleToApplicant = false) =>
    apiFetch(`/applications/${id}/notes`, {
      method: "POST",
      entity: "applications",
      body: { note, visibleToApplicant },
    }),
  /** Without a class, the applicant joins the class of the course they applied for. */
  enroll: (id: string, cohortId?: string) =>
    apiFetch(`/applications/${id}/enroll`, {
      method: "POST",
      entity: "applications",
      body: { cohortId },
    }),
};

/** Mentor portal: workspace snapshot + the learning endpoints mentors write to. */
export const liveMentorApi = {
  getWorkspace: <T = Record<string, unknown>>(userId: string) =>
    apiFetch<T>("/learning/mentor/workspace", {
      entity: "learning",
      userScope: userId,
      skipCache: true,
    }),
  createSession: (body: Record<string, unknown>) =>
    apiFetch<{ id?: string }>("/learning/sessions", { method: "POST", entity: "learning", body }),
  updateSession: (id: string, body: Record<string, unknown>) =>
    apiFetch(`/learning/sessions/${id}`, { method: "PATCH", entity: "learning", body }),
  saveAttendance: (
    sessionId: string,
    records: Array<{ participantId: string; status: string; note?: string }>
  ) =>
    apiFetch(`/learning/sessions/${sessionId}/attendance/batch`, {
      method: "PUT",
      entity: "learning",
      body: { records },
    }),
  createMaterial: (body: Record<string, unknown>) =>
    apiFetch<{ id?: string }>("/learning/materials", { method: "POST", entity: "learning", body }),
  updateMaterial: (id: string, body: Record<string, unknown>) =>
    apiFetch(`/learning/materials/${id}`, { method: "PATCH", entity: "learning", body }),
  deleteMaterial: (id: string) =>
    apiFetch(`/learning/materials/${id}`, { method: "DELETE", entity: "learning" }),
  createAssignment: (body: Record<string, unknown>) =>
    apiFetch<{ id?: string }>("/learning/assignments", { method: "POST", entity: "learning", body }),
  gradeSubmission: (
    id: string,
    score: number,
    feedback?: string,
    status: "graded" | "returned_for_revision" = "graded"
  ) =>
    apiFetch(`/learning/submissions/${id}/grade`, {
      method: "PATCH",
      entity: "learning",
      body: { score, status, ...(feedback ? { feedback } : {}) },
    }),
  createAssessment: (body: Record<string, unknown>) =>
    apiFetch<{ id?: string }>("/learning/assessments", { method: "POST", entity: "learning", body }),
  sendMessage: (recipientId: string, subject: string, body: string) =>
    apiFetch<{ id?: string; created_at?: string }>("/learning/messages", {
      method: "POST",
      entity: "learning",
      body: { recipientId, subject, body },
    }),
};

export interface LiveDocumentRow {
  id: string;
  owner_id: string;
  application_id: string | null;
  transaction_id: string | null;
  submission_id: string | null;
  file_name: string;
  size_bytes: number | string;
  mime_type: string;
  category: string;
  upload_status: string;
  created_at: string;
  /** Part of a sent application or assignment, so it cannot be deleted. */
  in_use?: boolean;
  /** The course applied for, or the assignment, this file was added to. */
  used_in?: string | null;
}

export const liveDocumentsApi = {
  listMine: (userId: string, skipCache = false) =>
    apiFetch<{ documents: LiveDocumentRow[] }>("/media/documents", {
      entity: "documents",
      userScope: userId,
      skipCache,
    }),
  remove: (id: string) =>
    apiFetch<{ deleted: true }>(`/media/documents/${id}`, {
      method: "DELETE",
      entity: "documents",
    }),
};

export const liveNotificationsApi = {
  list: <T = { items: Array<Record<string, unknown>> }>(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/notifications", {
      entity: "notifications",
      userScope: userId,
      skipCache,
    }),
  markRead: (id: string) =>
    apiFetch(`/notifications/${id}/read`, {
      method: "PATCH",
      entity: "notifications",
    }),
  markAllRead: () =>
    apiFetch("/notifications/read-all", {
      method: "POST",
      entity: "notifications",
    }),
};

export const liveLearningApi = {
  getStudentWorkspace: <T = Record<string, unknown>>(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/learning/student/workspace", {
      entity: "learning",
      userScope: userId,
      skipCache,
    }),
  enrollInCourse: (opportunityId: string, confirmEligibility = false) =>
    apiFetch<{
      enrolled: boolean;
      cohortId: string;
      cohortName: string;
      programName: string;
    }>(`/learning/courses/${opportunityId}/enroll`, {
      method: "POST",
      entity: "learning",
      body: { confirmEligibility },
    }),
  completeMaterial: (materialId: string) =>
    apiFetch<{ materialId: string; completed: boolean; progressPercent: number }>(
      `/learning/materials/${materialId}/complete`,
      {
        method: "POST",
        entity: "learning",
      }
    ),
  submitAssignment: (
    assignmentId: string,
    answer: { textResponse?: string; documentId?: string }
  ) =>
    apiFetch(`/learning/assignments/${assignmentId}/submit`, {
      method: "POST",
      entity: "learning",
      body: answer,
    }),
  startQuiz: (quizId: string) =>
    apiFetch<{ secondsRemaining: number | null; questions: StudentQuizQuestion[] }>(
      `/learning/quizzes/${quizId}/start`,
      { method: "POST", entity: "learning" }
    ),
  attemptQuiz: (quizId: string, answers: Record<string, unknown>) =>
    apiFetch<{
      attemptId: string | null;
      resultsReleased?: boolean;
      answersReleased?: boolean;
      score: number;
      maxScore: number;
      percent: number;
      passed: boolean;
      gradingStatus?: string;
      review: QuizReviewEntry[];
    }>(`/learning/quizzes/${quizId}/attempt`, {
      method: "POST",
      entity: "learning",
      body: { answers },
    }),
  sendDirectMessage: (payload: { recipientId: string; body: string }) =>
    apiFetch("/learning/messages", {
      method: "POST",
      entity: "messages",
      body: payload,
    }),
  /** Marks everything this person wrote to me as read. */
  markConversationRead: (peerId: string) =>
    apiFetch<{ marked: number }>(`/learning/messages/from/${peerId}/read`, {
      method: "POST",
      entity: "messages",
    }),
  listDirectMessages: <T = { items: Array<Record<string, unknown>> }>(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/learning/messages", {
      entity: "messages",
      userScope: userId,
      skipCache,
    }),
  listMessageContacts: <
    T = {
      items: Array<{
        id: string;
        name: string;
        email: string;
        role: string;
        label: string;
      }>;
    },
  >(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/learning/messages/contacts", {
      entity: "messages",
      userScope: userId,
      skipCache,
    }),
  listMyCohorts: (userId: string) =>
    apiFetch("/learning/cohorts/mine", { entity: "learning", userScope: userId }),
  listSessions: (userId: string, cohortId: string) =>
    apiFetch(`/learning/sessions?cohortId=${cohortId}`, {
      entity: "learning",
      userScope: userId,
    }),
  batchAttendance: (sessionId: string, records: unknown[]) =>
    apiFetch(`/learning/sessions/${sessionId}/attendance/batch`, {
      method: "PUT",
      entity: "learning",
      body: { records },
    }),
  submitFeedback: (payload: Record<string, unknown>) =>
    apiFetch("/learning/feedback", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  toggleLessonBookmark: (lessonId: string) =>
    apiFetch<{ lessonId: string; bookmarked: boolean }>(
      `/learning/materials/${lessonId}/bookmark`,
      {
        method: "POST",
        entity: "learning",
      }
    ),
  saveLessonNote: (lessonId: string, content: string) =>
    apiFetch<{ lessonId: string; content: string; updatedAt: string }>(
      `/learning/materials/${lessonId}/note`,
      {
        method: "PUT",
        entity: "learning",
        body: { content },
      }
    ),
  getDocumentDownloadUrl: (documentId: string) =>
    apiFetch<{ downloadUrl: string; fileName: string }>(
      `/media/documents/${documentId}/download-url`,
      { skipCache: true }
    ),
  evaluateCourseCompletion: (cohortId: string) =>
    apiFetch<{
      cohortId: string;
      eligible: boolean;
      /** Everything is done, but a teacher still has to mark something. */
      waitingForTeacher: boolean;
      justIssued: boolean;
      rules: { minOverallScore: number };
      metrics: { overallScore: number };
      checks: Array<{ key: string; label: string; passed: boolean; detail: string }>;
      certificate: { id: string; verificationCode: string; status: string } | null;
    }>(`/learning/cohorts/${cohortId}/evaluate-completion`, {
      method: "POST",
      entity: "learning",
    }),
  verifyCertificate: (code: string) =>
    apiFetch<{
      valid: boolean;
      verificationCode: string;
      status?: string;
      learnerName?: string;
      courseTitle?: string;
      programName?: string;
      issuedAt?: string;
      organization?: string;
      message?: string;
    }>(`/public/certificates/verify/${encodeURIComponent(code)}`, {
      skipCache: true,
    }),
};

export const liveFinanceApi = {
  getOverview: (userId: string) =>
    apiFetch("/finance/overview", { entity: "finance", userScope: userId }),
  createTransaction: (payload: Record<string, unknown>) =>
    apiFetch("/finance/transactions", {
      method: "POST",
      entity: "finance",
      body: payload,
    }),
  recordScrunchieSale: (payload: Record<string, unknown>) =>
    apiFetch("/finance/sales", {
      method: "POST",
      entity: "finance",
      body: payload,
    }),
};

export const liveCoordinatorApi = {
  getOverview: <T = Record<string, unknown>>(userId: string, skipCache = false) =>
    apiFetch<T>("/programs/coordinator/overview", {
      entity: "programs",
      userScope: userId,
      skipCache,
    }),
  getWorkspace: <T = Record<string, unknown>>(userId: string, skipCache = false) =>
    apiFetch<T>("/programs/coordinator/workspace", {
      entity: "programs",
      userScope: userId,
      skipCache,
    }),
  getCoursesSummary: <T = Record<string, unknown>>(
    userId: string,
    skipCache = false,
    programId?: string | null
  ) =>
    apiFetch<T>(`/programs/coordinator/courses/summary${programId ? `?programId=${programId}` : ""}`, {
      entity: "opportunities",
      userScope: userId,
      skipCache,
    }),
  getCourseAnalytics: <T = Record<string, unknown>>(params?: {
    programId?: string;
    cohortId?: string;
    from?: string;
    to?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.programId) qs.set("programId", params.programId);
    if (params?.cohortId) qs.set("cohortId", params.cohortId);
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<T>(`/programs/coordinator/courses/analytics${suffix}`, {
      entity: "programs",
      skipCache: true,
    });
  },
  getMentors: <T = Record<string, unknown>>(userId: string, skipCache = false) =>
    apiFetch<T>("/programs/coordinator/mentors", {
      entity: "learning",
      userScope: userId,
      skipCache,
    }),
  createMentor: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    country?: string;
    password: string;
    cohortId?: string;
  }) =>
    apiFetch("/programs/coordinator/mentors", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  toggleMentorAssignment: (payload: {
    cohortId: string;
    mentorId: string;
    assign: boolean;
  }) =>
    apiFetch("/programs/coordinator/mentors/assignment", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateEnrollment: (
    enrollmentId: string,
    patch: { status?: string; progressPercent?: number }
  ) =>
    apiFetch(`/programs/coordinator/enrollments/${enrollmentId}`, {
      method: "PATCH",
      entity: "learning",
      body: patch,
    }),
  createCohort: (payload: Record<string, unknown>) =>
    apiFetch("/programs/cohorts", {
      method: "POST",
      entity: "programs",
      body: payload,
    }),
  createOpportunity: (payload: Record<string, unknown>) =>
    apiFetch("/programs/opportunities", {
      method: "POST",
      entity: "opportunities",
      body: payload,
    }),
  updateOpportunity: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/programs/opportunities/${id}`, {
      method: "PATCH",
      entity: "opportunities",
      body: payload,
    }),
  updateActivityStatus: (
    id: string,
    payload: { status: "active" | "planned" | "completed"; plannedYear?: number | null }
  ) =>
    apiFetch(`/programs/activities/${id}/status`, {
      method: "PATCH",
      entity: "programs",
      body: payload,
    }),
  createEvent: (payload: Record<string, unknown>) =>
    apiFetch("/cms/events", {
      method: "POST",
      entity: "events",
      body: payload,
    }),
  updateEvent: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/cms/events/${id}`, {
      method: "PATCH",
      entity: "events",
      body: payload,
    }),
  deleteEvent: (id: string) =>
    apiFetch(`/cms/events/${id}`, {
      method: "DELETE",
      entity: "events",
    }),
  getEventRegistrations: <T = { items: Array<Record<string, unknown>> }>(id: string) =>
    apiFetch<T>(`/cms/events/${id}/registrations`, {
      entity: "events",
      skipCache: true,
    }),
  createSession: (payload: Record<string, unknown>) =>
    apiFetch("/learning/sessions", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateSession: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/learning/sessions/${id}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  upsertBatchAttendance: (
    sessionId: string,
    records: Array<{
      participantId: string;
      status: "present" | "absent" | "late" | "excused";
      note?: string;
    }>
  ) =>
    apiFetch(`/learning/sessions/${sessionId}/attendance/batch`, {
      method: "PUT",
      entity: "learning",
      body: { records },
    }),
  createAnnouncement: (payload: Record<string, unknown>) =>
    apiFetch("/learning/announcements", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  listMaterials: <T = { items: Array<Record<string, unknown>> }>(
    cohortId: string
  ) =>
    apiFetch<T>(`/learning/materials?cohortId=${encodeURIComponent(cohortId)}`, {
      entity: "learning",
      skipCache: true,
    }),
  createMaterial: (payload: {
    cohortId: string;
    chapterId?: string;
    title: string;
    type:
      | "video"
      | "text"
      | "pdf"
      | "slides"
      | "practical"
      | "link"
      | "mixed"
      | "document";
    category?: string;
    url?: string;
    mediaId?: string;
    moduleName?: string;
    lessonOrder?: number;
    description?: string;
    contentMarkdown?: string;
    videoThumbnailUrl?: string;
    videoTranscript?: string;
    videoCaptionsUrl?: string;
    practicalInstructions?: string;
    learningObjectives?: string[];
    isLocked?: boolean;
    durationMinutes?: number;
  }) =>
    apiFetch("/learning/materials", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateMaterial: (
    materialId: string,
    payload: {
      chapterId?: string | null;
      title?: string;
      type?:
        | "video"
        | "text"
        | "pdf"
        | "slides"
        | "practical"
        | "link"
        | "mixed"
        | "document";
      category?: string;
      url?: string | null;
      mediaId?: string | null;
      moduleName?: string;
      lessonOrder?: number;
      description?: string | null;
      contentMarkdown?: string | null;
      videoThumbnailUrl?: string | null;
      videoTranscript?: string | null;
      videoCaptionsUrl?: string | null;
      practicalInstructions?: string | null;
      learningObjectives?: string[];
      isLocked?: boolean;
      durationMinutes?: number | null;
    }
  ) =>
    apiFetch(`/learning/materials/${materialId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  duplicateMaterial: (materialId: string) =>
    apiFetch(`/learning/materials/${materialId}/duplicate`, {
      method: "POST",
      entity: "learning",
    }),
  reorderMaterials: (
    cohortId: string,
    orderedIds: string[],
    chapterId?: string
  ) =>
    apiFetch("/learning/materials/reorder", {
      method: "PATCH",
      entity: "learning",
      body: { cohortId, orderedIds, ...(chapterId ? { chapterId } : {}) },
    }),
  deleteMaterial: (materialId: string) =>
    apiFetch(`/learning/materials/${materialId}`, {
      method: "DELETE",
      entity: "learning",
    }),
  presignMediaUpload: (payload: {
    purpose: "public_media" | "document";
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    category: string;
    alt?: string;
  }) =>
    apiFetch<{
      recordId: string;
      uploadUrl: string;
      publicUrl?: string;
      bucket: string;
      s3Key: string;
      expiresIn: number;
    }>("/media/presign-upload", {
      method: "POST",
      body: payload,
    }),
  confirmMediaUpload: (payload: {
    purpose: "public_media" | "document";
    recordId: string;
  }) =>
    apiFetch<{ id: string; url?: string }>("/media/confirm-upload", {
      method: "POST",
      body: payload,
    }),
  getDocumentDownloadUrl: (documentId: string) =>
    apiFetch<{ downloadUrl: string; fileName: string; expiresIn: number }>(
      `/media/documents/${documentId}/download-url`,
      { skipCache: true }
    ),
  listLessonResources: <T = { items: Array<Record<string, unknown>> }>(
    lessonId: string
  ) =>
    apiFetch<T>(`/learning/lessons/${lessonId}/resources`, {
      entity: "learning",
      skipCache: true,
    }),
  createLessonResource: (
    lessonId: string,
    payload: {
      fileName: string;
      description?: string;
      fileType: string;
      sizeBytes?: number;
      url?: string;
      mediaId?: string;
      documentId?: string;
      allowDownload?: boolean;
    }
  ) =>
    apiFetch(`/learning/lessons/${lessonId}/resources`, {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateLessonResource: (
    resourceId: string,
    payload: {
      fileName?: string;
      description?: string | null;
      allowDownload?: boolean;
    }
  ) =>
    apiFetch(`/learning/resources/${resourceId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  deleteLessonResource: (resourceId: string) =>
    apiFetch(`/learning/resources/${resourceId}`, {
      method: "DELETE",
      entity: "learning",
    }),
  listQuizzes: <T = { items: Array<Record<string, unknown>> }>(
    cohortId: string
  ) =>
    apiFetch<T>(`/learning/quizzes?cohortId=${encodeURIComponent(cohortId)}`, {
      entity: "learning",
      skipCache: true,
    }),
  createQuiz: (payload: Record<string, unknown>) =>
    apiFetch("/learning/quizzes", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateQuiz: (quizId: string, payload: Record<string, unknown>) =>
    apiFetch(`/learning/quizzes/${quizId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  deleteQuiz: (quizId: string) =>
    apiFetch(`/learning/quizzes/${quizId}`, {
      method: "DELETE",
      entity: "learning",
    }),
  listQuizResults: <T = { items: Array<Record<string, unknown>> }>(
    quizId: string
  ) =>
    apiFetch<T>(`/learning/quizzes/${quizId}/results`, {
      entity: "learning",
      skipCache: true,
    }),
  gradeQuizAttempt: (
    attemptId: string,
    payload: { score: number; feedback?: string }
  ) =>
    apiFetch(`/learning/quiz-attempts/${attemptId}/grade`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  listAssignments: <T = { items: Array<Record<string, unknown>> }>(
    cohortId: string
  ) =>
    apiFetch<T>(`/learning/assignments?cohortId=${encodeURIComponent(cohortId)}`, {
      entity: "learning",
      skipCache: true,
    }),
  createAssignment: (payload: Record<string, unknown>) =>
    apiFetch("/learning/assignments", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateAssignment: (assignmentId: string, payload: Record<string, unknown>) =>
    apiFetch(`/learning/assignments/${assignmentId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  deleteAssignment: (assignmentId: string) =>
    apiFetch(`/learning/assignments/${assignmentId}`, {
      method: "DELETE",
      entity: "learning",
    }),
  listAssignmentSubmissions: <T = { items: Array<Record<string, unknown>> }>(
    assignmentId: string
  ) =>
    apiFetch<T>(`/learning/assignments/${assignmentId}/submissions`, {
      entity: "learning",
      skipCache: true,
    }),
  gradeSubmission: (
    submissionId: string,
    payload: {
      score: number;
      feedback?: string;
      feedbackDocumentId?: string | null;
      rubricScores?: Record<string, number>;
      status?: "graded" | "returned_for_revision" | "under_review";
    }
  ) =>
    apiFetch(`/learning/submissions/${submissionId}/grade`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  getCourseStructure: <T = Record<string, unknown>>(courseId: string) =>
    apiFetch<T>(`/programs/courses/${courseId}/structure`, {
      entity: "programs",
      skipCache: true,
    }),
  generateCourseAiDraft: <T = Record<string, unknown>>(payload: {
    mode:
      | "full_course"
      | "chapters"
      | "lesson_content"
      | "quiz_questions"
      | "assignment";
    programName: string;
    topic: string;
    level?: string;
    durationLabel?: string;
    moduleCount?: number;
    notes?: string;
    chapterTitle?: string;
    lessonTitle?: string;
    questionCount?: number;
  }) =>
    apiFetch<T>("/programs/courses/ai-draft", {
      method: "POST",
      body: payload,
    }),
  extractSyllabusText: (payload: { fileName: string; mimeType: string; dataBase64: string }) =>
    apiFetch<{ text: string; fileName: string }>("/programs/courses/syllabus-text", {
      method: "POST",
      body: payload,
    }),
  updateCoursePublishStatus: (
    courseId: string,
    publishStatus: "draft" | "under_review" | "published" | "unpublished" | "archived",
    note?: string
  ) =>
    apiFetch(`/programs/courses/${courseId}/publish-status`, {
      method: "PATCH",
      entity: "opportunities",
      body: { publishStatus, ...(note?.trim() ? { note: note.trim() } : {}) },
    }),
  duplicateCourse: (courseId: string) =>
    apiFetch<{
      id: string;
      title: string;
      copied: { chapters: number; lessons: number; quizzes: number; assignments: number };
    }>(`/programs/courses/${courseId}/duplicate`, {
      method: "POST",
      entity: "opportunities",
      body: {},
    }),
  deleteCourse: (courseId: string) =>
    apiFetch(`/programs/courses/${courseId}`, {
      method: "DELETE",
      entity: "opportunities",
    }),
  listCertificatesQueue: <T = Record<string, unknown>>(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/learning/certificates/admin-queue", {
      entity: "learning",
      userScope: userId,
      skipCache,
    }),
  getAssessmentsHub: <T = Record<string, unknown>>(
    userId: string,
    skipCache = false
  ) =>
    apiFetch<T>("/learning/assessments/admin-hub", {
      entity: "learning",
      userScope: userId,
      skipCache,
    }),
  approveLearnerCertificate: (payload: {
    participantId: string;
    cohortId: string;
  }) =>
    apiFetch<{
      id: string;
      status: string;
      verificationCode: string;
      issuedAt: string;
    }>("/learning/certificates/approve-learner", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  listChapters: <T = { items: Array<Record<string, unknown>> }>(
    cohortId: string
  ) =>
    apiFetch<T>(`/learning/chapters?cohortId=${encodeURIComponent(cohortId)}`, {
      entity: "learning",
      skipCache: true,
    }),
  createChapter: (payload: {
    cohortId: string;
    title: string;
    description?: string;
    coverImageUrl?: string;
    learningObjectives?: string[];
    chapterOrder?: number;
  }) =>
    apiFetch("/learning/chapters", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateChapter: (
    chapterId: string,
    payload: {
      title?: string;
      description?: string | null;
      coverImageUrl?: string | null;
      learningObjectives?: string[];
      chapterOrder?: number;
    }
  ) =>
    apiFetch(`/learning/chapters/${chapterId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  deleteChapter: (chapterId: string) =>
    apiFetch(`/learning/chapters/${chapterId}`, {
      method: "DELETE",
      entity: "learning",
    }),
  reorderChapters: (cohortId: string, orderedIds: string[]) =>
    apiFetch("/learning/chapters/reorder", {
      method: "PATCH",
      entity: "learning",
      body: { cohortId, orderedIds },
    }),
};

export const liveProfileApi = {
  requestDeactivation: () =>
    apiFetch<{ requestId: string; status: "requested" }>("/users/me/deactivation-request", {
      method: "POST",
    }),
  getProfile: () =>
    apiFetch<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string | null;
      country: string | null;
      education_level: string | null;
      school_or_institution: string | null;
      bio: string | null;
      avatar_url: string | null;
      deletion_requested_at: string | null;
      role: string;
      status: string;
    }>("/users/me/profile", { skipCache: true }),
  requestDeletion: () =>
    apiFetch<{ requestedAt: string; alreadyRequested: boolean }>(
      "/users/me/deletion-request",
      { method: "POST" }
    ),
  updateProfile: (patch: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    country?: string;
    educationLevel?: string;
    schoolOrInstitution?: string;
    bio?: string;
    /** A small picture as a data URL; empty removes the photo. */
    avatarUrl?: string;
  }) =>
    apiFetch<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string | null;
      country: string | null;
      education_level: string | null;
      school_or_institution: string | null;
      bio: string | null;
      avatar_url: string | null;
    }>("/users/me/profile", {
      method: "PATCH",
      body: patch,
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>("/users/me/password", {
      method: "POST",
      body: { currentPassword, newPassword },
    }),
  getSettings: () =>
    apiFetch<{
      preferences: {
        notificationPreferences: Record<
          "Application" | "Training" | "Event" | "System" | "Message" | "Finance",
          boolean
        >;
        compactTables: boolean;
        reducedMotion: boolean;
        emailDigestEnabled: boolean;
        themeMode?: "light" | "dark";
        updatedAt: string | null;
      };
      activeSessions: {
        id: string;
        ipAddress: string;
        userAgent: string;
        rememberMe: boolean;
        createdAt: string;
        expiresAt: string;
      }[];
      account: {
        email: string;
        role: string;
        status: string;
        lastLoginAt: string | null;
        assignedPrograms: { id: string; name: string }[];
      };
    }>("/users/me/settings", { skipCache: true }),
  updateSettings: (patch: {
    notificationPreferences?: Partial<
      Record<
        "Application" | "Training" | "Event" | "System" | "Message" | "Finance",
        boolean
      >
    >;
    compactTables?: boolean;
    reducedMotion?: boolean;
    emailDigestEnabled?: boolean;
    themeMode?: "light" | "dark";
  }) =>
    apiFetch<{
      notificationPreferences: Record<
        "Application" | "Training" | "Event" | "System" | "Message" | "Finance",
        boolean
      >;
      compactTables: boolean;
      reducedMotion: boolean;
      emailDigestEnabled: boolean;
      themeMode?: "light" | "dark";
      updatedAt: string;
    }>("/users/me/settings", {
      method: "PATCH",
      body: patch,
    }),
};

export const liveAdminApi = {
  listUsers: (userId: string) =>
    apiFetch("/admin/users", { entity: "users", userScope: userId }),
  getRoleMatrix: (userId: string) =>
    apiFetch("/admin/roles/matrix", { entity: "permissions", userScope: userId }),
  updateRoleMatrix: (entries: unknown[]) =>
    apiFetch("/admin/roles/matrix", {
      method: "PUT",
      entity: "permissions",
      body: { entries },
    }),
  listAuditLogs: (userId: string, query = "") =>
    apiFetch(`/admin/audit-logs${query}`, { entity: "audit", userScope: userId }),
  exportBackup: () =>
    apiFetch("/admin/backup/export", { method: "POST", skipCache: true }),
};
