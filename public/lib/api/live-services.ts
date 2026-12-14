// Phase 10: Live backend API service adapters wired to apiFetch + IndexedDB SWR cache + Socket.IO hygiene.
import { apiFetch } from "./client";
import { clearPrivateIndexedDbCache } from "../cache/idb-cache";
import {
  connectRealtimeSocket,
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
    connectRealtimeSocket();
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
  getEvents: (query = "") =>
    apiFetch(`/public/events${query}`, { entity: "events", userScope: "public" }),
  getNews: (query = "") =>
    apiFetch(`/public/news${query}`, { entity: "cms", userScope: "public" }),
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
  createDraft: (opportunityId: string) =>
    apiFetch("/applications", {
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
    apiFetch(`/applications/${id}/submit`, {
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
  enroll: (id: string, cohortId: string) =>
    apiFetch(`/applications/${id}/enroll`, {
      method: "POST",
      entity: "applications",
      body: { cohortId },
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
  completeMaterial: (materialId: string) =>
    apiFetch<{ materialId: string; completed: boolean; progressPercent: number }>(
      `/learning/materials/${materialId}/complete`,
      {
        method: "POST",
        entity: "learning",
      }
    ),
  submitAssignment: (assignmentId: string, textResponse: string) =>
    apiFetch(`/learning/assignments/${assignmentId}/submit`, {
      method: "POST",
      entity: "learning",
      body: { textResponse },
    }),
  attemptQuiz: (quizId: string, answers: Record<string, number>) =>
    apiFetch<{
      score: number;
      maxScore: number;
      percent: number;
      passed: boolean;
      review: Array<{
        questionId: string;
        selectedIndex: number | null;
        correctIndex: number;
        correct: boolean;
      }>;
    }>(`/learning/quizzes/${quizId}/attempt`, {
      method: "POST",
      entity: "learning",
      body: { answers },
    }),
  sendDirectMessage: (payload: {
    recipientId: string;
    subject: string;
    body: string;
  }) =>
    apiFetch("/learning/messages", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  markDirectMessageRead: (messageId: string) =>
    apiFetch(`/learning/messages/${messageId}/read`, {
      method: "PATCH",
      entity: "learning",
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
};

export const liveProfileApi = {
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
      role: string;
      status: string;
    }>("/users/me/profile", { skipCache: true }),
  updateProfile: (patch: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    country?: string;
    educationLevel?: string;
    schoolOrInstitution?: string;
    bio?: string;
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
