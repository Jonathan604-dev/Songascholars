import type {
  Announcement,
  Application,
  Article,
  Assessment,
  Assignment,
  AttendanceRecord,
  AuditLog,
  Budget,
  Certificate,
  Cohort,
  ContactMessage,
  DirectMessage,
  Enrollment,
  Event,
  EventRegistration,
  LearningMaterial,
  MediaItem,
  NewsletterSubscriber,
  Notification,
  Opportunity,
  PermissionMatrix,
  Product,
  Program,
  ProgramActivity,
  ProgramEvaluation,
  Sale,
  SessionFeedback,
  Submission,
  Testimonial,
  TrainingSession,
  Transaction,
  User,
} from "@/types";
import {
  DEFAULT_PUBLIC_CONTENT,
  type PublicContentState,
} from "@/lib/content/public-copy";
import { DEFAULT_PERMISSION_MATRIX } from "@/lib/permissions/permission-matrix";
import { createSeedApplications } from "./applications";
import { createSeedCms } from "./cms";
import { createSeedFinance } from "./finance";
import { createSeedLearning } from "./learning";
import { createSeedMedia } from "./media";
import {
  createSeedActivities,
  createSeedBudgets,
  createSeedCohorts,
  createSeedOpportunities,
  createSeedPrograms,
} from "./programs";
import { createSeedSystem } from "./system";
import { createSeedUsers } from "./users";

export interface PlatformDemoSettings {
  coordinatorsCanApproveApplications: boolean;
  organizationContactEmail: string;
  defaultPageSize: number;
  applicationReminderDays: number;
  passwordMinLength: number;
  sessionLengthDays: number;
  lockoutAttempts: number;
}

export interface DemoDatabase {
  users: User[];
  programs: Program[];
  activities: ProgramActivity[];
  cohorts: Cohort[];
  opportunities: Opportunity[];
  applications: Application[];
  enrollments: Enrollment[];
  trainingSessions: TrainingSession[];
  attendanceRecords: AttendanceRecord[];
  learningMaterials: LearningMaterial[];
  assignments: Assignment[];
  submissions: Submission[];
  certificates: Certificate[];
  announcements: Announcement[];
  assessments: Assessment[];
  sessionFeedback: SessionFeedback[];
  directMessages: DirectMessage[];
  evaluations: ProgramEvaluation[];
  events: Event[];
  eventRegistrations: EventRegistration[];
  articles: Article[];
  testimonials: Testimonial[];
  mediaItems: MediaItem[];
  contactMessages: ContactMessage[];
  newsletterSubscribers: NewsletterSubscriber[];
  transactions: Transaction[];
  budgets: Budget[];
  products: Product[];
  sales: Sale[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  publicContent: PublicContentState;
  permissionMatrix: PermissionMatrix;
  platformSettings: PlatformDemoSettings;
  notifyWaitlist: { opportunityId: string; email: string; createdAt: string }[];
}

export function createSeedDatabase(now: Date = new Date()): DemoDatabase {
  const users = createSeedUsers(now);
  const programs = createSeedPrograms();
  const activities = createSeedActivities();
  const cohorts = createSeedCohorts(now);
  const opportunities = createSeedOpportunities(now);
  const budgets = createSeedBudgets(now);
  const applications = createSeedApplications(now);
  const learning = createSeedLearning(now);
  const cms = createSeedCms(now);
  const finance = createSeedFinance(now);
  const mediaItems = createSeedMedia(now);
  const system = createSeedSystem(now);

  return {
    users,
    programs,
    activities,
    cohorts,
    opportunities,
    applications,
    ...learning,
    ...cms,
    ...finance,
    budgets,
    mediaItems,
    ...system,
    publicContent: DEFAULT_PUBLIC_CONTENT,
    permissionMatrix: DEFAULT_PERMISSION_MATRIX,
    platformSettings: {
      coordinatorsCanApproveApplications: false,
      organizationContactEmail: "songascholars@gmail.com",
      defaultPageSize: 10,
      applicationReminderDays: 7,
      passwordMinLength: 8,
      sessionLengthDays: 30,
      lockoutAttempts: 5,
    },
    notifyWaitlist: [],
  };
}

/**
 * Clean production database state with ZERO demo users, ZERO sample records,
 * and ONLY canonical Songa programs, 6 official activities (2027 marked planned),
 * verified public copy, default permission matrix, and default settings.
 */
export function createEmptyLiveDatabase(): DemoDatabase {
  const canonicalPrograms = createSeedPrograms().map((p) => ({
    ...p,
    managerId: undefined,
    coordinatorIds: [],
  }));
  const canonicalActivities = createSeedActivities();

  return {
    users: [],
    programs: canonicalPrograms,
    activities: canonicalActivities,
    cohorts: [],
    opportunities: [],
    applications: [],
    enrollments: [],
    trainingSessions: [],
    attendanceRecords: [],
    learningMaterials: [],
    assignments: [],
    submissions: [],
    certificates: [],
    announcements: [],
    assessments: [],
    sessionFeedback: [],
    directMessages: [],
    evaluations: [],
    events: [],
    eventRegistrations: [],
    articles: [],
    testimonials: [],
    mediaItems: [],
    contactMessages: [],
    newsletterSubscribers: [],
    transactions: [],
    budgets: [],
    products: [],
    sales: [],
    notifications: [],
    auditLogs: [],
    publicContent: DEFAULT_PUBLIC_CONTENT,
    permissionMatrix: DEFAULT_PERMISSION_MATRIX,
    platformSettings: {
      coordinatorsCanApproveApplications: false,
      organizationContactEmail: "songascholars@gmail.com",
      defaultPageSize: 20,
      applicationReminderDays: 7,
      passwordMinLength: 10,
      sessionLengthDays: 30,
      lockoutAttempts: 5,
    },
    notifyWaitlist: [],
  };
}
