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

export interface LiveReviewApplication {
  id: string;
  reference: string;
  applicant_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  country: string | null;
  opportunity_id: string;
  opportunity_title: string;
  opportunity_slug: string;
  opportunity_category: string;
  program_id: string;
  program_name: string;
  program_short_name: string;
  status: string;
  recommendation: string | null;
  personal_info: Record<string, unknown>;
  education_info: Record<string, unknown>;
  motivation: Record<string, unknown>;
  experience_info: Record<string, unknown>;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecisionResponse {
  id: string;
  status: string;
  emailNotification?: {
    sent: boolean;
    deliveryMode: "smtp" | "recorded";
    to: string;
    subject: string;
    courseUrl?: string;
    error?: string;
  };
}

export const liveApplicationsApi = {
  listMine: (userId: string) =>
    apiFetch("/applications/mine", { entity: "applications", userScope: userId }),
  listForReview: (userId: string, query = "", skipCache = false) =>
    apiFetch<{ items: LiveReviewApplication[]; page: number; pageSize: number }>(
      `/applications${query}`,
      {
        entity: "applications",
        userScope: userId,
        skipCache,
      }
    ),
  getById: (userId: string, id: string) =>
    apiFetch<Record<string, unknown>>(`/applications/${id}`, {
      entity: "applications",
      userScope: userId,
      skipCache: true,
    }),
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
  addNote: (id: string, note: string, visibleToApplicant = false) =>
    apiFetch(`/applications/${id}/notes`, {
      method: "POST",
      entity: "applications",
      body: { note, visibleToApplicant },
    }),
  decide: (id: string, status: string, note?: string) =>
    apiFetch<DecisionResponse>(`/applications/${id}/decision`, {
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
  createSession: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/learning/sessions", {
      method: "POST",
      entity: "learning",
      body: payload,
    }),
  updateSession: (sessionId: string, payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>(`/learning/sessions/${sessionId}`, {
      method: "PATCH",
      entity: "learning",
      body: payload,
    }),
  deleteSession: (sessionId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(
      `/learning/sessions/${sessionId}`,
      {
        method: "DELETE",
        entity: "learning",
      }
    ),
  getSessionAttendance: (userId: string, sessionId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        session_id: string;
        participant_id: string;
        status: "present" | "absent" | "late" | "excused";
        note: string | null;
        updated_at: string;
      }>;
    }>(`/learning/sessions/${sessionId}/attendance`, {
      entity: "learning",
      userScope: userId,
      skipCache: true,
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
    rescheduleReason?: string | null;
    trainerId?: string | null;
    trainerName: string | null;
  }>;
  allSessions?: Array<{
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
    rescheduleReason?: string | null;
    trainerId?: string | null;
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

export interface CoordinatorParticipantItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string | null;
  dateOfBirth: string | null;
  role: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  guardian: {
    guardianName: string;
    relationship: string;
    guardianPhone: string;
    guardianEmail: string | null;
    consentGiven: boolean;
  } | null;
  enrollments: Array<{
    enrollmentId: string;
    participantId: string;
    cohortId: string;
    cohortName: string;
    programId: string;
    programName: string;
    status: string;
    progressPercent: number;
    createdAt: string;
  }>;
  primaryEnrollment: {
    enrollmentId: string;
    cohortId: string;
    cohortName: string;
    programName: string;
    status: string;
    progressPercent: number;
  } | null;
  applications: Array<{
    id: string;
    reference: string;
    opportunityTitle: string;
    opportunitySlug: string;
    programName: string;
    status: string;
    educationInfo: Record<string, unknown>;
    motivation: Record<string, unknown>;
    experienceInfo: Record<string, unknown>;
    submittedAt: string | null;
    createdAt: string;
  }>;
  latestApplication: {
    id: string;
    reference: string;
    opportunityTitle: string;
    opportunitySlug: string;
    programName: string;
    status: string;
    submittedAt: string | null;
    createdAt: string;
  } | null;
  progressPercent: number;
  attendanceTotal: number;
  attendancePresent: number;
  attendanceRatePct: number;
  assignmentsSubmitted: number;
  certificatesCount: number;
}

export interface CoordinatorParticipantsPayload {
  items: CoordinatorParticipantItem[];
  stats: {
    totalUsers: number;
    enrolledParticipants: number;
    activeApplicants: number;
    avgProgressPct: number;
    avgAttendancePct: number;
    completedEnrollments: number;
  };
}

export interface CoordinatorMentorItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string | null;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  assignedCohorts: Array<{
    mentorId: string;
    cohortId: string;
    cohortName: string;
    programId: string;
    programName: string;
  }>;
  isAssignedToMyProgram: boolean;
  totalSessions: number;
  upcomingSessions: number;
}

export interface CoordinatorMentorsPayload {
  items: CoordinatorMentorItem[];
  cohorts: Array<{
    id: string;
    name: string;
    programId: string;
    programName: string;
    activityName: string;
    status: string;
  }>;
  stats: {
    totalMentors: number;
    activeMentors: number;
    assignedToProgramCohorts: number;
    totalMentorSessions: number;
  };
}

export const liveCoordinatorApi = {
  getDashboard: (userId: string, skipCache = false) =>
    apiFetch<CoordinatorDashboardPayload>("/programs/coordinator/dashboard", {
      entity: "programs",
      userScope: userId,
      skipCache,
    }),
  getMentors: (userId: string, skipCache = false) =>
    apiFetch<CoordinatorMentorsPayload>("/programs/coordinator/mentors", {
      entity: "programs",
      userScope: userId,
      skipCache,
    }),
  createMentor: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/programs/coordinator/mentors", {
      method: "POST",
      entity: "programs",
      body: payload,
    }),
  assignMentorToCohort: (cohortId: string, mentorId: string) =>
    apiFetch<{ assigned: boolean }>(
      `/programs/coordinator/cohorts/${cohortId}/mentors`,
      {
        method: "POST",
        entity: "programs",
        body: { mentorId },
      }
    ),
  unassignMentorFromCohort: (cohortId: string, mentorId: string) =>
    apiFetch<{ removed: boolean }>(
      `/programs/coordinator/cohorts/${cohortId}/mentors/${mentorId}`,
      {
        method: "DELETE",
        entity: "programs",
      }
    ),
  getParticipants: (userId: string, skipCache = false) =>
    apiFetch<CoordinatorParticipantsPayload>(
      "/programs/coordinator/participants",
      {
        entity: "learning",
        userScope: userId,
        skipCache,
      }
    ),
  updateEnrollment: (
    enrollmentId: string,
    patch: { progressPercent?: number; status?: string }
  ) =>
    apiFetch<Record<string, unknown>>(
      `/programs/coordinator/enrollments/${enrollmentId}`,
      {
        method: "PATCH",
        entity: "learning",
        body: patch,
      }
    ),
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

export interface LiveCmsEvent {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
  mode: "in_person" | "online";
  capacity: number | null;
  status: "upcoming" | "past" | "cancelled";
  program_id: string | null;
  program_name: string | null;
  program_short_name: string | null;
  cover_image_url: string | null;
  resolved_cover_image_url: string | null;
  registrations_count: number;
  created_at: string;
}

export interface LiveEventRegistration {
  id: string;
  event_id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  created_at: string;
}

export const liveEventsApi = {
  list: (userId: string, skipCache = false) =>
    apiFetch<{ items: LiveCmsEvent[] }>("/cms/events", {
      entity: "events",
      userScope: userId,
      skipCache,
    }),
  create: (payload: Record<string, unknown>) =>
    apiFetch<LiveCmsEvent>("/cms/events", {
      method: "POST",
      entity: "events",
      body: payload,
    }),
  update: (id: string, payload: Record<string, unknown>) =>
    apiFetch<LiveCmsEvent>(`/cms/events/${id}`, {
      method: "PATCH",
      entity: "events",
      body: payload,
    }),
  remove: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/cms/events/${id}`, {
      method: "DELETE",
      entity: "events",
    }),
  listRegistrations: (userId: string, eventId: string) =>
    apiFetch<{ items: LiveEventRegistration[] }>(
      `/cms/events/${eventId}/registrations`,
      {
        entity: "events",
        userScope: userId,
        skipCache: true,
      }
    ),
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
