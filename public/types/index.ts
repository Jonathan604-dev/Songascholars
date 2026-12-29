export type RoleKey =
  | "applicant"
  | "participant"
  | "mentor"
  | "coordinator"
  | "manager"
  | "content_editor"
  | "finance"
  | "admin"
  | "super_admin";

export type AnyRoleOrVisitor = RoleKey | "visitor";

export interface GuardianConsent {
  guardianName: string;
  relationship: string;
  guardianPhone: string;
  guardianEmail?: string;
  consentGiven: boolean;
  consentDate?: string;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  country: string;
  dateOfBirth?: string;
  /** Sent instead of the date of birth to staff who may not see it. */
  isMinor?: boolean;
  role: RoleKey;
  status: "active" | "pending_verification" | "deactivated";
  avatarUrl?: string;
  isDemo: true;
  createdAt: string;
  lastLoginAt?: string;
  guardian?: GuardianConsent;
  assignedProgramIds?: string[];
  educationLevel?: string;
  schoolOrInstitution?: string;
  bio?: string;
  passwordHash?: string; // demo user-created accounts only (salted SHA-256)
}

export interface Program {
  id: string;
  slug: "leadership-academy" | "girls-initiative" | string;
  name: string;
  shortName: string;
  audience: string;
  description: string;
  mission: string;
  status: "active" | "paused" | "archived";
  managerId?: string;
  coordinatorIds: string[];
  activityIds: string[];
}

export interface ProgramActivity {
  id: string;
  programId: string;
  name: string;
  description: string;
  status: "active" | "planned" | "completed";
  plannedYear?: number;
  type: "bootcamp" | "school_sessions" | "course" | "training" | "social_enterprise";
}

export interface Cohort {
  id: string;
  activityId: string;
  name: string;
  startDate: string;
  endDate: string;
  location: string;
  capacity: number;
  mentorIds: string[];
  participantIds: string[];
  status: "upcoming" | "in_progress" | "completed";
}

export interface Opportunity {
  id: string;
  slug: string;
  title: string;
  programId: string;
  activityId: string;
  category:
    | "Training"
    | "Bootcamp"
    | "Mentorship"
    | "School Session"
    | "Volunteer"
    | "Course";
  summary: string;
  description: string;
  eligibility: string[];
  benefits: string[];
  requirements: string[];
  ageMin: number;
  ageMax: number;
  genderFocus?: "female" | "all";
  location: string;
  mode: "in_person" | "online" | "hybrid";
  opensAt: string;
  deadline: string;
  startDate?: string;
  status: "draft" | "open" | "closing_soon" | "closed" | "coming_soon";
  isDemo: true;
  coverImage?: string;
}

export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "information_required"
  | "accepted"
  | "rejected"
  | "waitlisted"
  | "withdrawn"
  | "enrolled";

export interface UploadedDocument {
  id: string;
  ownerId: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  category:
    | "ID / Passport"
    | "Academic Transcript"
    | "Recommendation Letter"
    | "CV"
    | "Guardian Consent"
    | "Receipt"
    | "Report"
    | "Other";
  uploadStatus: "uploading" | "uploaded" | "failed";
  uploadedAt: string;
  simulated?: true;
}

export interface ReviewNote {
  id: string;
  authorId: string;
  authorRole: RoleKey;
  note: string;
  createdAt: string;
  visibleToApplicant?: boolean;
}

export interface StatusChange {
  id: string;
  changedById: string;
  changedAt: string;
  from: ApplicationStatus | "new";
  to: ApplicationStatus;
  note?: string;
}

export interface ApplicationPersonalInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  dateOfBirth: string;
  gender?: string;
  guardian?: GuardianConsent;
}

export interface ApplicationEducationInfo {
  currentLevel:
    | "Secondary"
    | "TVET"
    | "University"
    | "Graduate"
    | "Not in school";
  institution: string;
  yearOrLevel: string;
  fieldOfStudy: string;
  highestQualification: string;
}

export interface ApplicationExperienceInfo {
  leadershipRoles: string;
  volunteering: string;
  skills: string[];
  codingExperience?: "none" | "beginner" | "intermediate";
  hasDeviceAccess?: boolean;
  hasInternetAccess?: boolean;
  preferredCohortId?: string;
  preferredMode?: "in_person" | "online" | "hybrid";
  heardFrom?: string;
}

export interface Application {
  id: string;
  reference: string;
  applicantId: string;
  opportunityId: string;
  programId: string;
  status: ApplicationStatus;
  currentStep: number;
  personal: ApplicationPersonalInfo;
  education: ApplicationEducationInfo;
  motivation: {
    whyOpportunity: string;
    whatToGain: string;
    howToServe: string;
  };
  experience: ApplicationExperienceInfo;
  documents: UploadedDocument[];
  reviewNotes: ReviewNote[];
  recommendation?: "accept" | "reject" | "waitlist";
  declarationAccepted?: boolean;
  submittedAt?: string;
  updatedAt: string;
  history: StatusChange[];
}

export interface Enrollment {
  id: string;
  participantId: string;
  cohortId: string;
  status: "active" | "completed" | "withdrawn";
  progressPercent: number;
}

export interface TrainingSession {
  id: string;
  cohortId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  meetingLink?: string;
  trainerId: string;
  status: "scheduled" | "completed" | "cancelled" | "rescheduled";
  rescheduleReason?: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  participantId: string;
  status: "present" | "absent" | "late" | "excused";
  note?: string;
}

export interface LearningMaterial {
  id: string;
  cohortId: string;
  title: string;
  type: "pdf" | "video" | "slides" | "document" | "link";
  category: string;
  url?: string;
  contentMarkdown?: string;
  addedBy: string;
  addedAt: string;
  completedByParticipantIds?: string[];
}

export interface Assignment {
  id: string;
  cohortId: string;
  title: string;
  description: string;
  dueDate: string;
  maxScore?: number;
  createdBy: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  participantId: string;
  status: "not_started" | "submitted" | "late" | "graded" | "returned_for_revision";
  files?: Array<{ id: string; name: string }>;
  submittedAt?: string;
  textResponse?: string;
  attachment?: UploadedDocument;
  score?: number;
  feedback?: string;
}

export interface Assessment {
  id: string;
  participantId: string;
  cohortId: string;
  evaluatorId: string;
  date: string;
  scores: {
    communication: number;
    leadership: number;
    teamwork: number;
    technicalOrPreparation: number;
  };
  notes?: string;
}

export interface Certificate {
  id: string;
  participantId: string;
  cohortId: string;
  title: string;
  issuedAt?: string;
  status: "pending" | "approved" | "issued";
  isDemo: true;
}

export interface Event {
  id: string;
  slug: string;
  title: string;
  category:
    | "Bootcamp"
    | "Career Compass"
    | "Tech Sisters"
    | "Workshop"
    | "Community"
    | "Info Session";
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  mode: "in_person" | "online";
  capacity?: number;
  registrations: number;
  status: "upcoming" | "past" | "cancelled";
  programId?: string;
  coverImage?: string;
  isDemo: true;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  name: string;
  email: string;
  phone?: string;
  createdAt: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  category:
    | "Announcements"
    | "Programs"
    | "Opportunities"
    | "Stories"
    | "Tech Sisters"
    | "Leadership";
  coverImage?: string;
  authorId: string;
  authorPublicTitle?: string;
  status: "draft" | "scheduled" | "published" | "archived";
  publishAt?: string;
  isDemo: true;
}

export interface Testimonial {
  id: string;
  personName: string;
  role?: string;
  quote: string;
  programId?: string;
  consentRecorded: boolean;
  verified: boolean;
  isMinor?: boolean;
  status: "pending" | "approved" | "hidden";
}

export interface MediaItem {
  id: string;
  fileName: string;
  url: string;
  alt: string;
  category: string;
  sizeBytes: number;
  uploadedAt: string;
  source: "stock" | "songa";
  attribution?: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  topic:
    | "General"
    | "Programs"
    | "Partnership"
    | "Volunteering"
    | "Media"
    | "Stories"
    | "Scrunchies Order"
    | "Support";
  status: "new" | "in_progress" | "replied" | "closed";
  createdAt: string;
  assignedTo?: string;
  internalNotes?: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  subscribedAt: string;
  status: "subscribed" | "unsubscribed";
}

export interface Transaction {
  id: string;
  type: "income" | "expense";
  category: string;
  amountRwf: number;
  date: string;
  programId?: string;
  reference?: string;
  payeeOrSource?: string;
  approvalStatus?: "pending" | "approved";
  description: string;
  attachments: UploadedDocument[];
  recordedBy: string;
  isDemo: true;
}

export interface Budget {
  id: string;
  programId: string;
  year: number;
  allocatedRwf: number;
}

export interface Product {
  id: string;
  name: string;
  colour: string;
  priceRwf: number;
  stock: number;
  status: "available" | "out_of_stock";
  image?: string;
}

export interface Sale {
  id: string;
  productId: string;
  quantity: number;
  unitPriceRwf: number;
  date: string;
  channel: "Event" | "Direct" | "Online enquiry";
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: "Application" | "Training" | "Event" | "System" | "Message" | "Finance";
  read: boolean;
  createdAt: string;
  link?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  module: string;
  timestamp: string;
  description: string;
  status: "success" | "failed";
}

export interface Announcement {
  id: string;
  programId?: string;
  cohortId?: string;
  title: string;
  body: string;
  authorId: string;
  publishedAt: string;
  audience: "all_participants" | "cohort" | "staff";
}

export interface SessionFeedback {
  id: string;
  participantId: string;
  cohortId: string;
  sessionId?: string;
  rating: number;
  wentWell: string;
  couldImprove: string;
  anonymous: boolean;
  createdAt: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  subject: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface ProgramEvaluation {
  id: string;
  programId: string;
  activityId?: string;
  objectives: string[];
  expectedOutcomes: string[];
  indicators: {
    name: string;
    target: string;
    currentDemoValue: string;
  }[];
  notes: string;
  recommendations: string;
  status: "draft" | "final";
  updatedAt: string;
}

export interface AuthSession {
  userId: string;
  role: RoleKey;
  expiresAt: string;
  rememberMe?: boolean;
}

export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "manage";

export type PermissionModule =
  | "programs"
  | "opportunities"
  | "applications"
  | "participants"
  | "training"
  | "attendance"
  | "materials"
  | "assignments"
  | "assessments"
  | "certificates"
  | "events"
  | "content"
  | "media"
  | "newsletter"
  | "messages"
  | "finance"
  | "budgets"
  | "shop"
  | "reports"
  | "users"
  | "roles"
  | "staff"
  | "settings"
  | "audit";

export type PermissionScope = "own" | "assigned" | "all";

export interface PermissionRule {
  actions: PermissionAction[];
  scope: PermissionScope;
}

export type PermissionMatrix = Record<
  RoleKey,
  Partial<Record<PermissionModule, PermissionRule>>
>;

export interface ListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
