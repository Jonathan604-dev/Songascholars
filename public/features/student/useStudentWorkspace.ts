"use client";

import * as React from "react";
import type { QuizReviewEntry } from "@/features/assessment/QuizReviewList";
import { rememberHasCourse } from "@/features/student/student-status";
import { liveLearningApi } from "@/lib/api/live-services";
import {
  buildScopedCacheKey,
  getMemoryCachedEntry,
  invalidateEntityCache,
} from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation, subscribeConnected } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { withOfflineCopy } from "@/lib/offline/offline-copy";
import { runSoon } from "@/lib/utils/run-soon";

export interface StudentWorkspaceStats {
  enrolledCoursesCount: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  averageProgressPercent: number;
  upcomingSessionsCount: number;
  pendingAssignmentsCount: number;
  submittedAssignmentsCount: number;
  /** Null until the first class is marked. */
  attendanceRatePercent: number | null;
  /** Length of finished lessons plus classes attended. */
  learningMinutes: number;
  certificatesCount: number;
  applicationsCount: number;
  openCoursesCount: number;
}

export interface CatalogCurriculumModule {
  id: string;
  title: string;
  description: string;
  order: number;
  lessons: Array<{
    id: string;
    title: string;
    type: string;
    durationMinutes: number | null;
    order: number;
  }>;
  quizzes: Array<{
    id: string;
    title: string;
    passingScore: number;
    questionCount: number;
  }>;
  assignments: Array<{
    id: string;
    title: string;
    dueDate: string;
    maxScore: number;
  }>;
}

export interface StudentCatalogCourse {
  id: string;
  slug: string;
  title: string;
  cohortId?: string | null;
  programId: string;
  programName: string;
  programShortName: string;
  programSlug: string;
  activityId: string;
  category: string;
  summary: string;
  description: string;
  eligibility: string[];
  benefits: string[];
  requirements: string[];
  ageMin: number;
  ageMax: number;
  genderFocus: string;
  location: string;
  mode: string;
  deadline: string;
  opensAt?: string;
  /** Whether this learner can join or apply now, and if not, why. */
  availability?:
    | "open"
    | "coming_soon"
    | "not_open_yet"
    | "closed"
    | "full"
    | "too_young"
    | "too_old";
  seatsLeft?: number | null;
  /** The learner asked to be told when this course opens. */
  askedToHear?: boolean;
  status: string;
  coverImage: string | null;
  level?: string;
  duration?: string;
  learningHours?: number | null;
  instructor?: string;
  language?: string;
  subtitle?: string;
  targetAudience?: string;
  learningObjectives?: string[];
  skills?: string[];
  prerequisites?: string[];
  /** Courses to finish before joining this one. */
  requiredCourses?: { id: string; title: string; done: boolean }[];
  tags?: string[];
  isFree?: boolean;
  /** "instant" lets learners start at once; anything else means they apply first. */
  enrolmentMode?: "apply" | "instant";
  priceAmount?: number;
  maxLearners?: number | null;
  accessDurationDays?: number | null;
  certificateEnabled?: boolean;
  startDate?: string;
  endDate?: string;
  totalChapters?: number;
  totalLessons?: number;
  totalQuizzes?: number;
  totalAssignments?: number;
  curriculum?: CatalogCurriculumModule[];
}

export interface StudentEnrolledCourse {
  enrollmentId: string;
  courseId?: string | null;
  cohortId: string;
  /** The course title (the class name only when the class has no course). Same in every list below. */
  cohortName: string;
  cohortStatus: string;
  enrollmentStatus: string;
  progressPercent: number;
  enrolledAt: string;
  accessEndsAt?: string | null;
  accessExpired?: boolean;
  startDate: string;
  endDate: string;
  location: string;
  activityName: string;
  activityDescription: string;
  programId: string;
  programName: string;
  programShortName: string;
  programSlug: string;
  coverImage?: string | null;
  mentors: { id: string; name: string; email: string; phone: string }[];
  totalChapters?: number;
  totalLessons: number;
  completedLessons: number;
  /** False when staff switched the certificate off for this course. */
  certificateEnabled?: boolean;
  /** Quizzes not passed and assignments not sent, when the course asks for them. */
  openQuizzes?: number;
  openAssignments?: number;
  /** Lessons, quizzes and assignments are all done. */
  isFinished?: boolean;
  nextLessonId?: string | null;
  nextLessonTitle?: string | null;
  completedMinutes?: number;
  totalMinutes?: number;
  certificateId?: string | null;
  certificateStatus?: string | null;
}

export interface StudentApplicationItem {
  id: string;
  reference: string;
  opportunityId: string;
  opportunityTitle: string;
  opportunityCategory: string;
  opportunityMode: string;
  opportunityLocation: string;
  programId: string;
  programName: string;
  programShortName: string;
  coverImage: string | null;
  status: string;
  currentStep: number;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSessionItem {
  id: string;
  cohortId: string;
  cohortName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  meetingLink: string | null;
  trainerName: string;
  status: string;
  startsAt?: string | null;
  endsAt?: string | null;
  rescheduleReason: string | null;
  /** Only set when staff turned on booking or added a recording. */
  live?: {
    bookingOpen: boolean;
    seats: number | null;
    booked: number;
    mine: boolean;
    started: boolean;
    recordingUrl: string | null;
  } | null;
}

export interface StudentChapterItem {
  id: string;
  cohortId: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  learningObjectives: string[];
  chapterOrder: number;
}

export interface StudentLessonResource {
  id: string;
  lessonId: string;
  documentId: string | null;
  fileName: string;
  description: string;
  fileType: string;
  sizeBytes: number;
  url: string | null;
  allowDownload: boolean;
  createdAt: string;
}

export interface StudentMaterialItem {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  title: string;
  type: string;
  category: string;
  url: string | null;
  moduleName: string;
  lessonOrder: number;
  description: string;
  contentMarkdown?: string;
  videoThumbnailUrl?: string | null;
  videoTranscript?: string;
  videoCaptionsUrl?: string | null;
  practicalInstructions?: string;
  learningObjectives?: string[];
  isLocked?: boolean;
  durationMinutes: number | null;
  completed: boolean;
  completedAt?: string | null;
  bookmarked?: boolean;
  personalNote?: string;
  resources?: StudentLessonResource[];
  addedAt: string;
}

export interface StudentAssignmentItem {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  lessonId?: string | null;
  cohortName: string;
  title: string;
  description: string;
  instructions?: string;
  dueDate: string;
  maxScore: number;
  passingScore?: number;
  /** A link the teacher added to help with the work. */
  resourceUrl?: string | null;
  rubric?: Array<{ criterion: string; maxMarks: number; description?: string }>;
  submissionFormat?: string;
  allowedFileTypes?: string[];
  maxFileSizeMb?: number;
  starterFiles?: Array<{
    fileName: string;
    fileType?: string;
    sizeBytes?: number;
    url?: string;
    documentId?: string;
  }>;
  maxAttempts?: number;
  attemptsUsed?: number;
  tooLate?: boolean;
  canSubmit?: boolean;
  submission: {
    id: string;
    files?: Array<{ id: string; fileName: string; sizeBytes: number }>;
    feedbackFile?: { id: string; fileName: string } | null;
    textResponse: string;
    score: number | null;
    feedback: string | null;
    rubricScores?: Record<string, number>;
    status: string;
    submittedAt: string;
    gradedAt: string | null;
  } | null;
}

export interface StudentQuizQuestion {
  id: string;
  type?: string;
  prompt: string;
  imageUrl?: string | null;
  options: string[];
  marks?: number;
  matchingLeft?: string[];
  matchingRightOptions?: string[];
  // Only present AFTER the learner submits an attempt
  correctIndex?: number | null;
  correctIndices?: number[] | null;
  acceptedAnswers?: string[] | null;
  matchingPairs?: Array<{ left: string; right: string }> | null;
  explanation?: string | null;
}

export interface StudentQuizItem {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  lessonId?: string | null;
  cohortName: string;
  title: string;
  description: string;
  passingScore: number;
  maxAttempts?: number;
  timeLimitMinutes?: number | null;
  allowAnswerReview?: boolean;
  availability?: "not_open" | "open" | "closed";
  availableFrom?: string | null;
  availableUntil?: string | null;
  inProgress?: boolean;
  canStart?: boolean;
  /** Passed in any attempt. */
  passed?: boolean;
  questionCount: number;
  questions: StudentQuizQuestion[];
  latestAttempt: {
    id: string;
    score: number;
    maxScore: number;
    percentage?: number;
    passed: boolean;
    gradingStatus?: string;
    resultsReleased?: boolean;
    answersReleased?: boolean;
    results?: Array<
      Pick<QuizReviewEntry, "questionId" | "result" | "marksAwarded" | "maxMarks">
    >;
    feedback?: string | null;
    answers: Record<string, unknown>;
    submittedAt: string;
  } | null;
  attemptsCount: number;
}

export interface StudentAttendanceItem {
  id: string;
  sessionId: string;
  cohortId: string;
  cohortName: string;
  sessionTitle: string;
  date: string;
  status: string;
  note: string;
  updatedAt: string;
}

export interface StudentCertificateItem {
  id: string;
  cohortId: string;
  cohortName: string;
  programName: string;
  verificationCode: string;
  status: string;
  issuedAt: string | null;
  createdAt: string;
  /** Who signs, when staff filled it in on the course. */
  signatoryName?: string | null;
  signatoryTitle?: string | null;
}

export interface StudentAnnouncementItem {
  id: string;
  programId: string | null;
  cohortId: string | null;
  programName: string | null;
  cohortName: string | null;
  authorName: string;
  title: string;
  body: string;
  audience: string;
  publishedAt: string;
}

export interface StudentWorkspaceData {
  stats: StudentWorkspaceStats;
  programs: {
    id: string;
    slug: string;
    name: string;
    shortName: string;
    audience: string;
    description: string;
    mission: string;
    status: string;
  }[];
  /** Under 18, and no parent or guardian has agreed yet. */
  guardianConsentMissing?: boolean;
  catalogCourses: StudentCatalogCourse[];
  enrolledCourses: StudentEnrolledCourse[];
  applications: StudentApplicationItem[];
  sessions: StudentSessionItem[];
  chapters?: StudentChapterItem[];
  materials: StudentMaterialItem[];
  assignments: StudentAssignmentItem[];
  quizzes: StudentQuizItem[];
  attendanceRecords: StudentAttendanceItem[];
  certificates: StudentCertificateItem[];
  announcements: StudentAnnouncementItem[];
}

export function useStudentWorkspace() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const initialCached = user?.id
    ? getMemoryCachedEntry<StudentWorkspaceData>(
        buildScopedCacheKey(user.id, "learning", "/learning/student/workspace")
      )?.data ?? null
    : null;
  const [data, setData] = React.useState<StudentWorkspaceData | null>(initialCached);
  const [loading, setLoading] = React.useState(!initialCached);
  const [error, setError] = React.useState<string | null>(null);

  const userId = user?.id;
  // Two changes close together start two loads; only the newest answer may show.
  const latestLoad = React.useRef(0);
  const reload = React.useCallback(
    async (forceFresh = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      const load = ++latestLoad.current;
      setError(null);
      try {
        if (forceFresh) {
          await invalidateEntityCache("learning");
        }
        const res =
          await withOfflineCopy(userId, "workspace", () =>
            liveLearningApi.getStudentWorkspace<StudentWorkspaceData>(userId, forceFresh)
          );
        if (load !== latestLoad.current) return;
        setData(res);
        rememberHasCourse(userId, res.enrolledCourses.length > 0);
      } catch (err) {
        if (load !== latestLoad.current) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your E-Learning workspace."
        );
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    void reload(false);
  }), [reload]);

  React.useEffect(() => {
    const unsub = subscribeCacheInvalidation((payload) => {
      if (
        payload.entity === "learning" ||
        payload.entity === "applications" ||
        payload.entity === "programs" ||
        payload.entity === "opportunities"
      ) {
        void reload(true);
      }
    });
    const unsubConnected = subscribeConnected(() => void reload(true));
    return () => {
      unsub();
      unsubConnected();
    };
  }, [reload]);

  // Nothing yet and no problem means it is still on its way (for example while signing in)
  return { user, data, loading: loading || (!data && !error), error, reload };
}
