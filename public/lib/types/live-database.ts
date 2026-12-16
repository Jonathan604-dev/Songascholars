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

/**
 * Clean empty live state container populated strictly from Neon PostgreSQL APIs.
 * Contains zero mock users, zero mock courses, and zero sample records.
 */
export function createEmptyLiveDatabase(): DemoDatabase {
  return {
    users: [],
    programs: [],
    activities: [],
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
