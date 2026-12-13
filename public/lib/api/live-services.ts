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
    apiFetch<{ items: PublicCourseItem[] }>(`/public/opportunities${query}`, {
      entity: "opportunities",
      userScope: "public",
    }),
  getOpportunityBySlug: (slug: string) =>
    apiFetch<PublicCourseItem>(`/public/opportunities/${encodeURIComponent(slug)}`, {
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
  decide: (id: string, status: string, note?: string) =>
    apiFetch(`/applications/${id}/decision`, {
      method: "POST",
      entity: "applications",
      body: { status, ...(note ? { note } : {}) },
    }),
  enroll: (id: string, cohortId: string) =>
    apiFetch(`/applications/${id}/enroll`, {
      method: "POST",
      entity: "applications",
      body: { cohortId },
    }),
};

export const liveLearningApi = {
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

export interface CourseLessonItem {
  id: string;
  title: string;
  duration?: string;
  content: string;
  resourceUrl?: string;
}

export interface PublicCourseItem {
  id: string;
  slug: string;
  title: string;
  program_id: string;
  program_slug: string;
  program_name: string;
  activity_id: string;
  category: string;
  summary: string;
  description: string;
  eligibility: string[];
  benefits: string[];
  requirements: string[];
  age_min: number;
  age_max: number;
  gender_focus: "all" | "female";
  location: string;
  mode: "in_person" | "online" | "hybrid";
  opens_at: string;
  deadline: string;
  start_date: string | null;
  status: string;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  lessons: CourseLessonItem[];
}

export interface CoordinatorDashboardPayload {
  generatedAt: string;
  programs: Array<{
    id: string;
    slug: string;
    name: string;
    shortName: string;
    audience: string;
    description: string;
    mission: string;
    status: string;
    createdAt: string;
  }>;
  activities: Array<{
    id: string;
    programId: string;
    name: string;
    description: string;
    status: string;
    plannedYear: number | null;
    type: string;
  }>;
  cohorts: Array<{
    id: string;
    activityId: string;
    programId: string;
    activityName: string;
    name: string;
    startDate: string;
    endDate: string;
    location: string;
    capacity: number;
    status: string;
    enrolledCount: number;
    mentorCount: number;
  }>;
  opportunities: Array<{
    id: string;
    slug: string;
    title: string;
    programId: string;
    activityId: string;
    programName: string;
    programShortName: string;
    programSlug: string;
    activityName: string | null;
    category: string;
    summary: string;
    description: string;
    eligibility: string[];
    benefits: string[];
    requirements: string[];
    ageMin: number;
    ageMax: number;
    genderFocus: "all" | "female";
    location: string;
    mode: "in_person" | "online" | "hybrid";
    opensAt: string;
    deadline: string;
    startDate: string | null;
    status: string;
    coverMediaId: string | null;
    coverImageUrl: string | null;
    lessons: CourseLessonItem[];
    createdAt: string;
    applicationCount: number;
  }>;
  applications: Array<{
    id: string;
    reference: string;
    applicantId: string;
    applicantName: string;
    applicantEmail: string;
    opportunityId: string;
    opportunityTitle: string;
    programId: string;
    programShortName: string;
    status: string;
    submittedAt: string | null;
    createdAt: string;
  }>;
  pendingQueue: Array<{
    id: string;
    reference: string;
    applicantId: string;
    applicantName: string;
    applicantEmail: string;
    opportunityId: string;
    opportunityTitle: string;
    programId: string;
    programShortName: string;
    status: string;
    submittedAt: string | null;
    createdAt: string;
  }>;
  statusBreakdown: Array<{ key: string; status: string; count: number }>;
  upcomingSessions: Array<{
    id: string;
    cohortId: string;
    cohortName: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    location: string | null;
    meetingLink: string | null;
    status: string;
    trainerName: string | null;
  }>;
  mentors: Array<{
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    status: string;
  }>;
  events: Array<{
    id: string;
    slug: string;
    title: string;
    category: string;
    date: string;
    startTime: string;
    endTime: string;
    location: string;
    mode: string;
    capacity: number | null;
    status: string;
    programId: string | null;
    rsvpCount: number;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    audience: string;
    publishedAt: string;
    authorName: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    module: string;
    description: string;
    status: string;
    timestamp: string;
  }>;
  stats: {
    totalPrograms: number;
    totalActivities: number;
    totalCohorts: number;
    activeCohorts: number;
    totalCourses: number;
    openCourses: number;
    totalApplications: number;
    pendingReviews: number;
    shortlistedCount: number;
    acceptedCount: number;
    enrolledCount: number;
    totalParticipants: number;
    avgProgressPct: number;
    upcomingSessionsCount: number;
    totalSessionsCount: number;
    attendanceRatePct: number;
    assignedMentorsCount: number;
    upcomingEventsCount: number;
    totalEventRsvps: number;
    announcementsCount: number;
  };
}

export const liveCoordinatorApi = {
  getDashboard: (userId: string, skipCache = false) =>
    apiFetch<CoordinatorDashboardPayload>("/programs/coordinator/dashboard", {
      entity: "programs",
      userScope: userId,
      skipCache,
    }),
  listOpportunities: (userId: string, skipCache = false) =>
    apiFetch<{ items: CoordinatorDashboardPayload["opportunities"] }>(
      "/programs/opportunities",
      {
        entity: "opportunities",
        userScope: userId,
        skipCache,
      }
    ),
  createOpportunity: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/programs/opportunities", {
      method: "POST",
      entity: "opportunities",
      body: payload,
    }),
  updateOpportunity: (id: string, payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>(`/programs/opportunities/${id}`, {
      method: "PATCH",
      entity: "opportunities",
      body: payload,
    }),
  deleteOpportunity: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/programs/opportunities/${id}`, {
      method: "DELETE",
      entity: "opportunities",
    }),
  createCohort: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/programs/cohorts", {
      method: "POST",
      entity: "programs",
      body: payload,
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
