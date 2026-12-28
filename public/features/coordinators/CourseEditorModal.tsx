"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Captions,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  Image as ImageIcon,
  Layers,
  Link2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  AssignmentGuideEditor,
  cleanGuide,
  QuizGuideEditor,
  quizReleaseText,
  STANDARD_GUIDE,
  type GuidePart,
} from "@/features/coordinators/MarkingGuide";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import {
  COURSE_FILE_ACCEPT,
  UploadCancelledError,
  describeUploadProgress,
  uploadCourseFile,
} from "@/lib/api/course-upload";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { RequiredCoursesPicker } from "@/features/coordinators/RequiredCoursesPicker";
import { canPublishCourses } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { slugify, kigaliEndOfDayIso, toKigaliDateInput } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { Program, ProgramActivity, Cohort } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";

export interface ManagedCourseRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  programId: string;
  programName: string;
  activityId: string;
  activityName: string;
  cohortId?: string | null;
  category: string;
  summary: string;
  description: string;
  location: string;
  mode: string;
  ageMin: number;
  ageMax: number;
  deadline: string;
  startDate: string;
  status: string;
  publishStatus: string;
  coverImage: string | null;
  requirements: string[];
  eligibility?: string[];
  benefits?: string[];
  genderFocus?: string;
  courseMeta: Record<string, unknown>;
  applicationsCount: number;
  enrolledLearners: number;
  averageCompletionPercent: number;
  createdAt: string;
  updatedAt: string;
}

interface DraftChapter {
  tempId: string;
  existingId?: string;
  title: string;
  description: string;
  objectivesText: string;
}

interface DraftLessonAttachment {
  tempId: string;
  existingId?: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  documentId?: string;
  mediaId?: string;
  url?: string;
}

interface DraftChapterLesson {
  tempId: string;
  existingId?: string;
  chapterTempId: string;
  moduleName: string;
  title: string;
  type:
    | "video"
    | "text"
    | "pdf"
    | "slides"
    | "practical"
    | "document"
    | "link"
    | "mixed";
  url: string;
  mediaId?: string;
  uploadedFileName?: string;
  uploading?: boolean;
  imageUrl: string;
  uploadingImage?: boolean;
  durationMinutes: string;
  description: string;
  contentMarkdown: string;
  practicalInstructions: string;
  videoTranscript: string;
  videoCaptionsUrl: string;
  uploadingCaptions?: boolean;
  attachments: DraftLessonAttachment[];
  uploadingAttachment?: boolean;
  /** Live progress of the main lesson file upload */
  uploadPercent?: number;
  uploadProgressText?: string;
  attachmentProgressText?: string;
}

interface DraftQuizQuestion {
  id: string;
  type: "multiple_choice" | "multi_select" | "true_false" | "short_answer" | "fill_blank";
  prompt: string;
  options: string[];
  correctIndex: number;
  correctIndices: number[];
  acceptedAnswer: string;
  marks: number;
  explanation: string;
  imageUrl: string;
  uploadingImage?: boolean;
}

interface DraftQuiz {
  tempId: string;
  existingId?: string;
  chapterTempId: string;
  lessonTempId?: string;
  title: string;
  description: string;
  timeLimitMinutes: string;
  passingScore: string;
  maxAttempts: string;
  randomizeQuestions: boolean;
  showResultsImmediately: boolean;
  allowAnswerReview: boolean;
  questions: DraftQuizQuestion[];
}

interface DraftAssignment {
  tempId: string;
  existingId?: string;
  chapterTempId: string;
  lessonTempId?: string;
  title: string;
  assignmentType: string;
  description: string;
  instructions: string;
  dueDate: string;
  maxScore: string;
  passingScore: string;
  submissionFormat: string;
  allowedFileTypesText: string;
  maxFileSizeMb: string;
  starterFiles: DraftLessonAttachment[];
  uploadingStarter?: boolean;
  rubric: GuidePart[];
}

type WizardStep =
  | "info"
  | "curriculum"
  | "lessons"
  | "quizzes"
  | "assignments"
  | "certificates"
  | "publish";

/** Runs async jobs with at most `limit` in flight (keeps the API/DB pool healthy). */
function createLimiter(limit: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    if (active >= limit) return;
    const job = queue.shift();
    if (!job) return;
    active += 1;
    job();
  };
  return <T,>(fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            next();
          });
      });
      next();
    });
}

/** Stable fingerprint of a draft item (ignores transient upload state). */
/** A different number each time, for the temporary ids of generated parts. */
function newIdBase(): number {
  return Date.now();
}

function draftSignature(item: unknown, order: number): string {
  return `${order}|${JSON.stringify(item, (key, value) =>
    /^(uploading|upload|attachmentProgress)/i.test(key) ? undefined : value
  )}`;
}

/** One item per line (keeps commas inside a sentence). */
function splitLinesOnly(val: string): string[] {
  return val
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLines(val: string): string[] {
  return val
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function makeEmptyDraftQuestion(): DraftQuizQuestion {
  return {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: "multiple_choice",
    prompt: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    correctIndices: [0],
    acceptedAnswer: "",
    marks: 1,
    explanation: "",
    imageUrl: "",
  };
}

export interface CourseEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  program: Program | null;
  activities: ProgramActivity[];
  cohorts: Cohort[];
  editingCourse: ManagedCourseRecord | null;
  onSaved: () => Promise<void>;
}

export function CourseEditorModal({
  open,
  onOpenChange,
  program,
  activities,
  cohorts,
  editingCourse,
  onSaved,
}: CourseEditorModalProps) {
  const [step, setStep] = React.useState<WizardStep>("info");
  const [showOptionalDetails, setShowOptionalDetails] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Step 1: Course Information
  const [activityId, setActivityId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [coverImage, setCoverImage] = React.useState("");
  const [level, setLevel] = React.useState<"beginner" | "intermediate" | "advanced">(
    "beginner"
  );
  const [language, setLanguage] = React.useState("English");
  const [durationLabel, setDurationLabel] = React.useState("");
  const [estimatedHours, setEstimatedHours] = React.useState("");
  const [instructorName, setInstructorName] = React.useState("");
  const [targetAudience, setTargetAudience] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [objectivesText, setObjectivesText] = React.useState("");
  const [skillsText, setSkillsText] = React.useState("");
  const [prerequisitesText, setPrerequisitesText] = React.useState("");
  const [requiredCourseIds, setRequiredCourseIds] = React.useState<string[]>([]);
  const [requirementsText, setRequirementsText] = React.useState("");
  const [eligibilityText, setEligibilityText] = React.useState("");
  const [benefitsText, setBenefitsText] = React.useState("");
  const [genderFocus, setGenderFocus] = React.useState<"all" | "female">("all");

  // Step 6: Completion, Certificates & Delivery Settings
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<"in_person" | "online" | "hybrid">("online");
  const [isFree, setIsFree] = React.useState(true);
  const [enrolmentMode, setEnrolmentMode] = React.useState<"apply" | "instant">("apply");
  const [priceAmount, setPriceAmount] = React.useState("0");
  const [maxLearners, setMaxLearners] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [deadline, setDeadline] = React.useState("");
  const [accessDurationDays, setAccessDurationDays] = React.useState("");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [certificateEnabled, setCertificateEnabled] = React.useState(true);
  const [allowDownloads, setAllowDownloads] = React.useState(true);
  const [allowQuizRetakes, setAllowQuizRetakes] = React.useState(true);
  const [requireAllLessons, setRequireAllLessons] = React.useState(true);
  const [requireQuizzes, setRequireQuizzes] = React.useState(true);
  const [requireAssignments, setRequireAssignments] = React.useState(true);
  const [requireModuleGate, setRequireModuleGate] = React.useState(false);
  const [minOverallScore, setMinOverallScore] = React.useState("70");
  const demoState = useDemoStore();
  const activeDemoUser = getActiveDemoUser(demoState);
  const [availableMentors, setAvailableMentors] = React.useState<
    Array<{ id: string; firstName: string; lastName: string; email: string }>
  >([]);
  const [selectedMentorIds, setSelectedMentorIds] = React.useState<string[]>([]);
  const [initialMentorIds, setInitialMentorIds] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (!open || !activeDemoUser?.id) return;
    let active = true;
    void liveCoordinatorApi
      .getMentors<{
        mentors?: Array<{
          id: string;
          firstName: string;
          lastName: string;
          email: string;
        }>;
      }>(activeDemoUser.id)
      .then((res) => {
        if (active && Array.isArray(res?.mentors)) {
          setAvailableMentors(res.mentors);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, activeDemoUser?.id]);
  const [certificateSignatoryName, setCertificateSignatoryName] = React.useState(
    "Songa Scholars Foundation"
  );
  const [certificateSignatoryTitle, setCertificateSignatoryTitle] = React.useState(
    "Program Director"
  );
  const [step7PreviewTab, setStep7PreviewTab] = React.useState<
    "summary" | "learner" | "certificate"
  >("summary");
  // Optional Kickoff / Live Orientation Session quick-add
  const [scheduleKickoffSession, setScheduleKickoffSession] = React.useState(false);
  const [kickoffTitle, setKickoffTitle] = React.useState("");
  const [kickoffDate, setKickoffDate] = React.useState("");
  const [kickoffStartTime, setKickoffStartTime] = React.useState("10:00");
  const [kickoffEndTime, setKickoffEndTime] = React.useState("11:30");
  const [kickoffLocation, setKickoffLocation] = React.useState("Online / Kigali");
  const [kickoffMeetingLink, setKickoffMeetingLink] = React.useState("");
  // Gemini AI Course Assistant state
  const [showAiPanel, setShowAiPanel] = React.useState(false);
  const [aiTopic, setAiTopic] = React.useState("");
  const [aiModuleCount, setAiModuleCount] = React.useState("3");
  const [aiNotes, setAiNotes] = React.useState("");
  const [aiBusyKey, setAiBusyKey] = React.useState<string | null>(null);

  // Step 2: Course Curriculum (Chapters / Modules)
  const [draftChapters, setDraftChapters] = React.useState<DraftChapter[]>([]);
  // Step 3: Lessons & Videos
  const [draftLessons, setDraftLessons] = React.useState<DraftChapterLesson[]>([]);
  // Step 4: Quizzes & Exams
  const [draftQuizzes, setDraftQuizzes] = React.useState<DraftQuiz[]>([]);
  // Step 5: Assignments
  const [draftAssignments, setDraftAssignments] = React.useState<DraftAssignment[]>([]);

  // Full Edit Support state (existing cohort + deleted IDs + loading state)
  const [loadingCurriculum, setLoadingCurriculum] = React.useState(false);
  const [editingCohortId, setEditingCohortId] = React.useState<string | null>(null);
  // Ids of records created by earlier save attempts in this dialog session
  // (keyed by draft tempId, plus "__course" / "__cohort" / "__kickoff"), so a
  // retry after a partial failure updates them instead of creating duplicates.
  const syncedIdsRef = React.useRef(new Map<string, string>());
  // Cancel handles for in-flight lesson file uploads (by lesson tempId)
  const uploadAbortRef = React.useRef(new Map<string, AbortController>());
  // Fingerprint of each item as last loaded from / saved to the server, so a
  // save only sends the chapters, lessons, quizzes and assignments that changed.
  const savedSignatureRef = React.useRef(new Map<string, string>());
  React.useEffect(() => {
    if (open) savedSignatureRef.current = new Map();
  }, [open, editingCourse?.id]);
  React.useEffect(() => {
    if (open) syncedIdsRef.current = new Map();
  }, [open, editingCourse]);
  const [deletedChapterIds, setDeletedChapterIds] = React.useState<string[]>([]);
  const [deletedLessonIds, setDeletedLessonIds] = React.useState<string[]>([]);
  const [deletedResourceIds, setDeletedResourceIds] = React.useState<string[]>([]);
  const [deletedQuizIds, setDeletedQuizIds] = React.useState<string[]>([]);
  const [deletedAssignmentIds, setDeletedAssignmentIds] = React.useState<string[]>([]);
  const [previewLesson, setPreviewLesson] = React.useState<DraftChapterLesson | null>(null);

  const initializedKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => runSoon(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const initKey = editingCourse ? `edit:${editingCourse.id}` : "create";
    if (initializedKeyRef.current === initKey) {
      if (!activityId && activities[0]?.id) {
        setActivityId(activities[0].id);
      }
      return;
    }
    initializedKeyRef.current = initKey;
    setStep("info");
    setShowOptionalDetails(false);

    if (editingCourse) {
      const meta = editingCourse.courseMeta ?? {};
      const rules = (meta.completionRules as Record<string, unknown>) ?? {};
      setActivityId(editingCourse.activityId || activities[0]?.id || "");
      setTitle(editingCourse.title);
      setSubtitle(editingCourse.subtitle || String(meta.subtitle ?? ""));
      setCategory(editingCourse.category);
      setSummary(editingCourse.summary);
      setDescription(editingCourse.description);
      setCoverImage(editingCourse.coverImage || "");
      setLevel(
        (meta.level as "beginner" | "intermediate" | "advanced") || "beginner"
      );
      setLanguage(String(meta.language ?? "English"));
      setDurationLabel(String(meta.durationLabel ?? ""));
      setEstimatedHours(
        meta.estimatedHours !== undefined && meta.estimatedHours !== null
          ? String(meta.estimatedHours)
          : ""
      );
      setInstructorName(String(meta.instructorName ?? ""));
      setTargetAudience(String(meta.targetAudience ?? ""));
      setTagsText(Array.isArray(meta.tags) ? meta.tags.join(", ") : "");
      setObjectivesText(
        Array.isArray(meta.learningObjectives)
          ? meta.learningObjectives.join("\n")
          : ""
      );
      setSkillsText(Array.isArray(meta.skills) ? meta.skills.join(", ") : "");
      setRequiredCourseIds(
        Array.isArray(meta.requiredCourseIds) ? meta.requiredCourseIds.map(String) : []
      );
      setPrerequisitesText(
        Array.isArray(meta.prerequisites) ? meta.prerequisites.join("\n") : ""
      );
      setRequirementsText(
        Array.isArray(editingCourse.requirements)
          ? editingCourse.requirements.join("\n")
          : ""
      );
      setEligibilityText((editingCourse.eligibility ?? []).join("\n"));
      setBenefitsText((editingCourse.benefits ?? []).join("\n"));
      setGenderFocus(editingCourse.genderFocus === "female" ? "female" : "all");
      setLocation(editingCourse.location || "Kigali, Rwanda");
      setMode(
        (editingCourse.mode as "in_person" | "online" | "hybrid") || "online"
      );
      setIsFree(meta.isFree !== false);
      setEnrolmentMode(meta.enrolmentMode === "instant" ? "instant" : "apply");
      setPriceAmount(String(meta.priceAmount ?? 0));
      setMaxLearners(meta.maxLearners ? String(meta.maxLearners) : "");
      setStartDate(
        editingCourse.startDate ? editingCourse.startDate.slice(0, 10) : ""
      );
      setEndDate(
        typeof meta.endDate === "string" && meta.endDate
          ? meta.endDate.slice(0, 10)
          : ""
      );
      setDeadline(
        toKigaliDateInput(editingCourse.deadline)
      );
      setAccessDurationDays(
        meta.accessDurationDays ? String(meta.accessDurationDays) : ""
      );
      setAgeMin(String(editingCourse.ageMin ?? 15));
      setAgeMax(String(editingCourse.ageMax ?? 35));
      setCertificateEnabled(meta.certificateEnabled !== false);
      setAllowDownloads(meta.allowDownloads !== false);
      setAllowQuizRetakes(meta.allowQuizRetakes !== false);
      setRequireAllLessons(rules.requireAllLessons !== false);
      setRequireQuizzes(rules.requireQuizzes !== false);
      setRequireAssignments(rules.requireAssignments !== false);
      setRequireModuleGate(Boolean(rules.requireModuleGate));
      setMinOverallScore(String(rules.minOverallScore ?? 70));
      setCertificateSignatoryName(
        String(meta.certificateSignatoryName ?? "Songa Scholars Foundation")
      );
      setCertificateSignatoryTitle(
        String(meta.certificateSignatoryTitle ?? "Program Director")
      );
      setStep7PreviewTab("summary");
      setScheduleKickoffSession(false);
      setKickoffTitle("");
      setKickoffDate("");
      setKickoffStartTime("10:00");
      setKickoffEndTime("11:30");
      setKickoffLocation(editingCourse.location || "Online / Kigali");
      setKickoffMeetingLink("");
      setDraftChapters([]);
      setDraftLessons([]);
      setDraftQuizzes([]);
      setDraftAssignments([]);
      setEditingCohortId(null);
      setSelectedMentorIds([]);
      setInitialMentorIds([]);
      setDeletedChapterIds([]);
      setDeletedLessonIds([]);
      setDeletedResourceIds([]);
      setDeletedQuizIds([]);
      setDeletedAssignmentIds([]);

      // Pre-load full existing curriculum (Chapters, Lessons, Quizzes, Assignments) from Neon
      // This effect runs again while loading, so only closing or opening another course stops it.
      const replaced = () => initializedKeyRef.current !== initKey;
      setLoadingCurriculum(true);
      void liveCoordinatorApi
        .getCourseStructure<{
          cohort?: { id: string; mentorIds?: string[] } | null;
          chapters?: Array<{
            id: string;
            title: string;
            description?: string;
            learningObjectives?: string[];
            lessons?: Array<{
              id: string;
              chapterId?: string | null;
              moduleName?: string;
              title: string;
              type: string;
              url?: string;
              description?: string;
              contentMarkdown?: string;
              videoThumbnailUrl?: string;
              videoTranscript?: string;
              videoCaptionsUrl?: string;
              practicalInstructions?: string;
              durationMinutes?: number | null;
              resources?: Array<{
                id: string;
                fileName: string;
                fileType?: string;
                sizeBytes?: number;
                url?: string;
              }>;
            }>;
            quizzes?: Array<{
              id: string;
              chapterId?: string | null;
              lessonId?: string | null;
              title: string;
              description?: string;
              timeLimitMinutes?: number | null;
              passingScore?: number;
              maxAttempts?: number;
              randomizeQuestions?: boolean;
              showResultsImmediately?: boolean;
              allowAnswerReview?: boolean;
              questions?: Array<{
                id?: string;
                type?: string;
                prompt?: string;
                options?: string[];
                correctIndex?: number;
                correctIndices?: number[];
                acceptedAnswers?: string[];
                marks?: number;
                explanation?: string;
                imageUrl?: string;
              }>;
            }>;
            assignments?: Array<{
              id: string;
              chapterId?: string | null;
              lessonId?: string | null;
              title: string;
              description?: string;
              assignmentType?: string;
              dueDate?: string;
              maxScore?: number;
              passingScore?: number;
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
              rubric?: Array<{ criterion?: string; maxMarks?: number; description?: string }>;
            }>;
          }>;
          generalLessons?: Array<{
            id: string;
            chapterId?: string | null;
            moduleName?: string;
            title: string;
            type: string;
            url?: string;
            description?: string;
            contentMarkdown?: string;
            videoThumbnailUrl?: string;
            videoTranscript?: string;
            videoCaptionsUrl?: string;
            practicalInstructions?: string;
            durationMinutes?: number | null;
            resources?: Array<{
              id: string;
              fileName: string;
              fileType?: string;
              sizeBytes?: number;
              url?: string;
            }>;
          }>;
          generalQuizzes?: Array<{
            id: string;
            chapterId?: string | null;
            lessonId?: string | null;
            title: string;
            description?: string;
            timeLimitMinutes?: number | null;
            passingScore?: number;
            maxAttempts?: number;
            randomizeQuestions?: boolean;
            showResultsImmediately?: boolean;
            allowAnswerReview?: boolean;
            questions?: Array<{
              id?: string;
              type?: string;
              prompt?: string;
              options?: string[];
              correctIndex?: number;
              correctIndices?: number[];
              acceptedAnswers?: string[];
              marks?: number;
              explanation?: string;
              imageUrl?: string;
            }>;
          }>;
          generalAssignments?: Array<{
            id: string;
            chapterId?: string | null;
            lessonId?: string | null;
            title: string;
            description?: string;
            assignmentType?: string;
            dueDate?: string;
            maxScore?: number;
            passingScore?: number;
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
            rubric?: Array<{ criterion?: string; maxMarks?: number; description?: string }>;
          }>;
        }>(editingCourse.id)
        .then((structure) => {
          if (replaced() || !structure) return;
          if (structure.cohort?.id) {
            setEditingCohortId(structure.cohort.id);
          }
          if (Array.isArray(structure.cohort?.mentorIds)) {
            setSelectedMentorIds(structure.cohort.mentorIds);
            setInitialMentorIds(structure.cohort.mentorIds);
          }

          const chaptersList = structure.chapters ?? [];
          const mappedChapters: DraftChapter[] = chaptersList.map((ch) => ({
            tempId: ch.id,
            existingId: ch.id,
            title: ch.title,
            description: ch.description ?? "",
            objectivesText: Array.isArray(ch.learningObjectives)
              ? ch.learningObjectives.join("\n")
              : "",
          }));

          const rawLessons = [
            ...chaptersList.flatMap((ch) =>
              (ch.lessons ?? []).map((l) => ({ ...l, fallbackChapId: ch.id, fallbackMod: ch.title }))
            ),
            ...(structure.generalLessons ?? []).map((l) => ({
              ...l,
              fallbackChapId: chaptersList[0]?.id ?? "",
              fallbackMod: l.moduleName ?? "Chapter 1",
            })),
          ];

          const mappedLessons: DraftChapterLesson[] = rawLessons.map((l) => ({
            tempId: l.id,
            existingId: l.id,
            chapterTempId: l.chapterId || l.fallbackChapId || "",
            moduleName: l.moduleName || l.fallbackMod || "Chapter 1",
            title: l.title,
            type: (l.type as DraftChapterLesson["type"]) || "video",
            url: l.url ?? "",
            imageUrl: l.videoThumbnailUrl ?? "",
            durationMinutes: l.durationMinutes ? String(l.durationMinutes) : "15",
            description: l.description ?? "",
            contentMarkdown: l.contentMarkdown ?? "",
            practicalInstructions: l.practicalInstructions ?? "",
            videoTranscript: l.videoTranscript ?? "",
            videoCaptionsUrl: l.videoCaptionsUrl ?? "",
            attachments: (l.resources ?? []).map((r) => ({
              tempId: r.id,
              existingId: r.id,
              fileName: r.fileName,
              fileType: r.fileType ?? "application/octet-stream",
              sizeBytes: Number(r.sizeBytes ?? 0),
              url: r.url ?? "",
            })),
          }));

          const rawQuizzes = [
            ...chaptersList.flatMap((ch) =>
              (ch.quizzes ?? []).map((q) => ({ ...q, fallbackChapId: ch.id }))
            ),
            ...(structure.generalQuizzes ?? []).map((q) => ({
              ...q,
              fallbackChapId: chaptersList[0]?.id ?? "",
            })),
          ];

          const mappedQuizzes: DraftQuiz[] = rawQuizzes.map((q) => ({
            tempId: q.id,
            existingId: q.id,
            chapterTempId: q.chapterId || q.fallbackChapId || "",
            lessonTempId: q.lessonId ?? "",
            title: q.title,
            description: q.description ?? "",
            timeLimitMinutes: q.timeLimitMinutes ? String(q.timeLimitMinutes) : "20",
            passingScore: String(q.passingScore ?? 70),
            maxAttempts: String(q.maxAttempts ?? 3),
            randomizeQuestions: Boolean(q.randomizeQuestions ?? false),
            showResultsImmediately: q.showResultsImmediately !== false,
            allowAnswerReview: q.allowAnswerReview !== false,
            questions:
              Array.isArray(q.questions) && q.questions.length > 0
                ? q.questions.map((qq) => ({
                    id: qq.id || `q_${Math.random().toString(36).slice(2, 8)}`,
                    type:
                      (qq.type as DraftQuizQuestion["type"]) || "multiple_choice",
                    prompt: qq.prompt ?? "",
                    options:
                      Array.isArray(qq.options) && qq.options.length > 0
                        ? qq.options
                        : ["", "", "", ""],
                    correctIndex: Number(qq.correctIndex ?? 0),
                    correctIndices: Array.isArray(qq.correctIndices)
                      ? qq.correctIndices.map(Number)
                      : [Number(qq.correctIndex ?? 0)],
                    acceptedAnswer: Array.isArray(qq.acceptedAnswers)
                      ? qq.acceptedAnswers.join(", ")
                      : "",
                    marks: Number(qq.marks ?? 1),
                    explanation: qq.explanation ?? "",
                    imageUrl: qq.imageUrl ?? "",
                  }))
                : [makeEmptyDraftQuestion()],
          }));

          const rawAssignments = [
            ...chaptersList.flatMap((ch) =>
              (ch.assignments ?? []).map((a) => ({ ...a, fallbackChapId: ch.id }))
            ),
            ...(structure.generalAssignments ?? []).map((a) => ({
              ...a,
              fallbackChapId: chaptersList[0]?.id ?? "",
            })),
          ];

          const mappedAssignments: DraftAssignment[] = rawAssignments.map((a) => ({
            tempId: a.id,
            existingId: a.id,
            chapterTempId: a.chapterId || a.fallbackChapId || "",
            lessonTempId: a.lessonId ?? "",
            title: a.title,
            assignmentType: a.assignmentType ?? "practical",
            description: a.description ?? "",
            instructions: a.description ?? "",
            dueDate: toKigaliDateInput(a.dueDate),
            maxScore: String(a.maxScore ?? 100),
            passingScore: String(a.passingScore ?? 60),
            submissionFormat: a.submissionFormat ?? "text_or_file",
            allowedFileTypesText: Array.isArray(a.allowedFileTypes)
              ? a.allowedFileTypes.join(", ")
              : "pdf, docx, pptx, zip, png, jpg",
            maxFileSizeMb: String(a.maxFileSizeMb ?? 15),
            starterFiles: Array.isArray(a.starterFiles)
              ? a.starterFiles.map((sf, sfIdx) => ({
                  tempId: `sf_${a.id}_${sfIdx}`,
                  fileName: sf.fileName || "Reference File",
                  fileType: sf.fileType ?? "application/octet-stream",
                  sizeBytes: Number(sf.sizeBytes ?? 0),
                  url: sf.url ?? "",
                  ...(sf.documentId ? { documentId: sf.documentId } : {}),
                }))
              : [],
            rubric:
              Array.isArray(a.rubric) && a.rubric.length > 0
                ? a.rubric.map((r) => ({
                    criterion: String(r.criterion ?? ""),
                    maxMarks: Number(r.maxMarks ?? 10),
                    ...(r.description ? { description: String(r.description) } : {}),
                  }))
                : STANDARD_GUIDE,
          }));

          setDraftChapters(mappedChapters);
          setDraftLessons(mappedLessons);
          setDraftQuizzes(mappedQuizzes);
          setDraftAssignments(mappedAssignments);
          const sigs = new Map<string, string>();
          mappedChapters.forEach((c, i) => sigs.set(c.tempId, draftSignature(c, i)));
          mappedLessons.forEach((l, i) => sigs.set(l.tempId, draftSignature(l, i)));
          mappedQuizzes.forEach((q) => sigs.set(q.tempId, draftSignature(q, 0)));
          mappedAssignments.forEach((a) => sigs.set(a.tempId, draftSignature(a, 0)));
          savedSignatureRef.current = sigs;
        })
        .catch(() => {
          toast.error("This course could not be loaded. Close the window and open it again before changing anything.");
        })
        .finally(() => {
          if (!replaced()) setLoadingCurriculum(false);
        });
    } else {
      setLoadingCurriculum(false);
      setActivityId(activities[0]?.id ?? "");
      setTitle("");
      setSubtitle("");
      setCategory("");
      setSummary("");
      setDescription("");
      setCoverImage("");
      setLevel("beginner");
      setLanguage("English");
      setDurationLabel("");
      setEstimatedHours("");
      setInstructorName("");
      setTargetAudience("");
      setTagsText("");
      setObjectivesText("");
      setSkillsText("");
      setPrerequisitesText("");
      setRequiredCourseIds([]);
      setRequirementsText("");
      setEligibilityText("");
      setBenefitsText("");
      setGenderFocus(program?.slug === "girls-initiative" ? "female" : "all");
      setLocation("Kigali, Rwanda");
      setMode("online");
      setIsFree(true);
      setEnrolmentMode("apply");
      setPriceAmount("0");
      setMaxLearners("");
      setStartDate("");
      setEndDate("");
      setDeadline("");
      setAccessDurationDays("");
      setAgeMin("15");
      setAgeMax("35");
      setCertificateEnabled(true);
      setAllowDownloads(true);
      setAllowQuizRetakes(true);
      setRequireAllLessons(true);
      setRequireQuizzes(true);
      setRequireAssignments(true);
      setRequireModuleGate(false);
      setMinOverallScore("70");
      setSelectedMentorIds([]);
      setInitialMentorIds([]);
      setCertificateSignatoryName("Songa Scholars Foundation");
      setCertificateSignatoryTitle("Program Director");
      setStep7PreviewTab("summary");
      setScheduleKickoffSession(false);
      setKickoffTitle("");
      setKickoffDate("");
      setKickoffStartTime("10:00");
      setKickoffEndTime("11:30");
      setKickoffLocation("Online / Kigali");
      setKickoffMeetingLink("");
      setDraftChapters([]);
      setDraftLessons([]);
      setDraftQuizzes([]);
      setDraftAssignments([]);
    }
  }), [open, editingCourse, activities, activityId]);

  const readSyllabusText = async (file: File): Promise<string> => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (["txt", "md", "csv"].includes(ext)) return file.text();
    const mimeType =
      ext === "pdf"
        ? "application/pdf"
        : ext === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "";
    if (!mimeType) throw new Error("Upload the syllabus as PDF, Word (.docx) or a text file.");
    if (file.size > 3.5 * 1024 * 1024) throw new Error("The syllabus file must be 3.5 MB or smaller.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    toast.info(`Reading "${file.name}"…`);
    const res = await liveCoordinatorApi.extractSyllabusText({
      fileName: file.name,
      mimeType,
      dataBase64: btoa(binary),
    });
    return res.text;
  };

  const patchLesson = (tempId: string, patch: Partial<DraftChapterLesson>) =>
    setDraftLessons((prev) => prev.map((x) => (x.tempId === tempId ? { ...x, ...patch } : x)));

  const handleUploadDraftFile = async (tempId: string, file: File) => {
    const controller = new AbortController();
    uploadAbortRef.current.get(tempId)?.abort();
    uploadAbortRef.current.set(tempId, controller);
    patchLesson(tempId, { uploading: true, uploadPercent: 0, uploadProgressText: "Starting upload…" });
    let lastPercent = -1;
    try {
      const lesson = draftLessons.find((x) => x.tempId === tempId);
      const uploaded = await uploadCourseFile(file, {
        category: file.type.startsWith("video/") ? "course_video" : "course_material",
        alt: lesson?.title,
        signal: controller.signal,
        onProgress: (percent, detail) => {
          if (percent === lastPercent) return;
          lastPercent = percent;
          patchLesson(tempId, {
            uploadPercent: percent,
            uploadProgressText: describeUploadProgress(detail),
          });
        },
      });
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === tempId
            ? {
                ...x,
                uploading: false,
                uploadPercent: undefined,
                uploadProgressText: undefined,
                mediaId: uploaded.mediaId,
                uploadedFileName: file.name,
                url: uploaded.url || x.url,
                title: x.title.trim() ? x.title : file.name.replace(/\.[^.]+$/, ""),
              }
            : x
        )
      );
      toast.success(`Uploaded "${file.name}".`);
    } catch (err) {
      patchLesson(tempId, { uploading: false, uploadPercent: undefined, uploadProgressText: undefined });
      if (err instanceof UploadCancelledError) {
        toast.info(`Upload of "${file.name}" cancelled.`);
      } else {
        toast.error(err instanceof Error && err.message ? err.message : "Upload failed. You can also paste a video or file link.");
      }
    } finally {
      if (uploadAbortRef.current.get(tempId) === controller) uploadAbortRef.current.delete(tempId);
    }
  };

  const cancelDraftFileUpload = (tempId: string) => {
    uploadAbortRef.current.get(tempId)?.abort();
  };

  const handleUploadDraftImage = async (tempId: string, file: File) => {
    patchLesson(tempId, { uploadingImage: true });
    try {
      const uploaded = await uploadCourseFile(file, { category: "lesson_image" });
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === tempId
            ? { ...x, uploadingImage: false, imageUrl: uploaded.url || x.imageUrl }
            : x
        )
      );
      toast.success(`Image "${file.name}" uploaded.`);
    } catch (err) {
      patchLesson(tempId, { uploadingImage: false });
      toast.error(err instanceof Error && err.message ? err.message : "Image upload failed. You can also paste an image URL.");
    }
  };

  const handleUploadLessonCaptions = async (tempId: string, file: File) => {
    patchLesson(tempId, { uploadingCaptions: true });
    try {
      const uploaded = await uploadCourseFile(file, { category: "lesson_captions" });
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === tempId
            ? { ...x, uploadingCaptions: false, videoCaptionsUrl: uploaded.url || x.videoCaptionsUrl }
            : x
        )
      );
      toast.success(`Captions "${file.name}" uploaded.`);
    } catch (err) {
      patchLesson(tempId, { uploadingCaptions: false });
      toast.error(err instanceof Error && err.message ? err.message : "Captions upload failed. You can also paste a .vtt/.srt URL.");
    }
  };

  const moveDraftLesson = (tempId: string, dir: -1 | 1) => {
    setDraftLessons((prev) => {
      const idx = prev.findIndex((x) => x.tempId === tempId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const duplicateDraftLesson = (lesson: DraftChapterLesson) => {
    setDraftLessons((prev) => {
      const idx = prev.findIndex((x) => x.tempId === lesson.tempId);
      const copy: DraftChapterLesson = {
        ...lesson,
        tempId: `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        existingId: undefined,
        title: `${lesson.title || "Lesson"} (Copy)`,
        attachments: lesson.attachments.map((att) => ({
          ...att,
          tempId: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          existingId: undefined,
        })),
      };
      if (idx < 0) return [...prev, copy];
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    toast.success("Lesson duplicated.");
  };

  const handleUploadQuizQuestionImage = async (
    quizTempId: string,
    questionId: string,
    file: File
  ) => {
    const patchQuestion = (patch: Partial<DraftQuizQuestion>) =>
      setDraftQuizzes((prev) =>
        prev.map((qz) =>
          qz.tempId === quizTempId
            ? {
                ...qz,
                questions: qz.questions.map((item) =>
                  item.id === questionId ? { ...item, ...patch } : item
                ),
              }
            : qz
        )
      );
    patchQuestion({ uploadingImage: true });
    try {
      const uploaded = await uploadCourseFile(file, { category: "quiz_question_image" });
      patchQuestion({ uploadingImage: false, ...(uploaded.url ? { imageUrl: uploaded.url } : {}) });
      toast.success(`Question image "${file.name}" uploaded.`);
    } catch (err) {
      patchQuestion({ uploadingImage: false });
      toast.error(err instanceof Error && err.message ? err.message : "Image upload failed. You can paste an image URL.");
    }
  };

  const duplicateQuizQuestion = (quizTempId: string, question: DraftQuizQuestion) => {
    setDraftQuizzes((prev) =>
      prev.map((qz) => {
        if (qz.tempId !== quizTempId) return qz;
        const idx = qz.questions.findIndex((item) => item.id === question.id);
        const copy: DraftQuizQuestion = {
          ...question,
          id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          options: [...question.options],
          correctIndices: [...question.correctIndices],
        };
        const next = [...qz.questions];
        if (idx < 0) next.push(copy);
        else next.splice(idx + 1, 0, copy);
        return { ...qz, questions: next };
      })
    );
    toast.success("Question duplicated.");
  };

  const handleAiGenerateFullCourse = async (syllabusNotes?: string) => {
    const topicVal = title.trim() || aiTopic.trim();
    if (topicVal.length < 3) {
      toast.error("Please enter a Course Title first, then click Auto-Fill with AI.");
      return;
    }
    const combinedNotes = [
      subtitle.trim() ? `Subtitle: ${subtitle.trim()}` : "",
      category.trim() ? `Category: ${category.trim()}` : "",
      aiNotes.trim(),
      syllabusNotes?.trim() || "",
    ]
      .filter(Boolean)
      .join("\n");

    setAiBusyKey("full");
    try {
      const res = await liveCoordinatorApi.generateCourseAiDraft<{
        courseInfo: {
          title: string;
          subtitle?: string;
          category?: string;
          summary: string;
          description: string;
          level?: "beginner" | "intermediate" | "advanced";
          durationLabel?: string;
          estimatedHours?: number;
          targetAudience?: string;
          learningObjectives?: string[];
          skills?: string[];
          prerequisites?: string[];
          tags?: string[];
        };
        chapters: Array<{
          title: string;
          description?: string;
          learningObjectives?: string[];
        }>;
        lessons?: Array<{
          chapterIndex: number;
          title: string;
          type?: "video" | "text" | "practical" | "slides" | "document";
          durationMinutes?: number;
          description?: string;
          contentMarkdown?: string;
          practicalInstructions?: string;
          videoTranscript?: string;
        }>;
        quizzes?: Array<{
          chapterIndex: number;
          title: string;
          description?: string;
          timeLimitMinutes?: number;
          passingScore?: number;
          maxAttempts?: number;
          questions: Array<{
            type?: "multiple_choice" | "multi_select" | "true_false" | "fill_blank" | "short_answer";
            prompt: string;
            options?: string[];
            correctIndex?: number;
            correctIndices?: number[];
            acceptedAnswer?: string;
            marks?: number;
            explanation?: string;
          }>;
        }>;
        assignments?: Array<{
          chapterIndex: number;
          title: string;
          assignmentType?: string;
          description?: string;
          instructions?: string;
          maxScore?: number;
          passingScore?: number;
          submissionFormat?: string;
          rubric?: Array<{ criterion: string; maxMarks: number }>;
        }>;
        completionRules?: {
          minOverallScore?: number;
          requireAllLessons?: boolean;
          requireQuizzes?: boolean;
          requireAssignments?: boolean;
        };
      }>({
        mode: "full_course",
        programName: program?.name || "Songa Scholars Foundation",
        topic: topicVal,
        level,
        durationLabel: durationLabel.trim() || "6 Weeks",
        moduleCount: Math.min(8, Math.max(2, Number(aiModuleCount) || 3)),
        ...(combinedNotes ? { notes: combinedNotes } : {}),
      });

      const info = res.courseInfo;
      setTitle(info.title || topicVal);
      if (info.subtitle) setSubtitle(info.subtitle);
      if (info.category) setCategory(info.category);
      if (info.summary) setSummary(info.summary);
      if (info.description) setDescription(info.description);
      if (info.level) setLevel(info.level);
      if (info.durationLabel) setDurationLabel(info.durationLabel);
      if (info.estimatedHours) setEstimatedHours(String(info.estimatedHours));
      if (info.targetAudience) setTargetAudience(info.targetAudience);
      if (info.learningObjectives?.length) {
        setObjectivesText(info.learningObjectives.join("\n"));
      }
      if (info.skills?.length) setSkillsText(info.skills.join(", "));
      if (info.prerequisites?.length) {
        setPrerequisitesText(info.prerequisites.join("\n"));
      }
      if (info.tags?.length) setTagsText(info.tags.join(", "));

      const nowMs = Date.now();
      const newChapters: DraftChapter[] = (res.chapters ?? []).map((ch, idx) => ({
        tempId: `ai-chap-${nowMs}-${idx}`,
        title: ch.title,
        description: ch.description ?? "",
        objectivesText: (ch.learningObjectives ?? []).join("\n"),
      }));
      setDraftChapters(newChapters);

      const newLessons: DraftChapterLesson[] = (res.lessons ?? []).map((l, idx) => {
        const ch = newChapters[l.chapterIndex] ?? newChapters[0];
        return {
          tempId: `ai-lesson-${nowMs}-${idx}`,
          chapterTempId: ch?.tempId ?? "",
          moduleName: ch?.title ?? "Module 1",
          title: l.title,
          type: (l.type as DraftChapterLesson["type"]) || "video",
          url: "",
          imageUrl: "",
          durationMinutes: String(l.durationMinutes ?? 20),
          description: l.description ?? "",
          contentMarkdown: l.contentMarkdown ?? "",
          practicalInstructions: l.practicalInstructions ?? "",
          videoTranscript: l.videoTranscript ?? "",
          videoCaptionsUrl: "",
          attachments: [],
        };
      });
      setDraftLessons(newLessons);

      const newQuizzes: DraftQuiz[] = (res.quizzes ?? []).map((qz, idx) => {
        const ch = newChapters[qz.chapterIndex] ?? newChapters[0];
        return {
          tempId: `ai-qz-${nowMs}-${idx}`,
          chapterTempId: ch?.tempId ?? "",
          title: qz.title,
          description: qz.description ?? "",
          timeLimitMinutes: String(qz.timeLimitMinutes ?? 15),
          passingScore: String(qz.passingScore ?? 70),
          maxAttempts: String(qz.maxAttempts ?? 3),
          randomizeQuestions: false,
          showResultsImmediately: true,
          allowAnswerReview: true,
          questions: (qz.questions ?? []).map((qq, qIdx) => ({
            id: `ai-q-${nowMs}-${idx}-${qIdx}`,
            type: qq.type || "multiple_choice",
            prompt: qq.prompt,
            options:
              qq.type === "true_false"
                ? ["True", "False"]
                : qq.options?.length
                ? qq.options
                : ["Option A", "Option B", "Option C", "Option D"],
            correctIndex: Number(qq.correctIndex ?? 0),
            correctIndices: qq.correctIndices?.length ? qq.correctIndices : [0],
            acceptedAnswer: qq.acceptedAnswer ?? "",
            marks: Number(qq.marks ?? 1),
            explanation: qq.explanation ?? "",
            imageUrl: "",
          })),
        };
      });
      setDraftQuizzes(newQuizzes);

      const newAssignments: DraftAssignment[] = (res.assignments ?? []).map(
        (asg, idx) => {
          const ch = newChapters[asg.chapterIndex] ?? newChapters[0];
          return {
            tempId: `ai-asg-${nowMs}-${idx}`,
            chapterTempId: ch?.tempId ?? "",
            title: asg.title,
            assignmentType: asg.assignmentType || "practical",
            description: asg.description ?? "",
            instructions: asg.instructions ?? asg.description ?? "",
            dueDate: "",
            maxScore: String(asg.maxScore ?? 100),
            passingScore: String(asg.passingScore ?? 60),
            submissionFormat: asg.submissionFormat || "text_or_file",
            allowedFileTypesText: "pdf, docx, pptx, zip, png, jpg",
            maxFileSizeMb: "15",
            starterFiles: [],
            rubric:
              asg.rubric?.length
                ? asg.rubric
                : STANDARD_GUIDE,
          };
        }
      );
      setDraftAssignments(newAssignments);

      if (res.completionRules) {
        if (res.completionRules.minOverallScore !== undefined) {
          setMinOverallScore(String(res.completionRules.minOverallScore));
        }
        if (res.completionRules.requireAllLessons !== undefined) {
          setRequireAllLessons(res.completionRules.requireAllLessons);
        }
        if (res.completionRules.requireQuizzes !== undefined) {
          setRequireQuizzes(res.completionRules.requireQuizzes);
        }
        if (res.completionRules.requireAssignments !== undefined) {
          setRequireAssignments(res.completionRules.requireAssignments);
        }
      }

      setShowAiPanel(false);
      toast.success(
        `AI generated ${newChapters.length} modules, ${newLessons.length} lessons, ${newQuizzes.length} quizzes, and ${newAssignments.length} assignments! Review each step and attach your videos/files before publishing.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI course generation failed.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiSuggestChapters = async () => {
    const topicVal = title.trim() || aiTopic.trim();
    if (topicVal.length < 3) {
      toast.error("Enter a Course Title in Step 1 first.");
      return;
    }
    setAiBusyKey("chapters");
    try {
      const res = await liveCoordinatorApi.generateCourseAiDraft<{
        chapters: Array<{
          title: string;
          description?: string;
          learningObjectives?: string[];
        }>;
      }>({
        mode: "chapters",
        programName: program?.name || "Songa Scholars Foundation",
        topic: topicVal,
        level,
        moduleCount: Math.min(8, Math.max(2, Number(aiModuleCount) || 4)),
      });
      const nowMs = Date.now();
      const mapped: DraftChapter[] = (res.chapters ?? []).map((ch, idx) => ({
        tempId: `ai-chap-${nowMs}-${idx}`,
        title: ch.title,
        description: ch.description ?? "",
        objectivesText: (ch.learningObjectives ?? []).join("\n"),
      }));
      setDraftChapters((prev) => [...prev, ...mapped]);
      toast.success(`Added ${mapped.length} AI-suggested chapters.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not suggest chapters.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiWriteLesson = async (lesson: DraftChapterLesson) => {
    const lessonName = lesson.title.trim() || title.trim();
    if (lessonName.length < 2) {
      toast.error("Enter a Lesson Title first.");
      return;
    }
    setAiBusyKey(lesson.tempId);
    try {
      const res = await liveCoordinatorApi.generateCourseAiDraft<{
        description?: string;
        contentMarkdown?: string;
        practicalInstructions?: string;
        videoTranscript?: string;
        durationMinutes?: number;
      }>({
        mode: "lesson_content",
        programName: program?.name || "Songa Scholars Foundation",
        topic: title.trim() || lessonName,
        chapterTitle: lesson.moduleName || "Module 1",
        lessonTitle: lessonName,
      });
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === lesson.tempId
            ? {
                ...x,
                description: res.description || x.description,
                contentMarkdown: res.contentMarkdown || x.contentMarkdown,
                practicalInstructions:
                  res.practicalInstructions || x.practicalInstructions,
                videoTranscript: res.videoTranscript || x.videoTranscript,
                durationMinutes: res.durationMinutes
                  ? String(res.durationMinutes)
                  : x.durationMinutes,
              }
            : x
        )
      );
      toast.success(`AI wrote notes, exercise & transcript for "${lessonName}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate lesson.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiGenerateQuizQuestions = async (qz: DraftQuiz) => {
    const linkedChap = draftChapters.find((c) => c.tempId === qz.chapterTempId);
    setAiBusyKey(qz.tempId);
    try {
      const res = await liveCoordinatorApi.generateCourseAiDraft<{
        questions: Array<{
          type?: "multiple_choice" | "multi_select" | "true_false" | "fill_blank" | "short_answer";
          prompt: string;
          options?: string[];
          correctIndex?: number;
          correctIndices?: number[];
          acceptedAnswer?: string;
          marks?: number;
          explanation?: string;
        }>;
      }>({
        mode: "quiz_questions",
        programName: program?.name || "Songa Scholars Foundation",
        topic: title.trim() || qz.title.trim() || "Course Quiz",
        chapterTitle: linkedChap?.title || qz.title.trim() || "Module 1",
        questionCount: 4,
      });
      const nowMs = newIdBase();
      const added: DraftQuizQuestion[] = (res.questions ?? []).map((qq, idx) => ({
        id: `ai-q-${nowMs}-${idx}`,
        type: qq.type || "multiple_choice",
        prompt: qq.prompt,
        options:
          qq.type === "true_false"
            ? ["True", "False"]
            : qq.options?.length
            ? qq.options
            : ["Option A", "Option B", "Option C", "Option D"],
        correctIndex: Number(qq.correctIndex ?? 0),
        correctIndices: qq.correctIndices?.length ? qq.correctIndices : [0],
        acceptedAnswer: qq.acceptedAnswer ?? "",
        marks: Number(qq.marks ?? 1),
        explanation: qq.explanation ?? "",
        imageUrl: "",
      }));
      setDraftQuizzes((prev) =>
        prev.map((x) =>
          x.tempId === qz.tempId
            ? {
                ...x,
                questions: [
                  ...x.questions.filter((existing) => existing.prompt.trim().length > 0),
                  ...added,
                ],
              }
            : x
        )
      );
      toast.success(`Added ${added.length} AI quiz questions.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate questions.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleAiGenerateAssignment = async (asg: DraftAssignment) => {
    const linkedChap = draftChapters.find((c) => c.tempId === asg.chapterTempId);
    setAiBusyKey(asg.tempId);
    try {
      const res = await liveCoordinatorApi.generateCourseAiDraft<{
        title?: string;
        assignmentType?: string;
        description?: string;
        instructions?: string;
        maxScore?: number;
        passingScore?: number;
        submissionFormat?: string;
        rubric?: Array<{ criterion: string; maxMarks: number }>;
      }>({
        mode: "assignment",
        programName: program?.name || "Songa Scholars Foundation",
        topic: title.trim() || asg.title.trim() || "Practical Course Task",
        chapterTitle: linkedChap?.title || "Module 1",
      });
      setDraftAssignments((prev) =>
        prev.map((x) =>
          x.tempId === asg.tempId
            ? {
                ...x,
                title: x.title.trim() ? x.title : res.title || x.title,
                assignmentType: res.assignmentType || x.assignmentType,
                description: res.description || x.description,
                instructions: res.instructions || x.instructions,
                maxScore: res.maxScore ? String(res.maxScore) : x.maxScore,
                passingScore: res.passingScore
                  ? String(res.passingScore)
                  : x.passingScore,
                rubric: res.rubric?.length ? res.rubric : x.rubric,
              }
            : x
        )
      );
      toast.success("AI generated assignment instructions & rubric.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate assignment.");
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleUploadAssignmentStarterFile = async (tempId: string, file: File) => {
    const patchAsg = (patch: (x: DraftAssignment) => Partial<DraftAssignment>) =>
      setDraftAssignments((prev) =>
        prev.map((x) => (x.tempId === tempId ? { ...x, ...patch(x) } : x))
      );
    patchAsg(() => ({ uploadingStarter: true }));
    try {
      const uploaded = await uploadCourseFile(file, { category: "assignment_starter" });
      const ext = file.name.split(".").pop()?.toLowerCase() || "file";
      patchAsg((x) => ({
        uploadingStarter: false,
        starterFiles: [
          ...x.starterFiles,
          {
            tempId: `sf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            fileType: (uploaded.mimeType || ext).slice(0, 120),
            sizeBytes: file.size,
            mediaId: uploaded.mediaId,
            url: uploaded.url,
          },
        ],
      }));
      toast.success(`Starter file "${file.name}" attached.`);
    } catch (err) {
      patchAsg(() => ({ uploadingStarter: false }));
      toast.error(err instanceof Error && err.message ? err.message : "Could not upload starter file.");
    }
  };

  const handleUploadLessonAttachment = async (tempId: string, file: File) => {
    patchLesson(tempId, { uploadingAttachment: true });
    try {
      let lastPercent = -1;
      const uploaded = await uploadCourseFile(file, {
        category: "lesson_resource",
        onProgress: (percent, detail) => {
          if (percent === lastPercent) return;
          lastPercent = percent;
          patchLesson(tempId, { attachmentProgressText: describeUploadProgress(detail) });
        },
      });
      const ext = file.name.split(".").pop()?.toLowerCase() || "file";
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === tempId
            ? {
                ...x,
                uploadingAttachment: false,
                attachmentProgressText: undefined,
                attachments: [
                  ...x.attachments,
                  {
                    tempId: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    fileName: file.name,
                    fileType: ext,
                    sizeBytes: file.size,
                    mediaId: uploaded.mediaId,
                    url: uploaded.url || undefined,
                  },
                ],
              }
            : x
        )
      );
      toast.success(`Attached "${file.name}" to lesson.`);
    } catch (err) {
      patchLesson(tempId, { uploadingAttachment: false, attachmentProgressText: undefined });
      toast.error(err instanceof Error && err.message ? err.message : "Could not upload the file.");
    }
  };

  const moveChapter = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draftChapters.length) return;
    setDraftChapters((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const canPublish = canPublishCourses(activeDemoUser?.role);
  const currentPublishStatus = editingCourse?.publishStatus ?? "draft";
  // A published course, or one already in review, keeps its status when it is saved.
  const finalStatus: "published" | "under_review" | null =
    currentPublishStatus === "published"
      ? null
      : canPublish
        ? "published"
        : currentPublishStatus === "under_review"
          ? null
          : "under_review";

  const submitCourse = async (nextStatus: "published" | "under_review" | null) => {
    const uploadsInFlight =
      draftLessons.filter(
        (l) => l.uploading || l.uploadingImage || l.uploadingCaptions || l.uploadingAttachment
      ).length +
      draftQuizzes.reduce(
        (n, q) => n + q.questions.filter((qq) => qq.uploadingImage).length,
        0
      ) +
      draftAssignments.filter((a) => a.uploadingStarter).length;
    if (uploadsInFlight > 0) {
      toast.error(
        `Please wait: ${uploadsInFlight} file upload${uploadsInFlight === 1 ? " is" : "s are"} still in progress. Save once ${uploadsInFlight === 1 ? "it finishes" : "they finish"} so the files are included.`
      );
      return;
    }
    if (!program) {
      toast.error("Program scope is still loading. Please try again.");
      return;
    }
    const resolvedActivityId = activityId || activities[0]?.id || "";
    if (!resolvedActivityId) {
      toast.error("Please select a Program Activity.");
      setStep("info");
      return;
    }
    if (title.trim().length < 3) {
      toast.error("Course Title must be at least 3 characters.");
      setStep("info");
      return;
    }
    const effectiveDescription = description.trim() || summary.trim();
    const effectiveSummary = summary.trim() || description.trim().slice(0, 240);
    if (effectiveDescription.length < 10) {
      toast.error("Course Description must be at least 10 characters.");
      setStep("info");
      return;
    }


    const safeIsoDate = (raw: string, fallbackDaysFromNow: number) => {
      if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return kigaliEndOfDayIso(raw);
      }
      return new Date(Date.now() + fallbackDaysFromNow * 86400000).toISOString();
    };

    const parsedAgeMin = Math.max(15, Math.min(35, Number(ageMin) || 15));
    const parsedAgeMax = Math.max(parsedAgeMin, Math.min(35, Number(ageMax) || 35));

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        category: category.trim().length >= 2 ? category.trim() : "Course",
        summary: effectiveSummary,
        description: effectiveDescription,
        location: location.trim().length >= 2 ? location.trim() : "Kigali, Rwanda",
        mode,
        ageMin: parsedAgeMin,
        ageMax: parsedAgeMax,
        deadline: safeIsoDate(deadline, 60),
        startDate: startDate ? safeIsoDate(startDate, 0) : undefined,
        endDate: endDate ? safeIsoDate(endDate, 90) : null,
        level,
        language: language.trim() || "English",
        durationLabel: durationLabel.trim() || undefined,
        estimatedHours: Math.max(0, Math.round(Number(estimatedHours) || 0)),
        instructorName: instructorName.trim() || undefined,
        targetAudience: targetAudience.trim() || undefined,
        tags: splitLines(tagsText),
        learningObjectives: splitLinesOnly(objectivesText),
        skills: splitLines(skillsText),
        prerequisites: splitLinesOnly(prerequisitesText),
        requiredCourseIds,
        requirements: splitLinesOnly(requirementsText),
        eligibility: splitLinesOnly(eligibilityText),
        benefits: splitLinesOnly(benefitsText),
        genderFocus,
        isFree,
        enrolmentMode: isFree ? enrolmentMode : "apply",
        priceAmount: isFree ? 0 : Math.max(0, Number(priceAmount) || 0),
        maxLearners: maxLearners.trim()
          ? Math.max(1, Math.round(Number(maxLearners) || 60))
          : null,
        accessDurationDays: accessDurationDays.trim()
          ? Math.max(1, Math.round(Number(accessDurationDays) || 180))
          : null,
        certificateEnabled,
        certificateSignatoryName:
          certificateSignatoryName.trim() || "Songa Scholars Foundation",
        certificateSignatoryTitle:
          certificateSignatoryTitle.trim() || "Program Director",
        allowDownloads,
        allowQuizRetakes,
        completionRules: {
          requireAllLessons,
          requireQuizzes,
          requireAssignments,
          requireModuleGate,
          minOverallScore: Math.max(
            0,
            Math.min(100, Math.round(Number(minOverallScore) || 70))
          ),
        },
        ...(coverImage.trim() &&
        !(editingCourse && coverImage.trim() === (editingCourse.coverImage ?? "").trim())
          ? { coverImageUrl: coverImage.trim() }
          : {}),
      };

      const synced = syncedIdsRef.current;
      const failures: string[] = [];
      const errText = (err: unknown) =>
        err instanceof Error && err.message ? err.message : "Unknown error";
      let courseId = editingCourse?.id ?? synced.get("__course") ?? "";
      if (courseId) {
        await liveCoordinatorApi.updateOpportunity(courseId, payload);
      } else {
        const baseSlug = slugify(title) || "course";
        const createdCourse = (await liveCoordinatorApi.createOpportunity({
          ...payload,
          slug: `${baseSlug}-${Date.now().toString(36)}`,
          programId: program.id,
          activityId: resolvedActivityId,
          opensAt: nowIso,
          status: "draft",
          publishStatus: "draft",
        })) as { id?: string };
        courseId = createdCourse?.id ?? "";
        if (courseId) synced.set("__course", courseId);
      }

      const validChapters = draftChapters.filter((c) => c.title.trim().length >= 2);
      const validLessons = draftLessons.filter((l) => l.title.trim().length >= 2);
      const validQuizzes = draftQuizzes.filter((q) => q.title.trim().length >= 3);
      const validAssignments = draftAssignments.filter(
        (a) => a.title.trim().length >= 2
      );
      const hasDeletions =
        deletedChapterIds.length > 0 ||
        deletedLessonIds.length > 0 ||
        deletedResourceIds.length > 0 ||
        deletedQuizIds.length > 0 ||
        deletedAssignmentIds.length > 0;

      const hasKickoffSession =
        scheduleKickoffSession &&
        kickoffTitle.trim().length >= 3 &&
        /^\d{4}-\d{2}-\d{2}$/.test(kickoffDate);

      if (
        validChapters.length > 0 ||
        validLessons.length > 0 ||
        validQuizzes.length > 0 ||
        validAssignments.length > 0 ||
        hasKickoffSession ||
        hasDeletions
      ) {
        let targetCohortId = editingCohortId || synced.get("__cohort") || "";
        if (!targetCohortId && !hasDeletions) {
          const createdCohort = (await liveCoordinatorApi.createCohort({
            ...(courseId ? { opportunityId: courseId } : {}),
            activityId: resolvedActivityId,
            name: `${title.trim()} Cohort`,
            startDate: startDate ? safeIsoDate(startDate, 0) : nowIso,
            endDate: safeIsoDate(endDate, 90),
            location: location.trim() || "Kigali, Rwanda",
            capacity: Math.min(
              500,
              Math.max(1, Math.round(Number(maxLearners) || 50))
            ),
            status: "in_progress",
          })) as { id?: string };
          targetCohortId = createdCohort?.id ?? "";
          if (targetCohortId) synced.set("__cohort", targetCohortId);
        }

        // Delete removed existing items first (children before parents)
        // (each level runs in parallel; levels stay ordered)
        const limit = createLimiter(5);
        const savedSigs = savedSignatureRef.current;
        const isUnchanged = (tempId: string, item: unknown, order: number) =>
          savedSigs.get(tempId) === draftSignature(item, order);
        const markSaved = (tempId: string, item: unknown, order: number) =>
          savedSigs.set(tempId, draftSignature(item, order));
        await Promise.all([
          ...deletedQuizIds.map((id) => limit(() => liveCoordinatorApi.deleteQuiz(id).catch(() => undefined))),
          ...deletedAssignmentIds.map((id) => limit(() => liveCoordinatorApi.deleteAssignment(id).catch(() => undefined))),
          ...deletedResourceIds.map((id) => limit(() => liveCoordinatorApi.deleteLessonResource(id).catch(() => undefined))),
        ]);
        await Promise.all(
          deletedLessonIds.map((id) => limit(() => liveCoordinatorApi.deleteMaterial(id).catch(() => undefined)))
        );
        await Promise.all(
          deletedChapterIds.map((id) => limit(() => liveCoordinatorApi.deleteChapter(id).catch(() => undefined)))
        );

        if (targetCohortId) {
          const realChapterIdByTemp = new Map<string, string>();
          const realChapterIdByName = new Map<string, string>();

          await Promise.all(validChapters.map((ch, cIdx) => limit(async () => {
            const chExistingId = ch.existingId ?? synced.get(ch.tempId);
            try {
              if (chExistingId && isUnchanged(ch.tempId, ch, cIdx)) {
                realChapterIdByTemp.set(ch.tempId, chExistingId);
                realChapterIdByName.set(ch.title.trim(), chExistingId);
              } else if (chExistingId) {
                await liveCoordinatorApi.updateChapter(chExistingId, {
                  title: ch.title.trim(),
                  description: ch.description.trim() || null,
                  learningObjectives: splitLines(ch.objectivesText),
                  chapterOrder: cIdx + 1,
                });
                realChapterIdByTemp.set(ch.tempId, chExistingId);
                realChapterIdByName.set(ch.title.trim(), chExistingId);
              } else {
                const createdChap = (await liveCoordinatorApi.createChapter({
                  cohortId: targetCohortId,
                  title: ch.title.trim(),
                  ...(ch.description.trim()
                    ? { description: ch.description.trim() }
                    : {}),
                  learningObjectives: splitLines(ch.objectivesText),
                  chapterOrder: cIdx + 1,
                })) as { id?: string };
                if (createdChap?.id) {
                  synced.set(ch.tempId, createdChap.id);
                  realChapterIdByTemp.set(ch.tempId, createdChap.id);
                  realChapterIdByName.set(ch.title.trim(), createdChap.id);
                }
              }
              markSaved(ch.tempId, ch, cIdx);
            } catch (err) {
              failures.push(`Chapter "${ch.title.trim()}": ${errText(err)}`);
            }
          })));

          // Lessons whose module has no chapter yet: create those chapters once,
          // before lessons are saved in parallel.
          {
            let autoOrder = validChapters.length + 1;
            for (const l of validLessons) {
              const linked = validChapters.find((c) => c.tempId === l.chapterTempId);
              const modName = linked?.title.trim() || l.moduleName.trim() || "Chapter 1";
              if (realChapterIdByTemp.get(l.chapterTempId) || realChapterIdByName.get(modName)) continue;
              try {
                const createdChap = (await liveCoordinatorApi.createChapter({
                  cohortId: targetCohortId,
                  title: modName,
                  chapterOrder: autoOrder,
                })) as { id?: string };
                if (createdChap?.id) realChapterIdByName.set(modName, createdChap.id);
              } catch {
                // The lesson falls back to its module name
              }
              autoOrder += 1;
            }
          }

          const lessonTasks = validLessons.map((l, i) => limit(async () => {
            const linkedChap = validChapters.find(
              (c) => c.tempId === l.chapterTempId
            );
            const modName =
              linkedChap?.title.trim() || l.moduleName.trim() || "Chapter 1";
            const chapId =
              realChapterIdByTemp.get(l.chapterTempId) ||
              realChapterIdByName.get(modName);

            let validUrl: string | undefined;
            if (l.url.trim()) {
              try {
                new URL(l.url.trim());
                validUrl = l.url.trim();
              } catch {
                validUrl = undefined;
              }
            }
            let validImageUrl: string | undefined;
            if (l.imageUrl.trim()) {
              try {
                new URL(l.imageUrl.trim());
                validImageUrl = l.imageUrl.trim();
              } catch {
                validImageUrl = undefined;
              }
            }
            let validCaptionsUrl: string | undefined;
            if (l.videoCaptionsUrl.trim()) {
              try {
                new URL(l.videoCaptionsUrl.trim());
                validCaptionsUrl = l.videoCaptionsUrl.trim();
              } catch {
                validCaptionsUrl = undefined;
              }
            }
            const mins = Number.parseInt(l.durationMinutes, 10);
            const lessonCategory =
              l.type === "video"
                ? "Video Lesson"
                : l.type === "text"
                ? "Text Lesson"
                : l.type === "practical"
                ? "Practical Exercise"
                : "Course Material";

            let lessonId = l.existingId ?? synced.get(l.tempId);
            try {
            if (lessonId && isUnchanged(l.tempId, l, i)) {
              // unchanged since it was loaded or last saved
            } else if (lessonId) {
              await liveCoordinatorApi.updateMaterial(lessonId, {
                chapterId: chapId ?? null,
                title: l.title.trim(),
                type: l.type,
                category: lessonCategory,
                url: validUrl ?? null,
                ...(l.mediaId ? { mediaId: l.mediaId } : {}),
                videoThumbnailUrl: validImageUrl ?? null,
                videoTranscript: l.videoTranscript.trim() || null,
                videoCaptionsUrl: validCaptionsUrl ?? null,
                moduleName: modName,
                lessonOrder: i + 1,
                description: l.description.trim() || null,
                contentMarkdown: l.contentMarkdown.trim() || null,
                practicalInstructions: l.practicalInstructions.trim() || null,
                durationMinutes: Number.isFinite(mins) && mins > 0 ? mins : null,
              });
            } else {
              const createdMat = (await liveCoordinatorApi.createMaterial({
                cohortId: targetCohortId,
                ...(chapId ? { chapterId: chapId } : {}),
                title: l.title.trim(),
                type: l.type,
                category: lessonCategory,
                ...(validUrl ? { url: validUrl } : {}),
                ...(l.mediaId ? { mediaId: l.mediaId } : {}),
                ...(validImageUrl ? { videoThumbnailUrl: validImageUrl } : {}),
                ...(l.videoTranscript.trim()
                  ? { videoTranscript: l.videoTranscript.trim() }
                  : {}),
                ...(validCaptionsUrl ? { videoCaptionsUrl: validCaptionsUrl } : {}),
                moduleName: modName,
                lessonOrder: i + 1,
                ...(l.description.trim() ? { description: l.description.trim() } : {}),
                ...(l.contentMarkdown.trim()
                  ? { contentMarkdown: l.contentMarkdown.trim() }
                  : {}),
                ...(l.practicalInstructions.trim()
                  ? { practicalInstructions: l.practicalInstructions.trim() }
                  : {}),
                ...(Number.isFinite(mins) && mins > 0 ? { durationMinutes: mins } : {}),
              })) as { id?: string };
              lessonId = createdMat?.id;
              if (lessonId) synced.set(l.tempId, lessonId);
            }
            } catch (err) {
              failures.push(`Lesson "${l.title.trim()}": ${errText(err)}`);
              return;
            }

            const savedLessonId = lessonId;
            let attachmentsOk = true;
            if (savedLessonId && l.attachments.length > 0) {
              await Promise.all(l.attachments.map(async (att) => {
                if (att.existingId || synced.has(att.tempId)) return;
                try {
                  const createdRes = (await liveCoordinatorApi.createLessonResource(savedLessonId, {
                    fileName: att.fileName,
                    fileType: (att.fileType || "file").slice(0, 80),
                    sizeBytes: att.sizeBytes,
                    ...(att.mediaId ? { mediaId: att.mediaId } : {}),
                    ...(att.documentId ? { documentId: att.documentId } : {}),
                    ...(att.url ? { url: att.url } : {}),
                    allowDownload: allowDownloads,
                  })) as { id?: string } | undefined;
                  synced.set(att.tempId, createdRes?.id ?? "created");
                } catch (err) {
                  attachmentsOk = false;
                  failures.push(`File "${att.fileName}": ${errText(err)}`);
                }
              }));
            }
            if (attachmentsOk) markSaved(l.tempId, l, i);
          }));

          // Sync Step 4 Quizzes
          const quizTasks = validQuizzes.map((qz) => limit(async () => {
            const validQuestions = qz.questions
              .filter((qq) => qq.prompt.trim().length >= 2)
              .map((qq) => {
                const cleanOpts =
                  qq.type === "true_false"
                    ? ["True", "False"]
                    : qq.options.map((o) => o.trim()).filter(Boolean);
                return {
                  id: qq.id.slice(0, 64),
                  type: qq.type,
                  prompt: qq.prompt.trim(),
                  options: cleanOpts.slice(0, 10),
                  ...(qq.type === "multiple_choice" || qq.type === "true_false"
                    ? {
                        correctIndex: Math.min(
                          qq.correctIndex,
                          Math.max(0, Math.min(cleanOpts.length, 10) - 1)
                        ),
                      }
                    : {}),
                  ...(qq.type === "multi_select"
                    ? {
                        correctIndices: Array.from(
                          new Set(
                            (qq.correctIndices ?? []).filter(
                              (idx) => idx >= 0 && idx < Math.min(cleanOpts.length, 10)
                            )
                          )
                        ),
                      }
                    : {}),
                  ...(qq.type === "short_answer" || qq.type === "fill_blank"
                    ? {
                        acceptedAnswers: qq.acceptedAnswer
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      }
                    : {}),
                  marks: Math.max(0.5, Number(qq.marks) || 1),
                  ...(qq.explanation.trim()
                    ? { explanation: qq.explanation.trim() }
                    : {}),
                  ...(qq.imageUrl.trim() ? { imageUrl: qq.imageUrl.trim() } : {}),
                };
              });
            if (validQuestions.length === 0) return;
            const realChapId = realChapterIdByTemp.get(qz.chapterTempId);
            const realLessonId = qz.lessonTempId
              ? synced.get(qz.lessonTempId) ?? qz.lessonTempId
              : undefined;
            const quizPayload = {
              cohortId: targetCohortId,
              ...(realChapId ? { chapterId: realChapId } : {}),
              ...(realLessonId ? { lessonId: realLessonId } : {}),
              title: qz.title.trim(),
              ...(qz.description.trim() ? { description: qz.description.trim() } : {}),
              timeLimitMinutes: qz.timeLimitMinutes
                ? Math.min(360, Math.max(1, Math.round(Number(qz.timeLimitMinutes) || 20)))
                : undefined,
              passingScore: Math.max(1, Math.min(100, Math.round(Number(qz.passingScore) || 70))),
              maxAttempts: Math.min(50, Math.max(1, Math.round(Number(qz.maxAttempts) || 3))),
              randomizeQuestions: qz.randomizeQuestions,
              showResultsImmediately: qz.showResultsImmediately,
              allowAnswerReview: qz.allowAnswerReview,
              questions: validQuestions,
            };
            const quizId = qz.existingId ?? synced.get(qz.tempId);
            try {
              if (quizId && isUnchanged(qz.tempId, qz, 0)) {
                // unchanged
              } else if (quizId) {
                // cohortId is fixed at creation; the update schema rejects it
                const { cohortId: _omitCohort, ...quizUpdate } = quizPayload;
                void _omitCohort;
                await liveCoordinatorApi.updateQuiz(quizId, quizUpdate);
              } else {
                const createdQuiz = (await liveCoordinatorApi.createQuiz(quizPayload)) as
                  | { id?: string }
                  | undefined;
                if (createdQuiz?.id) synced.set(qz.tempId, createdQuiz.id);
              }
              markSaved(qz.tempId, qz, 0);
            } catch (err) {
              failures.push(`Quiz "${qz.title.trim()}": ${errText(err)}`);
            }
          }));

          // Sync Step 5 Assignments
          const assignmentTasks = validAssignments.map((asg) => limit(async () => {
            const realChapId = realChapterIdByTemp.get(asg.chapterTempId);
            const realLessonId = asg.lessonTempId
              ? synced.get(asg.lessonTempId) ?? asg.lessonTempId
              : undefined;
            const asgPayload = {
              cohortId: targetCohortId,
              ...(realChapId ? { chapterId: realChapId } : {}),
              ...(realLessonId ? { lessonId: realLessonId } : {}),
              title: asg.title.trim(),
              description: (
                asg.description.trim() ||
                asg.instructions.trim() ||
                `${asg.title.trim()} assignment`
              ).padEnd(5, "."),
              ...(asg.instructions.trim()
                ? { instructions: asg.instructions.trim() }
                : {}),
              assignmentType: asg.assignmentType || "practical",
              dueDate: safeIsoDate(asg.dueDate, 14),
              maxScore: Math.min(1000, Math.max(1, Math.round(Number(asg.maxScore) || 100))),
              passingScore: Math.min(1000, Math.max(0, Math.round(Number(asg.passingScore) || 60))),
              submissionFormat: asg.submissionFormat || "text_or_file",
              allowedFileTypes: asg.allowedFileTypesText
                .split(/[\s,]+/)
                .map((s) => s.replace(/^\./, "").trim().toLowerCase())
                .filter((t) => t && t.length <= 20)
                .slice(0, 20),
              maxFileSizeMb: Math.max(1, Math.min(250, Math.round(Number(asg.maxFileSizeMb) || 15))),
              starterFiles: asg.starterFiles.map((sf) => ({
                fileName: sf.fileName,
                fileType: sf.fileType,
                sizeBytes: sf.sizeBytes,
                ...(sf.url ? { url: sf.url } : {}),
                ...(sf.documentId ? { documentId: sf.documentId } : {}),
              })),
              rubric: cleanGuide(asg.rubric),
            };
            const asgId = asg.existingId ?? synced.get(asg.tempId);
            try {
              if (asgId && isUnchanged(asg.tempId, asg, 0)) {
                // unchanged
              } else if (asgId) {
                const { cohortId: _omitCohort, ...asgUpdate } = asgPayload;
                void _omitCohort;
                await liveCoordinatorApi.updateAssignment(asgId, asgUpdate);
              } else {
                const createdAsg = (await liveCoordinatorApi.createAssignment(asgPayload)) as
                  | { id?: string }
                  | undefined;
                if (createdAsg?.id) synced.set(asg.tempId, createdAsg.id);
              }
              markSaved(asg.tempId, asg, 0);
            } catch (err) {
              failures.push(`Assignment "${asg.title.trim()}": ${errText(err)}`);
            }
          }));

          await Promise.all(lessonTasks);
          await Promise.all([...quizTasks, ...assignmentTasks]);

          // Sync Cohort Mentors (assign newly checked, unassign unchecked)
          const toAssign = selectedMentorIds.filter((id) => !initialMentorIds.includes(id));
          const toUnassign = initialMentorIds.filter((id) => !selectedMentorIds.includes(id));
          if (toAssign.length > 0 || toUnassign.length > 0) {
            await Promise.all([
              ...toAssign.map((mentorId) =>
                liveCoordinatorApi
                  .toggleMentorAssignment({ cohortId: targetCohortId, mentorId, assign: true })
                  .catch((err: unknown) => {
                    failures.push(`Assign mentor: ${errText(err)}`);
                  })
              ),
              ...toUnassign.map((mentorId) =>
                liveCoordinatorApi
                  .toggleMentorAssignment({ cohortId: targetCohortId, mentorId, assign: false })
                  .catch((err: unknown) => {
                    failures.push(`Unassign mentor: ${errText(err)}`);
                  })
              ),
            ]);
            setInitialMentorIds(selectedMentorIds);
          }

          // Optional Kickoff / Live Orientation Session Quick-Add
          if (hasKickoffSession && !synced.has("__kickoff")) {
            let validMeetingUrl: string | undefined;
            if (kickoffMeetingLink.trim()) {
              try {
                new URL(kickoffMeetingLink.trim());
                validMeetingUrl = kickoffMeetingLink.trim();
              } catch {
                validMeetingUrl = undefined;
              }
            }
            await liveCoordinatorApi.createSession({
              cohortId: targetCohortId,
              title: kickoffTitle.trim(),
              date: kickoffDate,
              startTime: kickoffStartTime.trim() || "10:00",
              endTime: kickoffEndTime.trim() || "11:30",
              ...(kickoffLocation.trim()
                ? { location: kickoffLocation.trim() }
                : {}),
              ...(validMeetingUrl ? { meetingLink: validMeetingUrl } : {}),
            })
              .then(() => synced.set("__kickoff", "created"))
              .catch((err: unknown) => {
                failures.push(`Kickoff session: ${errText(err)}`);
              });
          }
        }
      }

      if (failures.length > 0) {
        toast.error(
          `The course was saved, but ${failures.length} item(s) could not be: ${failures
            .slice(0, 3)
            .join("; ")}${failures.length > 3 ? "…" : ""}. Fix them and click save again; saved items won't be duplicated.`,
          { duration: 15000 }
        );
        void Promise.all([
          invalidateEntityCache("opportunities"),
          invalidateEntityCache("programs"),
          invalidateEntityCache("learning"),
        ])
          .then(() => onSaved())
          .catch(() => undefined);
        return;
      }

      // The status changes last, so nobody reviews or sees a half-saved course.
      if (nextStatus && courseId) {
        try {
          await liveCoordinatorApi.updateCoursePublishStatus(courseId, nextStatus);
        } catch (err) {
          toast.error(
            `The course was saved, but could not be ${nextStatus === "published" ? "published" : "submitted"}: ${errText(err)}`,
            { duration: 15000 }
          );
          void onSaved();
          return;
        }
      }

      toast.success(
        nextStatus === "published"
          ? "Course published."
          : nextStatus === "under_review"
            ? "Course submitted for review. You will be notified of the decision."
            : editingCourse
              ? "Changes saved."
              : "Course saved as draft."
      );
      onOpenChange(false);

      void Promise.all([
        invalidateEntityCache("opportunities"),
        invalidateEntityCache("programs"),
        invalidateEntityCache("learning"),
      ])
        .then(() => onSaved())
        .catch(() => undefined);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save course.");
    } finally {
      setSaving(false);
    }
  };

  const wizardSteps: Array<{
    key: WizardStep;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "info", label: "1. Course Info", icon: BookOpen },
    { key: "curriculum", label: `2. Curriculum (${draftChapters.length})`, icon: Layers },
    { key: "lessons", label: `3. Lessons (${draftLessons.length})`, icon: Video },
    { key: "quizzes", label: `4. Quizzes (${draftQuizzes.length})`, icon: ClipboardCheck },
    { key: "assignments", label: `5. Assignments (${draftAssignments.length})`, icon: FileCheck2 },
    { key: "certificates", label: "6. Certificates", icon: Award },
    { key: "publish", label: "7. Preview & Submit", icon: CheckCircle2 },
  ];

  const stepOrder = wizardSteps.map((s) => s.key);
  const currentIdx = stepOrder.indexOf(step);

  const goNext = () => {
    if (step === "info") {
      if (title.trim().length < 3) {
        toast.error("Please enter a Course Title (at least 3 characters).");
        return;
      }
      if ((description.trim() || summary.trim()).length < 10) {
        toast.error("Please enter a Course Description (at least 10 characters).");
        return;
      }
    }
    if (currentIdx >= 0 && currentIdx < stepOrder.length - 1) {
      setStep(stepOrder[currentIdx + 1]);
    }
  };

  const goBack = () => {
    if (currentIdx > 0) {
      setStep(stepOrder[currentIdx - 1]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[840px] max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[#14265B] dark:text-slate-100">
            {editingCourse ? `Edit Course — ${editingCourse.title}` : "Create New Course"}
          </DialogTitle>
          <DialogDescription>
            Program: <strong>{program?.name}</strong>. Complete each step below to build your course.
          </DialogDescription>
        </DialogHeader>

        {/* 7-Step Wizard Navigation */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#E5E7EB] dark:border-slate-700 pb-2.5">
          {wizardSteps.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStep(item.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                  step === item.key
                    ? "bg-[#14265B] text-white"
                    : "border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-200 hover:bg-[#F5F6FA] dark:hover:bg-slate-800"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submitCourse(null);
          }}
          className="space-y-4"
        >
          {/* STEP 1: COURSE INFORMATION */}
          {step === "info" && (
            <div className="space-y-3.5">
              {/* 1-Click Auto-Fill with AI Bar (uses Title + Subtitle or Syllabus) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EF863E]/30 bg-[#FFF7ED] dark:border-[#EF863E]/25 dark:bg-slate-900 px-3 py-2">
                <p className="text-xs text-[#475569] dark:text-slate-300">
                  Type your <strong>Course Title</strong> &amp; <strong>Subtitle</strong> below (or upload a syllabus), then click <strong>Auto-Fill with AI</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                    <span>Upload Syllabus</span>
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,.md,.csv"
                      className="hidden"
                      disabled={aiBusyKey !== null}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        let text = "";
                        try {
                          text = (await readSyllabusText(file)).slice(0, 2800);
                        } catch (err) {
                          toast.error(
                            err instanceof Error && err.message
                              ? err.message
                              : "Could not read the syllabus file."
                          );
                          return;
                        }
                        setAiNotes(text);
                        if (!title.trim()) {
                          setTitle(file.name.replace(/\.[^.]+$/, ""));
                        }
                        await handleAiGenerateFullCourse(text);
                      }}
                    />
                  </label>
                  <PrimaryButton
                    type="button"
                    size="sm"
                    disabled={aiBusyKey !== null}
                    onClick={() => void handleAiGenerateFullCourse()}
                    className="gap-1.5 h-8"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {aiBusyKey === "full"
                        ? "Generating Course..."
                        : "Auto-Fill with AI"}
                    </span>
                  </PrimaryButton>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-act" label="Program Activity" required>
                  <Select value={activityId} onValueChange={setActivityId}>
                    <SelectTrigger id="c-act">
                      <SelectValue placeholder="Select activity" />
                    </SelectTrigger>
                    <SelectContent>
                      {activities.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="c-cat" label="Course Category" required>
                  <Input
                    id="c-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Technology, Leadership, Entrepreneurship"
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-title" label="Course Title" required>
                  <Input
                    id="c-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Frontend Web Development Bootcamp"
                  />
                </FormField>
                <FormField id="c-lvl" label="Level">
                  <Select
                    value={level}
                    onValueChange={(v) =>
                      setLevel(v as "beginner" | "intermediate" | "advanced")
                    }
                  >
                    <SelectTrigger id="c-lvl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="beginner">Beginner</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                      <SelectItem value="advanced">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField id="c-sub" label="Course Subtitle">
                <Input
                  id="c-sub"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Short tagline summarizing the course outcome"
                />
              </FormField>

              <FormField id="c-desc" label="Course Description & Summary" required>
                <Textarea
                  id="c-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setSummary(e.target.value.slice(0, 240));
                  }}
                  placeholder="Write a clear overview of what learners will learn and achieve..."
                />
              </FormField>

              <CoverFlyerPicker
                id="c-cover"
                label="Course Thumbnail / Cover Flyer"
                value={coverImage}
                onChange={setCoverImage}
                previewTitle={title || "Course cover preview"}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="c-inst" label="Instructor">
                  <Input
                    id="c-inst"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="Lead trainer name"
                  />
                </FormField>
                <FormField id="c-dur" label="Duration">
                  <Input
                    id="c-dur"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="e.g. 6 weeks"
                  />
                </FormField>
                <FormField id="c-hrs" label="Learning Hours">
                  <Input
                    id="c-hrs"
                    type="number"
                    min={0}
                    max={2000}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    placeholder="e.g. 12"
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-obj" label="Learning Objectives (one per line)">
                  <Textarea
                    id="c-obj"
                    rows={2}
                    value={objectivesText}
                    onChange={(e) => setObjectivesText(e.target.value)}
                    placeholder="Build responsive websites"
                  />
                </FormField>
                <FormField id="c-pre" label="Prerequisites (one per line)">
                  <Textarea
                    id="c-pre"
                    rows={2}
                    value={prerequisitesText}
                    onChange={(e) => setPrerequisitesText(e.target.value)}
                    placeholder="Basic computer literacy"
                  />
                </FormField>
              </div>

              <RequiredCoursesPicker
                courseId={editingCourse?.id}
                value={requiredCourseIds}
                onChange={setRequiredCourseIds}
              />

              <div className="rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((v) => !v)}
                  className="flex w-full items-center justify-between bg-[#F8FAFC] dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-[#14265B] dark:text-slate-100 cursor-pointer"
                >
                  <span>More Optional Details (Subtitle, Language, Skills, Tags)</span>
                  {showOptionalDetails ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
                {showOptionalDetails && (
                  <div className="space-y-3 p-3.5 border-t border-[#E5E7EB] dark:border-slate-700">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField id="c-lang" label="Language">
                        <Input
                          id="c-lang"
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                        />
                      </FormField>
                      <FormField id="c-aud" label="Target Audience">
                        <Input
                          id="c-aud"
                          value={targetAudience}
                          onChange={(e) => setTargetAudience(e.target.value)}
                          placeholder="Who should take this course"
                        />
                      </FormField>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField id="c-tags" label="Tags (comma-separated)">
                        <Input
                          id="c-tags"
                          value={tagsText}
                          onChange={(e) => setTagsText(e.target.value)}
                          placeholder="HTML, CSS, Leadership"
                        />
                      </FormField>
                      <FormField id="c-skills" label="Skills Gained (comma-separated)">
                        <Input
                          id="c-skills"
                          value={skillsText}
                          onChange={(e) => setSkillsText(e.target.value)}
                          placeholder="Public Speaking, Web Design"
                        />
                      </FormField>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: COURSE CURRICULUM (CHAPTERS / MODULES) */}
          {step === "curriculum" && (
            loadingCurriculum ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
            ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Create chapters/modules and organize them in the exact learning order.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={aiBusyKey !== null}
                    onClick={() => void handleAiSuggestChapters()}
                    className="gap-1.5 text-xs border-[#EF863E]/50 text-[#C26227] hover:bg-[#FFF7ED]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {aiBusyKey === "chapters" ? "Suggesting..." : "AI Suggest Chapters"}
                    </span>
                  </Button>
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      const n = draftChapters.length + 1;
                      setDraftChapters((prev) => [
                        ...prev,
                        {
                          tempId: `chap-${Date.now()}-${n}`,
                          title: `Chapter ${n}: `,
                          description: "",
                          objectivesText: "",
                        },
                      ]);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Chapter / Module</span>
                  </SecondaryButton>
                </div>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {draftChapters.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                    <Layers className="mx-auto h-7 w-7 text-[#EF863E]" />
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      No chapters created yet
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Click <strong>Add Chapter / Module</strong> to build your course curriculum order.
                    </p>
                  </div>
                ) : (
                  draftChapters.map((ch, idx) => (
                    <div
                      key={ch.tempId}
                      className="space-y-2 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="bg-[#14265B] text-white border-[#14265B]">
                          Module #{idx + 1}
                        </Badge>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={idx === 0}
                            onClick={() => moveChapter(idx, -1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={idx === draftChapters.length - 1}
                            onClick={() => moveChapter(idx, 1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (ch.existingId) {
                                const idToDelete = ch.existingId;
                                setDeletedChapterIds((d) =>
                                  d.includes(idToDelete) ? d : [...d, idToDelete]
                                );
                              }
                              setDraftChapters((prev) =>
                                prev.filter((x) => x.tempId !== ch.tempId)
                              );
                            }}
                            className="h-7 w-7 p-0 text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <Input
                        placeholder="Chapter title (e.g. Chapter 1: Introduction to Web)"
                        value={ch.title}
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x) =>
                              x.tempId === ch.tempId
                                ? { ...x, title: e.target.value }
                                : x
                            )
                          )
                        }
                        className="h-8 bg-white dark:bg-slate-950 text-xs"
                      />
                      <Input
                        placeholder="Chapter description (optional)"
                        value={ch.description}
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x) =>
                              x.tempId === ch.tempId
                                ? { ...x, description: e.target.value }
                                : x
                            )
                          )
                        }
                        className="h-8 bg-white dark:bg-slate-950 text-xs"
                      />
                      <Textarea
                        rows={2}
                        placeholder="Chapter learning objectives (one per line, optional)"
                        value={ch.objectivesText}
                        onChange={(e) =>
                          setDraftChapters((prev) =>
                            prev.map((x) =>
                              x.tempId === ch.tempId
                                ? { ...x, objectivesText: e.target.value }
                                : x
                            )
                          )
                        }
                        className="bg-white dark:bg-slate-950 text-xs"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
            )
          )}

          {/* STEP 3: LESSONS & VIDEOS */}
          {step === "lessons" && (
            loadingCurriculum ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Add multiple lessons to every chapter. Upload videos, write lesson notes, add images, and attach downloadable resources.
                </p>
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    const n = draftLessons.length + 1;
                    const firstChap = draftChapters[0];
                    setDraftLessons((prev) => [
                      ...prev,
                      {
                        tempId: `les-${Date.now()}-${n}`,
                        chapterTempId: firstChap?.tempId ?? "",
                        moduleName: firstChap?.title || `Chapter ${n}`,
                        title: "",
                        type: "video",
                        url: "",
                        imageUrl: "",
                        durationMinutes: "20",
                        description: "",
                        contentMarkdown: "",
                        practicalInstructions: "",
                        videoTranscript: "",
                        videoCaptionsUrl: "",
                        attachments: [],
                      },
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Lesson / Video</span>
                </SecondaryButton>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {draftLessons.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                    <Video className="mx-auto h-7 w-7 text-[#EF863E]" />
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      No lessons added yet
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Click <strong>Add Lesson / Video</strong> to upload videos, write notes, add images, and attach resources.
                    </p>
                  </div>
                ) : (
                  draftLessons.map((lesson, idx) => (
                    <div
                      key={lesson.tempId}
                      className="space-y-2.5 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          Lesson #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={aiBusyKey !== null}
                            title="Write lesson notes, practical exercise & transcript with AI"
                            onClick={() => void handleAiWriteLesson(lesson)}
                            className="h-7 px-2 text-xs gap-1 border-[#EF863E]/50 text-[#C26227] hover:bg-[#FFF7ED]"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>
                              {aiBusyKey === lesson.tempId ? "Writing..." : "AI Write"}
                            </span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={idx === 0}
                            title="Move Up"
                            onClick={() => moveDraftLesson(lesson.tempId, -1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={idx === draftLessons.length - 1}
                            title="Move Down"
                            onClick={() => moveDraftLesson(lesson.tempId, 1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Duplicate Lesson"
                            onClick={() => duplicateDraftLesson(lesson)}
                            className="h-7 px-2 text-xs gap-1 text-[#14265B] dark:text-slate-200"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Duplicate</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            title="Preview Lesson"
                            onClick={() => setPreviewLesson(lesson)}
                            className="h-7 px-2 text-xs gap-1 text-[#14265B] dark:text-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>Preview</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Remove Lesson"
                            onClick={() => {
                              if (lesson.existingId) {
                                const idToDelete = lesson.existingId;
                                setDeletedLessonIds((d) =>
                                  d.includes(idToDelete) ? d : [...d, idToDelete]
                                );
                              }
                              setDraftLessons((prev) =>
                                prev.filter((x) => x.tempId !== lesson.tempId)
                              );
                            }}
                            className="h-7 px-2 text-xs font-semibold text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {draftChapters.length > 0 ? (
                          <Select
                            value={lesson.chapterTempId || draftChapters[0].tempId}
                            onValueChange={(v) => {
                              const found = draftChapters.find((c) => c.tempId === v);
                              setDraftLessons((prev) =>
                                prev.map((x) =>
                                  x.tempId === lesson.tempId
                                    ? {
                                        ...x,
                                        chapterTempId: v,
                                        moduleName: found?.title || x.moduleName,
                                      }
                                    : x
                                )
                              );
                            }}
                          >
                            <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                              <SelectValue placeholder="Select chapter" />
                            </SelectTrigger>
                            <SelectContent>
                              {draftChapters.map((c, cIdx) => (
                                <SelectItem key={c.tempId} value={c.tempId}>
                                  {c.title || `Chapter ${cIdx + 1}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            placeholder="Chapter name (e.g. Chapter 1)"
                            value={lesson.moduleName}
                            onChange={(e) =>
                              setDraftLessons((prev) =>
                                prev.map((x) =>
                                  x.tempId === lesson.tempId
                                    ? { ...x, moduleName: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        )}
                        <Input
                          placeholder="Lesson / Video title *"
                          value={lesson.title}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, title: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <Select
                          value={lesson.type}
                          onValueChange={(v) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? {
                                      ...x,
                                      type: v as DraftChapterLesson["type"],
                                    }
                                  : x
                              )
                            )
                          }
                        >
                          <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="video">Video Lesson</SelectItem>
                            <SelectItem value="text">Text / Reading</SelectItem>
                            <SelectItem value="pdf">PDF / Document</SelectItem>
                            <SelectItem value="slides">Slides</SelectItem>
                            <SelectItem value="practical">Practical Exercise</SelectItem>
                            <SelectItem value="mixed">Mixed (Video + Text + Image)</SelectItem>
                            <SelectItem value="link">External Link</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min={1}
                          placeholder="Duration (minutes, e.g. 20)"
                          value={lesson.durationMinutes}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, durationMinutes: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                      </div>

                      {/* Upload Local Video/File OR Paste Link */}
                      <div className="grid gap-2 sm:grid-cols-2 pt-1">
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <Upload className="h-3 w-3 text-[#EF863E]" />
                            Upload Local Video / File
                          </p>
                          <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#14265B]/30 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800">
                            <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>
                              {lesson.uploading
                                ? `Uploading ${lesson.uploadPercent ?? 0}%`
                                : lesson.uploadedFileName
                                ? "Replace Local File"
                                : "Choose Local File"}
                            </span>
                            <input
                              type="file"
                              accept={COURSE_FILE_ACCEPT}
                              className="hidden"
                              disabled={lesson.uploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadDraftFile(lesson.tempId, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {lesson.uploading && (
                            <div className="space-y-1" aria-live="polite">
                              <div
                                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={lesson.uploadPercent ?? 0}
                                aria-label="Upload progress"
                              >
                                <div
                                  className="h-full rounded-full bg-[#EF863E] transition-[width] duration-300"
                                  style={{ width: `${lesson.uploadPercent ?? 0}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
                                <span className="truncate">{lesson.uploadProgressText}</span>
                                <button
                                  type="button"
                                  onClick={() => cancelDraftFileUpload(lesson.tempId)}
                                  className="shrink-0 font-semibold text-red-600 hover:underline"
                                >
                                  Cancel
                                </button>
                              </div>
                              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                                You can keep editing other parts of the course while this uploads.
                              </p>
                            </div>
                          )}
                          {lesson.uploadedFileName && (
                            <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span className="truncate">{lesson.uploadedFileName}</span>
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <Link2 className="h-3 w-3 text-[#EF863E]" />
                            Or Paste Video / Resource Link
                          </p>
                          <Input
                            placeholder="https://youtube.com/... or https://..."
                            value={lesson.url}
                            onChange={(e) =>
                              setDraftLessons((prev) =>
                                prev.map((x) =>
                                  x.tempId === lesson.tempId
                                    ? { ...x, url: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </div>
                      </div>

                      {/* Lesson Image + Downloadable Resource Attachment */}
                      <div className="grid gap-2 sm:grid-cols-2 pt-1">
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <ImageIcon className="h-3 w-3 text-[#EF863E]" />
                            Lesson Image / Visual
                          </p>
                          <div className="flex gap-1.5">
                            <label className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#14265B]/30 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                              <ImageIcon className="h-3.5 w-3.5 text-[#EF863E]" />
                              <span>{lesson.uploadingImage ? "..." : "Upload"}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,.avif"
                                className="hidden"
                                disabled={lesson.uploadingImage}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadDraftImage(lesson.tempId, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <Input
                              placeholder="Or paste image URL"
                              value={lesson.imageUrl}
                              onChange={(e) =>
                                setDraftLessons((prev) =>
                                  prev.map((x) =>
                                    x.tempId === lesson.tempId
                                      ? { ...x, imageUrl: e.target.value }
                                      : x
                                  )
                                )
                              }
                              className="h-8 bg-white dark:bg-slate-950 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <Paperclip className="h-3 w-3 text-[#EF863E]" />
                            Attach Downloadable Resources ({lesson.attachments.length})
                          </p>
                          <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-[#14265B]/40 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                            <Paperclip className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>
                              {lesson.uploadingAttachment
                                ? `Uploading ${lesson.attachmentProgressText ?? "…"}`
                                : "Attach PDF / Slides / ZIP"}
                            </span>
                            <input
                              type="file"
                              accept={COURSE_FILE_ACCEPT}
                              className="hidden"
                              disabled={lesson.uploadingAttachment}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadLessonAttachment(lesson.tempId, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {lesson.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {lesson.attachments.map((att) => (
                            <span
                              key={att.tempId}
                              className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-[11px]"
                            >
                              <Paperclip className="h-3 w-3 text-[#EF863E]" />
                              {att.fileName}
                              <button
                                type="button"
                                onClick={() => {
                                  if (att.existingId) {
                                    const idToDelete = att.existingId;
                                    setDeletedResourceIds((d) =>
                                      d.includes(idToDelete) ? d : [...d, idToDelete]
                                    );
                                  }
                                  setDraftLessons((prev) =>
                                    prev.map((x) =>
                                      x.tempId === lesson.tempId
                                        ? {
                                            ...x,
                                            attachments: x.attachments.filter(
                                              (a) => a.tempId !== att.tempId
                                            ),
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="ml-1 text-red-600 font-bold"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {lesson.imageUrl && (
                        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1">
                          <img
                            src={lesson.imageUrl}
                            alt={lesson.title || "Lesson visual"}
                            className="h-24 w-full rounded object-cover"
                          />
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        <Input
                          placeholder="Short explanation / overview of this lesson..."
                          value={lesson.description}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, description: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                        <Textarea
                          rows={2}
                          placeholder="Lesson notes & detailed explanation for learners..."
                          value={lesson.contentMarkdown}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, contentMarkdown: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="bg-white dark:bg-slate-950 text-xs"
                        />
                        <Textarea
                          rows={2}
                          placeholder="Practical exercise instructions (optional)..."
                          value={lesson.practicalInstructions}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, practicalInstructions: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="bg-white dark:bg-slate-950 text-xs"
                        />

                        {/* Captions / Subtitles & Video Transcript */}
                        <div className="grid gap-2 sm:grid-cols-2 pt-1">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-[#475569] dark:text-slate-300 flex items-center gap-1">
                              <Captions className="h-3 w-3 text-[#EF863E]" />
                              Captions / Subtitles (.vtt / .srt)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-[11px] font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                                <Upload className="h-3 w-3 text-[#EF863E]" />
                                <span>
                                  {lesson.uploadingCaptions ? "Uploading..." : "Upload"}
                                </span>
                                <input
                                  type="file"
                                  accept=".vtt,.srt"
                                  className="hidden"
                                  disabled={Boolean(lesson.uploadingCaptions)}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void handleUploadLessonCaptions(lesson.tempId, file);
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                              <Input
                                placeholder="Or paste .vtt / .srt URL..."
                                value={lesson.videoCaptionsUrl}
                                onChange={(e) =>
                                  setDraftLessons((prev) =>
                                    prev.map((x) =>
                                      x.tempId === lesson.tempId
                                        ? { ...x, videoCaptionsUrl: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                className="h-8 bg-white dark:bg-slate-950 text-xs"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                              Video Transcript (optional)
                            </label>
                            <Textarea
                              rows={2}
                              placeholder="Paste or type spoken video transcript for accessibility..."
                              value={lesson.videoTranscript}
                              onChange={(e) =>
                                setDraftLessons((prev) =>
                                  prev.map((x) =>
                                    x.tempId === lesson.tempId
                                      ? { ...x, videoTranscript: e.target.value }
                                      : x
                                  )
                                )
                              }
                              className="bg-white dark:bg-slate-950 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            )
          )}

          {/* STEP 4: QUIZZES & EXAMS */}
          {step === "quizzes" && (
            loadingCurriculum ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Create auto-graded quizzes &amp; exams with questions, answer options, correct answers, marks, time limits, and passing scores.
                </p>
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    const n = draftQuizzes.length + 1;
                    setDraftQuizzes((prev) => [
                      ...prev,
                      {
                        tempId: `qz-${Date.now()}-${n}`,
                        chapterTempId: draftChapters[0]?.tempId ?? "",
                        title: "",
                        description: "",
                        timeLimitMinutes: "20",
                        passingScore: "70",
                        maxAttempts: "3",
                        randomizeQuestions: false,
                        showResultsImmediately: true,
                        allowAnswerReview: true,
                        questions: [makeEmptyDraftQuestion()],
                      },
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Quiz / Exam</span>
                </SecondaryButton>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {draftQuizzes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                    <ClipboardCheck className="mx-auto h-7 w-7 text-[#EF863E]" />
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      No quizzes added yet
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Click <strong>Add Quiz / Exam</strong> to set questions, options, correct answers, and passing scores.
                    </p>
                  </div>
                ) : (
                  draftQuizzes.map((qz, qzIdx) => (
                    <div
                      key={qz.tempId}
                      className="space-y-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          Quiz #{qzIdx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={aiBusyKey !== null}
                            onClick={() => void handleAiGenerateQuizQuestions(qz)}
                            className="h-7 px-2 text-[11px] gap-1 border-[#EF863E]/50 text-[#C26227] hover:bg-[#FFF7ED]"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>
                              {aiBusyKey === qz.tempId
                                ? "Generating..."
                                : "AI Generate Questions"}
                            </span>
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              if (qz.existingId) {
                                const idToDelete = qz.existingId;
                                setDeletedQuizIds((d) =>
                                  d.includes(idToDelete) ? d : [...d, idToDelete]
                                );
                              }
                              setDraftQuizzes((prev) =>
                                prev.filter((x) => x.tempId !== qz.tempId)
                              );
                            }}
                            className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Remove Quiz
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          placeholder="Quiz Title *"
                          value={qz.title}
                          onChange={(e) =>
                            setDraftQuizzes((prev) =>
                              prev.map((x) =>
                                x.tempId === qz.tempId
                                  ? { ...x, title: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                        {draftChapters.length > 0 ? (
                          <Select
                            value={qz.chapterTempId || draftChapters[0].tempId}
                            onValueChange={(v) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, chapterTempId: v }
                                    : x
                                )
                              )
                            }
                          >
                            <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                              <SelectValue placeholder="Related Chapter" />
                            </SelectTrigger>
                            <SelectContent>
                              {draftChapters.map((c, idx) => (
                                <SelectItem key={c.tempId} value={c.tempId}>
                                  {c.title || `Chapter ${idx + 1}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            placeholder="Quiz description (optional)"
                            value={qz.description}
                            onChange={(e) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, description: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        )}
                      </div>

                      {draftLessons.length > 0 && (
                        <div className="grid gap-2 sm:grid-cols-2 items-center">
                          <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                            Optional: Link Quiz to Specific Lesson
                          </span>
                          <Select
                            value={qz.lessonTempId || "__none__"}
                            onValueChange={(v) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, lessonTempId: v === "__none__" ? "" : v }
                                    : x
                                )
                              )
                            }
                          >
                            <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                              <SelectValue placeholder="Chapter-wide quiz (no specific lesson)" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Chapter-wide quiz</SelectItem>
                              {draftLessons
                                .filter((l) => !qz.chapterTempId || l.chapterTempId === qz.chapterTempId)
                                .map((l, idx) => (
                                  <SelectItem key={l.tempId} value={l.tempId}>
                                    {l.title || `Lesson ${idx + 1}`}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div className="grid gap-2 sm:grid-cols-3">
                        <FormField id={`qz-time-${qz.tempId}`} label="Time Limit (min)">
                          <Input
                            id={`qz-time-${qz.tempId}`}
                            type="number"
                            min={1}
                            value={qz.timeLimitMinutes}
                            onChange={(e) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, timeLimitMinutes: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField id={`qz-pass-${qz.tempId}`} label="Passing Score (%)">
                          <Input
                            id={`qz-pass-${qz.tempId}`}
                            type="number"
                            min={1}
                            max={100}
                            value={qz.passingScore}
                            onChange={(e) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, passingScore: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField id={`qz-att-${qz.tempId}`} label="Max Attempts">
                          <Input
                            id={`qz-att-${qz.tempId}`}
                            type="number"
                            min={1}
                            value={qz.maxAttempts}
                            onChange={(e) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, maxAttempts: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                      </div>

                      {/* Quiz Behavior Toggles */}
                      <div className="grid gap-2 sm:grid-cols-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#14265B] dark:text-slate-200">
                            Randomize Questions
                          </span>
                          <Switch
                            checked={qz.randomizeQuestions}
                            onCheckedChange={(checked) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, randomizeQuestions: checked }
                                    : x
                                )
                              )
                            }
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#14265B] dark:text-slate-200">
                            Show marks right after sending
                          </span>
                          <Switch
                            checked={qz.showResultsImmediately}
                            onCheckedChange={(checked) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, showResultsImmediately: checked }
                                    : x
                                )
                              )
                            }
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#14265B] dark:text-slate-200">
                            Show the marking guide with the marks
                          </span>
                          <Switch
                            checked={qz.allowAnswerReview}
                            onCheckedChange={(checked) =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? { ...x, allowAnswerReview: checked }
                                    : x
                                )
                              )
                            }
                          />
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {quizReleaseText(qz.showResultsImmediately, qz.allowAnswerReview)}
                      </p>

                      {/* Questions inside Quiz */}
                      <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 pt-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-bold uppercase text-[#14265B] dark:text-slate-200">
                            Questions ({qz.questions.length})
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setDraftQuizzes((prev) =>
                                prev.map((x) =>
                                  x.tempId === qz.tempId
                                    ? {
                                        ...x,
                                        questions: [
                                          ...x.questions,
                                          makeEmptyDraftQuestion(),
                                        ],
                                      }
                                    : x
                                )
                              )
                            }
                            className="h-7 px-2 text-[11px] gap-1"
                          >
                            <Plus className="h-3 w-3" />
                            Add Question
                          </Button>
                        </div>

                        {qz.questions.map((qq, qIdx) => (
                          <div
                            key={qq.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#14265B] dark:text-slate-100">
                                Q{qIdx + 1}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={qq.type}
                                  onChange={(e) =>
                                    setDraftQuizzes((prev) =>
                                      prev.map((x) =>
                                        x.tempId === qz.tempId
                                          ? {
                                              ...x,
                                              questions: x.questions.map((item) =>
                                                item.id === qq.id
                                                  ? {
                                                      ...item,
                                                      type: e.target
                                                        .value as DraftQuizQuestion["type"],
                                                      options:
                                                        e.target.value === "true_false"
                                                          ? ["True", "False"]
                                                          : item.options.length >= 2
                                                          ? item.options
                                                          : ["", "", "", ""],
                                                    }
                                                  : item
                                              ),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="h-7 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px]"
                                >
                                  <option value="multiple_choice">Multiple Choice</option>
                                  <option value="multi_select">Multiple Select</option>
                                  <option value="true_false">True / False</option>
                                  <option value="fill_blank">Fill in the Blank</option>
                                  <option value="short_answer">Short Answer</option>
                                </select>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="Duplicate Question"
                                  onClick={() => duplicateQuizQuestion(qz.tempId, qq)}
                                  className="h-7 px-2 text-[11px] gap-1 text-[#14265B] dark:text-slate-200"
                                >
                                  <Copy className="h-3 w-3" />
                                  <span className="hidden sm:inline">Duplicate</span>
                                </Button>
                                <Input
                                  type="number"
                                  min={1}
                                  value={qq.marks}
                                  onChange={(e) =>
                                    setDraftQuizzes((prev) =>
                                      prev.map((x) =>
                                        x.tempId === qz.tempId
                                          ? {
                                              ...x,
                                              questions: x.questions.map((item) =>
                                                item.id === qq.id
                                                  ? {
                                                      ...item,
                                                      marks: Math.max(
                                                        1,
                                                        Number(e.target.value) || 1
                                                      ),
                                                    }
                                                  : item
                                              ),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="h-7 w-16 text-xs"
                                  title="Marks"
                                />
                              </div>
                            </div>

                            <Input
                              placeholder="Enter question text..."
                              value={qq.prompt}
                              onChange={(e) =>
                                setDraftQuizzes((prev) =>
                                  prev.map((x) =>
                                    x.tempId === qz.tempId
                                      ? {
                                          ...x,
                                          questions: x.questions.map((item) =>
                                            item.id === qq.id
                                              ? { ...item, prompt: e.target.value }
                                              : item
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                              className="h-8 text-xs"
                            />

                            {(qq.type === "multiple_choice" ||
                              qq.type === "multi_select" ||
                              qq.type === "true_false") && (
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {(qq.type === "true_false"
                                  ? ["True", "False"]
                                  : qq.options
                                ).map((opt, optIdx) => {
                                  const isChecked =
                                    qq.type === "multi_select"
                                      ? (qq.correctIndices ?? []).includes(optIdx)
                                      : qq.correctIndex === optIdx;
                                  return (
                                    <div key={optIdx} className="flex items-center gap-1.5">
                                      <input
                                        type={qq.type === "multi_select" ? "checkbox" : "radio"}
                                        name={`correct-${qq.id}`}
                                        checked={isChecked}
                                        onChange={() =>
                                          setDraftQuizzes((prev) =>
                                            prev.map((x) =>
                                              x.tempId === qz.tempId
                                                ? {
                                                    ...x,
                                                    questions: x.questions.map((item) => {
                                                      if (item.id !== qq.id) return item;
                                                      if (qq.type === "multi_select") {
                                                        const cur = item.correctIndices ?? [];
                                                        const next = cur.includes(optIdx)
                                                          ? cur.filter((idx) => idx !== optIdx)
                                                          : [...cur, optIdx].sort((a, b) => a - b);
                                                        return { ...item, correctIndices: next };
                                                      }
                                                      return { ...item, correctIndex: optIdx };
                                                    }),
                                                  }
                                                : x
                                            )
                                          )
                                        }
                                        title={
                                          qq.type === "multi_select"
                                            ? "Check all correct answers"
                                            : "Mark as correct answer"
                                        }
                                      />
                                      <Input
                                        value={opt}
                                        disabled={qq.type === "true_false"}
                                        placeholder={`Option ${optIdx + 1}`}
                                        onChange={(e) =>
                                          setDraftQuizzes((prev) =>
                                            prev.map((x) =>
                                              x.tempId === qz.tempId
                                                ? {
                                                    ...x,
                                                    questions: x.questions.map((item) =>
                                                      item.id === qq.id
                                                        ? {
                                                            ...item,
                                                            options: item.options.map((o, i) =>
                                                              i === optIdx ? e.target.value : o
                                                            ),
                                                          }
                                                        : item
                                                    ),
                                                  }
                                                : x
                                            )
                                          )
                                        }
                                        className="h-7 text-xs"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Optional Question Image Upload or URL */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <label className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                                <ImageIcon className="h-3 w-3 text-[#EF863E]" />
                                <span>
                                  {qq.uploadingImage ? "Uploading..." : "Question Image"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,.avif"
                                  className="hidden"
                                  disabled={Boolean(qq.uploadingImage)}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void handleUploadQuizQuestionImage(
                                        qz.tempId,
                                        qq.id,
                                        file
                                      );
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                              <Input
                                placeholder="Optional question image URL..."
                                value={qq.imageUrl}
                                onChange={(e) =>
                                  setDraftQuizzes((prev) =>
                                    prev.map((x) =>
                                      x.tempId === qz.tempId
                                        ? {
                                            ...x,
                                            questions: x.questions.map((item) =>
                                              item.id === qq.id
                                                ? { ...item, imageUrl: e.target.value }
                                                : item
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                className="h-7 flex-1 min-w-[160px] text-xs"
                              />
                            </div>
                            {qq.imageUrl && (
                              <img
                                src={qq.imageUrl}
                                alt={`Question ${qIdx + 1} visual`}
                                className="max-h-28 rounded border border-slate-200 dark:border-slate-700 object-cover"
                              />
                            )}

                            {(qq.type === "fill_blank" || qq.type === "short_answer") && (
                              <Input
                                placeholder="Accepted answer(s), comma-separated (leave empty for manual grading)"
                                value={qq.acceptedAnswer}
                                onChange={(e) =>
                                  setDraftQuizzes((prev) =>
                                    prev.map((x) =>
                                      x.tempId === qz.tempId
                                        ? {
                                            ...x,
                                            questions: x.questions.map((item) =>
                                              item.id === qq.id
                                                ? { ...item, acceptedAnswer: e.target.value }
                                                : item
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                className="h-7 text-xs"
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      {qz.questions.length > 0 && (
                        <details className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950">
                          <summary className="cursor-pointer font-semibold text-[#14265B] dark:text-slate-100">
                            Marking guide (made from your questions)
                          </summary>
                          <div className="mt-2.5">
                            <QuizGuideEditor
                              questions={qz.questions.map((qq) => ({
                                ...qq,
                                options: qq.type === "true_false" ? ["True", "False"] : qq.options,
                                acceptedAnswers: qq.acceptedAnswer
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }))}
                              onNote={(questionId, explanation) =>
                                setDraftQuizzes((prev) =>
                                  prev.map((x) =>
                                    x.tempId === qz.tempId
                                      ? {
                                          ...x,
                                          questions: x.questions.map((item) =>
                                            item.id === questionId ? { ...item, explanation } : item
                                          ),
                                        }
                                      : x
                                  )
                                )
                              }
                            />
                          </div>
                        </details>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            )
          )}

          {/* STEP 5: ASSIGNMENTS */}
          {step === "assignments" && (
            loadingCurriculum ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Add practical tasks, instructions, submission requirements, deadlines, and grading rubrics.
                </p>
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    const n = draftAssignments.length + 1;
                    setDraftAssignments((prev) => [
                      ...prev,
                      {
                        tempId: `asg-${Date.now()}-${n}`,
                        chapterTempId: draftChapters[0]?.tempId ?? "",
                        title: "",
                        assignmentType: "practical",
                        description: "",
                        instructions: "",
                        dueDate: "",
                        maxScore: "100",
                        passingScore: "60",
                        submissionFormat: "text_or_file",
                        allowedFileTypesText: "pdf, docx, pptx, zip, png, jpg",
                        maxFileSizeMb: "15",
                        starterFiles: [],
                        rubric: STANDARD_GUIDE,
                      },
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Assignment</span>
                </SecondaryButton>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {draftAssignments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                    <FileCheck2 className="mx-auto h-7 w-7 text-[#EF863E]" />
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      No assignments added yet
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Click <strong>Add Assignment</strong> to create practical tasks, deadlines, and grading rubrics.
                    </p>
                  </div>
                ) : (
                  draftAssignments.map((asg, idx) => (
                    <div
                      key={asg.tempId}
                      className="space-y-2.5 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                          Assignment #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={aiBusyKey !== null}
                            onClick={() => void handleAiGenerateAssignment(asg)}
                            className="h-7 px-2 text-[11px] gap-1 border-[#EF863E]/50 text-[#C26227] hover:bg-[#FFF7ED]"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>
                              {aiBusyKey === asg.tempId
                                ? "Generating..."
                                : "AI Generate Task & Rubric"}
                            </span>
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              if (asg.existingId) {
                                const idToDelete = asg.existingId;
                                setDeletedAssignmentIds((d) =>
                                  d.includes(idToDelete) ? d : [...d, idToDelete]
                                );
                              }
                              setDraftAssignments((prev) =>
                                prev.filter((x) => x.tempId !== asg.tempId)
                              );
                            }}
                            className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          placeholder="Assignment Title *"
                          value={asg.title}
                          onChange={(e) =>
                            setDraftAssignments((prev) =>
                              prev.map((x) =>
                                x.tempId === asg.tempId
                                  ? { ...x, title: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                        <Select
                          value={asg.assignmentType}
                          onValueChange={(v) =>
                            setDraftAssignments((prev) =>
                              prev.map((x) =>
                                x.tempId === asg.tempId
                                  ? { ...x, assignmentType: v }
                                  : x
                              )
                            )
                          }
                        >
                          <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="practical">Practical Project</SelectItem>
                            <SelectItem value="written">Written Assignment</SelectItem>
                            <SelectItem value="coding">Coding Exercise</SelectItem>
                            <SelectItem value="research">Research Task</SelectItem>
                            <SelectItem value="file_upload">File Upload</SelectItem>
                            <SelectItem value="presentation">Presentation</SelectItem>
                            <SelectItem value="group">Group Activity</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {draftLessons.length > 0 && (
                        <div className="grid gap-2 sm:grid-cols-2 items-center">
                          <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                            Optional: Link Assignment to Specific Lesson
                          </span>
                          <Select
                            value={asg.lessonTempId || "__none__"}
                            onValueChange={(v) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, lessonTempId: v === "__none__" ? "" : v }
                                    : x
                                )
                              )
                            }
                          >
                            <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                              <SelectValue placeholder="Chapter-wide assignment" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Chapter-wide assignment</SelectItem>
                              {draftLessons
                                .filter((l) => !asg.chapterTempId || l.chapterTempId === asg.chapterTempId)
                                .map((l, idx) => (
                                  <SelectItem key={l.tempId} value={l.tempId}>
                                    {l.title || `Lesson ${idx + 1}`}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div className="grid gap-2 sm:grid-cols-4">
                        <FormField id={`asg-due-${asg.tempId}`} label="Deadline">
                          <Input
                            id={`asg-due-${asg.tempId}`}
                            type="date"
                            value={asg.dueDate}
                            onChange={(e) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, dueDate: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField id={`asg-max-${asg.tempId}`} label="Max Marks">
                          <Input
                            id={`asg-max-${asg.tempId}`}
                            type="number"
                            min={1}
                            value={asg.maxScore}
                            onChange={(e) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, maxScore: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField id={`asg-pass-${asg.tempId}`} label="Passing Marks">
                          <Input
                            id={`asg-pass-${asg.tempId}`}
                            type="number"
                            min={0}
                            value={asg.passingScore}
                            onChange={(e) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, passingScore: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField id={`asg-fmt-${asg.tempId}`} label="Submission">
                          <Select
                            value={asg.submissionFormat}
                            onValueChange={(v) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, submissionFormat: v }
                                    : x
                                )
                              )
                            }
                          >
                            <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="text_or_file">Text or File</SelectItem>
                              <SelectItem value="file_only">File Upload Only</SelectItem>
                              <SelectItem value="text_only">Written Text Only</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormField>
                      </div>

                      <Textarea
                        rows={2}
                        placeholder="Assignment instructions & submission requirements..."
                        value={asg.instructions}
                        onChange={(e) =>
                          setDraftAssignments((prev) =>
                            prev.map((x) =>
                              x.tempId === asg.tempId
                                ? {
                                    ...x,
                                    instructions: e.target.value,
                                    description: e.target.value.slice(0, 240),
                                  }
                                : x
                            )
                          )
                        }
                        className="bg-white dark:bg-slate-950 text-xs"
                      />

                      <AssignmentGuideEditor
                        parts={asg.rubric}
                        maxScore={Math.max(1, Number(asg.maxScore) || 100)}
                        onChange={(rubric) =>
                          setDraftAssignments((prev) =>
                            prev.map((x) => (x.tempId === asg.tempId ? { ...x, rubric } : x))
                          )
                        }
                      />

                      {/* Upload Limits & Starter / Reference Files */}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <FormField
                          id={`asg-types-${asg.tempId}`}
                          label="Allowed File Types (comma-separated)"
                        >
                          <Input
                            id={`asg-types-${asg.tempId}`}
                            placeholder="pdf, docx, zip, png"
                            value={asg.allowedFileTypesText}
                            onChange={(e) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, allowedFileTypesText: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                        <FormField
                          id={`asg-size-${asg.tempId}`}
                          label="Max Upload Size (MB)"
                        >
                          <Input
                            id={`asg-size-${asg.tempId}`}
                            type="number"
                            min={1}
                            max={250}
                            value={asg.maxFileSizeMb}
                            onChange={(e) =>
                              setDraftAssignments((prev) =>
                                prev.map((x) =>
                                  x.tempId === asg.tempId
                                    ? { ...x, maxFileSizeMb: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </FormField>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300 flex items-center gap-1">
                            <Paperclip className="h-3 w-3 text-[#EF863E]" />
                            Starter / Reference Files (PDF, ZIP, DOCX templates)
                          </span>
                          <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-[11px] font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50">
                            <Upload className="h-3 w-3 text-[#EF863E]" />
                            <span>
                              {asg.uploadingStarter ? "Uploading..." : "Attach Starter File"}
                            </span>
                            <input
                              type="file"
                              accept={COURSE_FILE_ACCEPT}
                              className="hidden"
                              disabled={Boolean(asg.uploadingStarter)}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleUploadAssignmentStarterFile(
                                    asg.tempId,
                                    file
                                  );
                                }
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                        {asg.starterFiles.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {asg.starterFiles.map((sf) => (
                              <span
                                key={sf.tempId}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-0.5 text-[11px] text-[#14265B] dark:text-slate-200"
                              >
                                <Paperclip className="h-3 w-3 text-[#EF863E]" />
                                {sf.fileName}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftAssignments((prev) =>
                                      prev.map((x) =>
                                        x.tempId === asg.tempId
                                          ? {
                                              ...x,
                                              starterFiles: x.starterFiles.filter(
                                                (f) => f.tempId !== sf.tempId
                                              ),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="ml-1 text-red-600 font-bold"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            )
          )}

          {/* STEP 6: COMPLETION & CERTIFICATES */}
          {step === "certificates" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="s-mode" label="Delivery Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) =>
                      setMode(v as "in_person" | "online" | "hybrid")
                    }
                  >
                    <SelectTrigger id="s-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="in_person">In-Person</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="s-loc" label="Location / Venue">
                  <Input
                    id="s-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </FormField>
                <FormField id="s-max" label="Max Learners">
                  <Input
                    id="s-max"
                    type="number"
                    min={1}
                    value={maxLearners}
                    onChange={(e) => setMaxLearners(e.target.value)}
                    placeholder="e.g. 60"
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="s-start" label="Course Start Date">
                  <Input
                    id="s-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </FormField>
                <FormField id="s-end" label="Course End Date">
                  <Input
                    id="s-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </FormField>
                <FormField id="s-dead" label="Enrollment Deadline">
                  <Input
                    id="s-dead"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 p-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                    Who Can Join &amp; What Learners Get
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                    Applicants see this on the course page before they start studying.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <FormField id="s-gender" label="Open To">
                    <Select
                      value={genderFocus}
                      onValueChange={(v) => setGenderFocus(v === "female" ? "female" : "all")}
                    >
                      <SelectTrigger id="s-gender">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Everyone</SelectItem>
                        <SelectItem value="female">Girls &amp; young women</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="s-agemin" label="Minimum Age">
                    <Input
                      id="s-agemin"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                    />
                  </FormField>
                  <FormField id="s-agemax" label="Maximum Age">
                    <Input
                      id="s-agemax"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value)}
                    />
                  </FormField>
                  <FormField id="s-access" label="Access (days)">
                    <Input
                      id="s-access"
                      type="number"
                      min={1}
                      value={accessDurationDays}
                      onChange={(e) => setAccessDurationDays(e.target.value)}
                      placeholder="Unlimited"
                    />
                  </FormField>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] dark:border-slate-700 px-3 py-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Free course
                    </span>
                    <Switch checked={isFree} onCheckedChange={setIsFree} />
                  </div>
                  {!isFree && (
                    <FormField id="s-price" label="Fee (RWF)">
                      <Input
                        id="s-price"
                        type="number"
                        min={0}
                        value={priceAmount}
                        onChange={(e) => setPriceAmount(e.target.value)}
                      />
                    </FormField>
                  )}
                  {isFree && (
                    <FormField
                      id="s-join"
                      label="How students join"
                      hint="Students under 18 always need a parent or guardian to agree."
                    >
                      <Select
                        value={enrolmentMode}
                        onValueChange={(v) => setEnrolmentMode(v as "apply" | "instant")}
                      >
                        <SelectTrigger id="s-join">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="apply">Apply first</SelectItem>
                          <SelectItem value="instant">Start at once</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormField>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="s-elig" label="Eligibility (one per line)">
                    <Textarea
                      id="s-elig"
                      rows={4}
                      value={eligibilityText}
                      onChange={(e) => setEligibilityText(e.target.value)}
                      placeholder={"Resident of Rwanda\nAged 15–35"}
                    />
                  </FormField>
                  <FormField id="s-req" label="Requirements (one per line)">
                    <Textarea
                      id="s-req"
                      rows={4}
                      value={requirementsText}
                      onChange={(e) => setRequirementsText(e.target.value)}
                      placeholder={"Smartphone or laptop\nAttend weekly sessions"}
                    />
                  </FormField>
                  <FormField id="s-ben" label="Benefits (one per line)">
                    <Textarea
                      id="s-ben"
                      rows={4}
                      value={benefitsText}
                      onChange={(e) => setBenefitsText(e.target.value)}
                      placeholder={"Certificate of completion\nMentorship"}
                    />
                  </FormField>
                </div>
              </div>

              <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                  Certificate &amp; Completion Conditions
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Certificate Available
                    </span>
                    <Switch
                      checked={certificateEnabled}
                      onCheckedChange={setCertificateEnabled}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Allow Material Downloads
                    </span>
                    <Switch
                      checked={allowDownloads}
                      onCheckedChange={setAllowDownloads}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Allow Quiz Retakes
                    </span>
                    <Switch
                      checked={allowQuizRetakes}
                      onCheckedChange={setAllowQuizRetakes}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Require All Lessons Completed
                    </span>
                    <Switch
                      checked={requireAllLessons}
                      onCheckedChange={setRequireAllLessons}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Require Passing All Quizzes
                    </span>
                    <Switch
                      checked={requireQuizzes}
                      onCheckedChange={setRequireQuizzes}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Require Submitting Assignments
                    </span>
                    <Switch
                      checked={requireAssignments}
                      onCheckedChange={setRequireAssignments}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:col-span-2">
                    <span className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
                      Require Module Assessments to Unlock Next Module
                    </span>
                    <Switch
                      checked={requireModuleGate}
                      onCheckedChange={setRequireModuleGate}
                    />
                  </div>
                </div>

                {availableMentors.length > 0 && (
                  <div className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#EF863E]" />
                      <span className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                        Assign Mentor(s) / Trainer(s) to This Course Cohort
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Selected mentors will immediately receive a notification and see this cohort in their Mentor Portal.
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 max-h-40 overflow-y-auto pt-1">
                      {availableMentors.map((mentor) => {
                        const checked = selectedMentorIds.includes(mentor.id);
                        return (
                          <label
                            key={mentor.id}
                            className="flex items-center gap-2 rounded-md border border-[#E5EAF2] dark:border-slate-800 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-[#F6F8FC] dark:hover:bg-slate-900"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedMentorIds((prev) =>
                                  e.target.checked
                                    ? prev.includes(mentor.id)
                                      ? prev
                                      : [...prev, mentor.id]
                                    : prev.filter((id) => id !== mentor.id)
                                );
                              }}
                              className="h-3.5 w-3.5 accent-[#EF863E]"
                            />
                            <span className="truncate font-medium text-[#14265B] dark:text-slate-200">
                              {mentor.firstName} {mentor.lastName}
                            </span>
                            <span className="truncate text-[10px] text-[#64748B] dark:text-slate-400 ml-auto">
                              {mentor.email}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <FormField
                  id="s-min-score"
                  label="Minimum Overall Passing Score for Certificate (%)"
                >
                  <Input
                    id="s-min-score"
                    type="number"
                    min={0}
                    max={100}
                    value={minOverallScore}
                    onChange={(e) => setMinOverallScore(e.target.value)}
                    className="bg-white dark:bg-slate-950"
                  />
                </FormField>

                {certificateEnabled && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField
                      id="s-sig-name"
                      label="Certificate Signatory Name"
                    >
                      <Input
                        id="s-sig-name"
                        placeholder="e.g. Jeanine Mukamana"
                        value={certificateSignatoryName}
                        onChange={(e) => setCertificateSignatoryName(e.target.value)}
                        className="bg-white dark:bg-slate-950"
                      />
                    </FormField>
                    <FormField
                      id="s-sig-title"
                      label="Certificate Signatory Title / Role"
                    >
                      <Input
                        id="s-sig-title"
                        placeholder="e.g. Program Director"
                        value={certificateSignatoryTitle}
                        onChange={(e) => setCertificateSignatoryTitle(e.target.value)}
                        className="bg-white dark:bg-slate-950"
                      />
                    </FormField>
                  </div>
                )}

                {/* Optional Kickoff / Live Orientation Session Quick-Add */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                        Schedule Initial Kickoff / Orientation Live Session (Optional)
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        Create a live orientation session right now without leaving the wizard.
                      </p>
                    </div>
                    <Switch
                      checked={scheduleKickoffSession}
                      onCheckedChange={(checked) => {
                        setScheduleKickoffSession(checked);
                        if (checked && !kickoffTitle.trim()) {
                          setKickoffTitle(
                            `${title.trim() || "Course"} Orientation & Kickoff`
                          );
                        }
                      }}
                    />
                  </div>

                  {scheduleKickoffSession && (
                    <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <FormField id="ko-title" label="Session Title *">
                          <Input
                            id="ko-title"
                            placeholder="e.g. Cohort Orientation & Kickoff"
                            value={kickoffTitle}
                            onChange={(e) => setKickoffTitle(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </FormField>
                        <FormField id="ko-date" label="Session Date *">
                          <Input
                            id="ko-date"
                            type="date"
                            value={kickoffDate}
                            onChange={(e) => setKickoffDate(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </FormField>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <FormField id="ko-start" label="Start Time">
                          <Input
                            id="ko-start"
                            type="time"
                            value={kickoffStartTime}
                            onChange={(e) => setKickoffStartTime(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </FormField>
                        <FormField id="ko-end" label="End Time">
                          <Input
                            id="ko-end"
                            type="time"
                            value={kickoffEndTime}
                            onChange={(e) => setKickoffEndTime(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </FormField>
                        <FormField id="ko-loc" label="Venue / Mode">
                          <Input
                            id="ko-loc"
                            placeholder="Online / Kigali"
                            value={kickoffLocation}
                            onChange={(e) => setKickoffLocation(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </FormField>
                      </div>
                      <FormField id="ko-link" label="Meeting Link (Zoom / Google Meet URL)">
                        <Input
                          id="ko-link"
                          placeholder="https://meet.google.com/..."
                          value={kickoffMeetingLink}
                          onChange={(e) => setKickoffMeetingLink(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </FormField>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: PREVIEW & PUBLISH */}
          {step === "publish" && (
            <div className="space-y-4">
              {/* Preview Mode Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                {(
                  [
                    { id: "summary", label: "Course Summary" },
                    { id: "learner", label: "Preview as Learner" },
                    { id: "certificate", label: "Preview Certificate" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStep7PreviewTab(tab.id)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      step7PreviewTab === tab.id
                        ? "bg-[#14265B] text-white"
                        : "bg-slate-100 text-[#475569] hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {step7PreviewTab === "summary" && (
                <>
                  <div className="rounded-xl border border-[#14265B]/20 bg-[#EEF2FA] dark:bg-slate-900 dark:border-slate-700 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#EF863E]">
                          {program?.name} · {category.trim() || "Course"}
                        </p>
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-white">
                          {title.trim() || "Untitled Course"}
                        </h3>
                      </div>
                      <span className="rounded-full bg-[#14265B] px-3 py-1 text-xs font-semibold text-white capitalize">
                        {level || "beginner"} · {(mode || "online").replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-xs text-[#334155] dark:text-slate-300">
                      {description.trim() || summary.trim() || "No description entered yet."}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-[#475569] dark:text-slate-400">
                      <span>
                        <strong>Instructor:</strong> {instructorName.trim() || "Program Team"}
                      </span>
                      {durationLabel.trim() && (
                        <span>
                          <strong>Duration:</strong> {durationLabel.trim()}
                        </span>
                      )}
                      <span>
                        <strong>Certificate:</strong>{" "}
                        {certificateEnabled ? `Enabled (min ${minOverallScore}%)` : "Disabled"}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    {[
                      { label: "Chapters", count: draftChapters.filter((c) => c.title.trim()).length },
                      { label: "Lessons", count: draftLessons.filter((l) => l.title.trim()).length },
                      { label: "Quizzes", count: draftQuizzes.filter((q) => q.title.trim()).length },
                      { label: "Assignments", count: draftAssignments.filter((a) => a.title.trim()).length },
                    ].map((b) => (
                      <div
                        key={b.label}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-center"
                      >
                        <p className="text-xs text-slate-500 dark:text-slate-400">{b.label}</p>
                        <p className="text-xl font-bold text-[#14265B] dark:text-white">
                          {b.count}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {step7PreviewTab === "learner" && (
                <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-4 max-h-[380px] overflow-y-auto">
                  {coverImage.trim() && (
                    <img
                      src={coverImage.trim()}
                      alt={title || "Course cover"}
                      className="h-36 w-full rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                    />
                  )}
                  <div className="space-y-1.5">
                    <h4 className="font-serif text-lg font-bold text-[#14265B] dark:text-white">
                      {title.trim() || "Untitled Course"}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] capitalize dark:bg-blue-950/60 dark:text-blue-300">
                        {level || "Beginner"}
                      </span>
                      {(durationLabel.trim() || estimatedHours.trim()) && (
                        <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                          {durationLabel.trim() || `${estimatedHours} Hours`}
                        </span>
                      )}
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {mode === "online" ? "E-learning" : mode === "hybrid" ? "Hybrid" : "In-person"}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-slate-300">
                      {description.trim() || summary.trim() || "No course description yet."}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <h5 className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                      Course curriculum
                    </h5>
                    {draftChapters.filter((c) => c.title.trim()).length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No chapters added yet. Add chapters in Step 2 to see the learner curriculum.
                      </p>
                    ) : (
                      draftChapters
                        .filter((c) => c.title.trim())
                        .map((ch, idx) => {
                          const chLessons = draftLessons.filter(
                            (l) => l.chapterTempId === ch.tempId && l.title.trim()
                          );
                          const chQuizzes = draftQuizzes.filter(
                            (q) => q.chapterTempId === ch.tempId && q.title.trim()
                          );
                          const chAssignments = draftAssignments.filter(
                            (a) => a.chapterTempId === ch.tempId && a.title.trim()
                          );
                          return (
                            <div
                              key={ch.tempId}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-3 space-y-1.5"
                            >
                              <p className="text-xs font-bold text-[#14265B] dark:text-slate-100">
                                {/^module\s+\d+|^chapter\s+\d+/i.test(ch.title)
                                  ? ch.title
                                  : `Module ${idx + 1}: ${ch.title}`}
                              </p>
                              <ul className="list-disc pl-5 space-y-1 text-xs text-[#334155] dark:text-slate-300">
                                {chLessons.map((l, lIdx) => (
                                  <li key={l.tempId}>
                                    Lesson {lIdx + 1}: {l.title}{" "}
                                    <span className="text-slate-400">({l.type})</span>
                                  </li>
                                ))}
                                {chQuizzes.map((q) => (
                                  <li key={q.tempId} className="font-medium text-[#14265B] dark:text-slate-200">
                                    {q.title} (Quiz · {q.questions.length} questions)
                                  </li>
                                ))}
                                {chAssignments.map((a) => (
                                  <li key={a.tempId} className="font-medium text-[#14265B] dark:text-slate-200">
                                    {a.title} (Assignment · {a.maxScore} pts)
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>
              )}

              {step7PreviewTab === "certificate" && (
                <div className="rounded-xl border-4 border-[#14265B] bg-white p-6 text-center space-y-4 shadow-sm">
                  <div className="border-2 border-[#EF863E] rounded-lg p-5 space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#EF863E]">
                      Songa Scholars Foundation
                    </p>
                    <h4 className="font-serif text-xl font-bold text-[#14265B]">
                      Certificate of Completion
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      This certifies that
                    </p>
                    <p className="font-serif text-lg font-bold text-[#14265B] border-b border-slate-200 pb-1 inline-block px-6">
                      [Learner Full Name]
                    </p>
                    <p className="text-xs text-[#475569]">
                      has successfully completed the online course
                    </p>
                    <p className="text-base font-bold text-[#14265B]">
                      {title.trim() || "Course Title"}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {program?.name} · Minimum score {minOverallScore}%
                    </p>
                    <div className="pt-3 flex items-end justify-between text-left border-t border-slate-100">
                      <div>
                        <p className="text-xs font-bold text-[#14265B]">
                          {certificateSignatoryName.trim() || "Songa Scholars Foundation"}
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          {certificateSignatoryTitle.trim() || "Program Director"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold text-[#14265B]">
                          Certificate ID: SSF-PREVIEW
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          {certificateEnabled ? "Issued upon completion" : "Certificates disabled"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-700">
            <div className="flex items-center gap-2">
              {currentIdx > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={goBack}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void submitCourse(null)}
              >
                {editingCourse ? "Save Changes" : "Save as Draft"}
              </SecondaryButton>
              {currentIdx < stepOrder.length - 1 ? (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={goNext}
                  className="gap-1.5"
                >
                  <span>Next Step</span>
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              ) : finalStatus === null ? null : (
                <PrimaryButton
                  type="button"
                  size="sm"
                  loading={saving}
                  onClick={() => void submitCourse(finalStatus)}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{finalStatus === "published" ? "Save and Publish" : "Submit for Review"}</span>
                </PrimaryButton>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* Inline Lesson Preview Modal */}
      <Dialog
        open={Boolean(previewLesson)}
        onOpenChange={(openState) => !openState && setPreviewLesson(null)}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
          {previewLesson && (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#14265B] dark:text-slate-100">
                  Lesson Preview — {previewLesson.title || "Untitled Lesson"}
                </DialogTitle>
                <DialogDescription>
                  {previewLesson.moduleName || "Course Module"} · {previewLesson.type}
                  {previewLesson.durationMinutes
                    ? ` · ${previewLesson.durationMinutes} min`
                    : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                {previewLesson.url &&
                  (() => {
                    const u = previewLesson.url.trim();
                    const ytMatch =
                      u.match(/youtube\.com\/watch\?v=([^&]+)/) ||
                      u.match(/youtu\.be\/([^?]+)/);
                    const vimeoMatch = u.match(/vimeo\.com\/(\d+)/);
                    if (ytMatch?.[1]) {
                      return (
                        <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-black">
                          <iframe
                            src={`https://www.youtube.com/embed/${ytMatch[1]}`}
                            className="h-full w-full"
                            allowFullScreen
                            title={previewLesson.title || "Video preview"}
                          />
                        </div>
                      );
                    }
                    if (vimeoMatch?.[1]) {
                      return (
                        <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-black">
                          <iframe
                            src={`https://player.vimeo.com/video/${vimeoMatch[1]}`}
                            className="h-full w-full"
                            allowFullScreen
                            title={previewLesson.title || "Video preview"}
                          />
                        </div>
                      );
                    }
                    if (
                      /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(u) ||
                      previewLesson.type === "video"
                    ) {
                      return (
                        <video
                          controls
                          src={u}
                          poster={previewLesson.imageUrl || undefined}
                          className="w-full max-h-80 rounded-lg border border-slate-200 dark:border-slate-700 bg-black"
                        >
                          {previewLesson.videoCaptionsUrl && (
                            <track
                              kind="captions"
                              src={previewLesson.videoCaptionsUrl}
                              label="Subtitles"
                              default
                            />
                          )}
                        </video>
                      );
                    }
                    return (
                      <a
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14265B] underline dark:text-blue-400"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Resource Link</span>
                      </a>
                    );
                  })()}

                {previewLesson.imageUrl && (
                  <img
                    src={previewLesson.imageUrl}
                    alt={previewLesson.title || "Lesson image"}
                    className="max-h-56 w-full rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                  />
                )}

                {previewLesson.description && (
                  <p className="text-sm text-[#475569] dark:text-slate-300">
                    {previewLesson.description}
                  </p>
                )}

                {previewLesson.contentMarkdown && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 p-3.5 text-xs leading-relaxed whitespace-pre-wrap text-[#1E293B] dark:text-slate-200">
                    {previewLesson.contentMarkdown}
                  </div>
                )}

                {previewLesson.practicalInstructions && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-1">
                    <p className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                      Practical Exercise
                    </p>
                    <p className="text-xs whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                      {previewLesson.practicalInstructions}
                    </p>
                  </div>
                )}

                {previewLesson.videoTranscript && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
                    <p className="text-xs font-bold uppercase text-[#14265B] dark:text-slate-200">
                      Video Transcript
                    </p>
                    <p className="text-xs whitespace-pre-wrap text-slate-600 dark:text-slate-300 max-h-40 overflow-y-auto">
                      {previewLesson.videoTranscript}
                    </p>
                  </div>
                )}

                {previewLesson.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase text-[#14265B] dark:text-slate-200">
                      Downloadable Resources
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {previewLesson.attachments.map((att) => (
                        <span
                          key={att.tempId}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs"
                        >
                          <Paperclip className="h-3 w-3 text-[#EF863E]" />
                          {att.fileName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewLesson(null)}
                >
                  Close Preview
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
