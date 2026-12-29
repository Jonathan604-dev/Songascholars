"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileEdit,
  FileText,
  GraduationCap,
  MapPin,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  CourseEditorModal,
  type ManagedCourseRecord,
} from "@/features/coordinators/CourseEditorModal";
import { ChapterBuilderModal } from "@/features/coordinators/ChapterBuilderModal";
import { courseReviewState, readCourseReview } from "@/features/coordinators/course-review";
import { CourseAnalyticsPanel } from "@/features/coordinators/CourseAnalyticsPanel";
import { CourseStructurePreviewModal } from "@/features/coordinators/CourseStructurePreviewModal";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import {
  buildScopedCacheKey,
  getMemoryCachedEntry,
  invalidateEntityCache,
} from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { useDepartment } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { Program } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";
import { StaffPage, useStaffPortal, useStaffScope } from "@/features/coordinators/staff-portal";

interface CoursesSummaryStats {
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  underReviewCourses: number;
  archivedCourses: number;
  totalEnrolledLearners: number;
  averageCompletionPercent: number;
  totalAssessments: number;
}

interface LiveCourseLesson {
  id: string;
  cohortId: string;
  title: string;
  type: "video" | "pdf" | "slides" | "document" | "link";
  category: string;
  url?: string;
  moduleName: string;
  lessonOrder: number;
  description: string;
  durationMinutes?: number;
  addedAt: string;
}

function CoursesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-40 w-full rounded-none" />
            <CardContent className="space-y-2 pt-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function CoordinatorCoursesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const fullScope = useStaffScope();
  const { id: departmentId } = useDepartment();
  // Only offered when the person looks after more than one program
  const [programFilter, setProgramFilter] = React.useState("all");
  const scope = React.useMemo(() => {
    if (programFilter === "all") return fullScope;
    const activities = fullScope.activities.filter((a) => a.programId === programFilter);
    const activityIds = new Set(activities.map((a) => a.id));
    return {
      ...fullScope,
      programs: fullScope.programs.filter((p) => p.id === programFilter),
      activities,
      cohorts: fullScope.cohorts.filter((c) => activityIds.has(c.activityId)),
    };
  }, [fullScope, programFilter]);
  const { base: portalBase, isAdmin } = useStaffPortal();

  const initialSummary = user?.id && !departmentId
    ? getMemoryCachedEntry<{
        stats: CoursesSummaryStats;
        courses: ManagedCourseRecord[];
      }>(
        buildScopedCacheKey(
          user.id,
          "programs",
          "/programs/coordinator/courses/summary"
        )
      )?.data ?? null
    : null;
  const initialWs = user?.id
    ? getMemoryCachedEntry<Record<string, unknown>>(
        buildScopedCacheKey(user.id, "programs", "/programs/coordinator/workspace")
      )?.data ?? null
    : null;

  const [isLoading, setIsLoading] = React.useState(!initialSummary);
  const [error, setError] = React.useState<string | null>(null);
  const [summaryStats, setSummaryStats] = React.useState<CoursesSummaryStats | null>(
    initialSummary?.stats ?? null
  );
  const [managedCourses, setManagedCourses] = React.useState<ManagedCourseRecord[]>(
    initialSummary?.courses ?? []
  );
  const [courseLessons, setCourseLessons] = React.useState<LiveCourseLesson[]>(
    Array.isArray(initialWs?.learningMaterials)
      ? (initialWs.learningMaterials as LiveCourseLesson[])
      : []
  );
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  // Filters
  const [statusTab, setStatusTab] = React.useState<
    "all" | "published" | "draft" | "under_review" | "archived"
  >("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Course Editor Modal
  const [courseModalOpen, setCourseModalOpen] = React.useState(false);
  const [targetProgram, setTargetProgram] = React.useState<Program | null>(null);
  const [editingCourse, setEditingCourse] =
    React.useState<ManagedCourseRecord | null>(null);

  // Create Cohort Modal
  const [cohortModalOpen, setCohortModalOpen] = React.useState(false);
  // What is being added while the person still has to pick a program
  const [choosingFor, setChoosingFor] = React.useState<"course" | "class" | null>(null);
  const [savingCohort, setSavingCohort] = React.useState(false);
  const [cohortActivityId, setCohortActivityId] = React.useState("");
  const [cohortName, setCohortName] = React.useState("");
  const [cohortStart, setCohortStart] = React.useState("");
  const [cohortEnd, setCohortEnd] = React.useState("");
  const [cohortLocation, setCohortLocation] = React.useState("Kigali, Rwanda");
  const [cohortCapacity, setCohortCapacity] = React.useState("30");

  // Chapters & Modules Builder Modal
  const [chaptersCohort, setChaptersCohort] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  // Phase 7: Course Structure Preview & Publishing Modal
  const [previewCourseId, setPreviewCourseId] = React.useState<string | null>(null);
  const [deletingCourse, setDeletingCourse] = React.useState<ManagedCourseRecord | null>(null);

  // Opens the course a notification points to, also when this page is already open.
  const linkedCourseId = searchParams?.get("course") ?? null;
  React.useEffect(() => runSoon(() => {
    if (linkedCourseId) setPreviewCourseId(linkedCourseId);
  }), [linkedCourseId]);

  const userId = user?.id;
  const syncAll = React.useCallback(
    async (forceFresh = false) => {
      if (!userId) {
        setIsLoading(false);
        return;
      }
      setError(null);
      try {
        const [ws, summary] = await Promise.all([
          liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
            userId,
            forceFresh
          ),
          liveCoordinatorApi.getCoursesSummary<{
            stats: CoursesSummaryStats;
            courses: ManagedCourseRecord[];
          }>(userId, forceFresh, departmentId),
        ]);

        if (ws) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            programs: Array.isArray(ws.programs)
              ? (ws.programs as typeof prev.programs)
              : prev.programs,
            activities: Array.isArray(ws.activities)
              ? (ws.activities as typeof prev.activities)
              : prev.activities,
            cohorts: Array.isArray(ws.cohorts)
              ? (ws.cohorts as typeof prev.cohorts)
              : prev.cohorts,
            opportunities: Array.isArray(ws.opportunities)
              ? (ws.opportunities as typeof prev.opportunities)
              : prev.opportunities,
            applications: Array.isArray(ws.applications)
              ? (ws.applications as typeof prev.applications)
              : prev.applications,
            enrollments: Array.isArray(ws.enrollments)
              ? (ws.enrollments as typeof prev.enrollments)
              : prev.enrollments,
          }));
          if (Array.isArray(ws.learningMaterials)) {
            setCourseLessons(ws.learningMaterials as LiveCourseLesson[]);
          }
        }

        if (summary) {
          setSummaryStats(summary.stats);
          setManagedCourses(summary.courses ?? []);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the courses."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [userId, departmentId]
  );

  React.useEffect(() => runSoon(() => {
    void syncAll(true);
  }), [syncAll]);

  React.useEffect(() => {
    const unsub = subscribeCacheInvalidation((event) => {
      if (
        event.entity === "programs" ||
        event.entity === "opportunities" ||
        event.entity === "applications" ||
        event.entity === "learning"
      ) {
        void syncAll(true);
      }
    });
    return unsub;
  }, [syncAll]);

  const primaryProgram = scope.programs[0] ?? null;

  const filteredCourses = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return managedCourses
      .filter((c) => programFilter === "all" || c.programId === programFilter)
      .filter((c) => {
        if (statusTab === "all") return true;
        if (statusTab === "archived") {
          return c.publishStatus === "archived" || c.publishStatus === "unpublished";
        }
        return c.publishStatus === statusTab;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q)
        );
      });
  }, [managedCourses, programFilter, statusTab, searchQuery]);

  const openCreateCourse = (program: Program | null) => {
    if (!program) return;
    setTargetProgram(program);
    setEditingCourse(null);
    setCourseModalOpen(true);
  };

  const openEditCourse = (course: ManagedCourseRecord) => {
    const prog =
      fullScope.programs.find((p) => p.id === course.programId) ?? primaryProgram;
    setTargetProgram(prog);
    setEditingCourse(course);
    setCourseModalOpen(true);
  };

  const runCourseAction = async (course: ManagedCourseRecord, action: () => Promise<string>) => {
    setUpdatingId(course.id);
    try {
      const message = await action();
      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await syncAll(true);
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update this course.");
      return false;
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDuplicateCourse = (course: ManagedCourseRecord) =>
    runCourseAction(course, async () => {
      const { copied } = await liveCoordinatorApi.duplicateCourse(course.id);
      return `Copied "${course.title}" as a draft with ${copied.chapters} chapters, ${copied.lessons} lessons, ${copied.quizzes} quizzes and ${copied.assignments} assignments.`;
    });

  const handleSubmitForReview = (course: ManagedCourseRecord) =>
    runCourseAction(course, async () => {
      await liveCoordinatorApi.updateCoursePublishStatus(course.id, "under_review");
      return `"${course.title}" is sent to be checked.`;
    });

  const handlePublish = (course: ManagedCourseRecord) =>
    runCourseAction(course, async () => {
      await liveCoordinatorApi.updateCoursePublishStatus(course.id, "published");
      return `"${course.title}" is live. Students can see it now.`;
    });

  const handleUnpublish = (course: ManagedCourseRecord) =>
    runCourseAction(course, async () => {
      await liveCoordinatorApi.updateCoursePublishStatus(course.id, "unpublished");
      return `"${course.title}" is no longer visible to students.`;
    });

  const handleDeleteCourse = async () => {
    if (!deletingCourse) return;
    const course = deletingCourse;
    const deleted = await runCourseAction(course, async () => {
      await liveCoordinatorApi.deleteCourse(course.id);
      return `"${course.title}" was deleted.`;
    });
    if (deleted) setDeletingCourse(null);
  };

  const openCohortModal = (program: Program) => {
    const acts = fullScope.activities.filter((a) => a.programId === program.id);
    setTargetProgram(program);
    setCohortActivityId(acts[0]?.id ?? "");
    setCohortName("");
    setCohortStart("");
    setCohortEnd("");
    setCohortLocation("Kigali, Rwanda");
    setCohortCapacity("30");
    setCohortModalOpen(true);
  };

  const addTo = (kind: "course" | "class", program: Program) => {
    setChoosingFor(null);
    if (kind === "course") openCreateCourse(program);
    else openCohortModal(program);
  };

  function startAdding(kind: "course" | "class") {
    if (scope.programs.length === 1) addTo(kind, scope.programs[0]);
    else setChoosingFor(kind);
  }

  React.useEffect(() => runSoon(() => {
    const action = searchParams?.get("action");
    const tabParam = searchParams?.get("tab");
    if (action === "create" && primaryProgram && !courseModalOpen) {
      startAdding("course");
      // Forget the shortcut, or the window opens again by itself once it is closed
      router.replace(pathname, { scroll: false });
    } else if (tabParam === "curriculum" && scope.cohorts.length > 0 && !chaptersCohort) {
      setChaptersCohort({
        id: scope.cohorts[0].id,
        name: scope.cohorts[0].name,
      });
      router.replace(pathname, { scroll: false });
    }
  }), [searchParams, primaryProgram, scope.cohorts]);

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortActivityId || !cohortName.trim() || !cohortStart || !cohortEnd) {
      toast.error("Please fill in the course type, class name, start date and end date.");
      return;
    }
    setSavingCohort(true);
    try {
      await liveCoordinatorApi.createCohort({
        activityId: cohortActivityId,
        name: cohortName.trim(),
        startDate: new Date(cohortStart).toISOString(),
        endDate: new Date(cohortEnd).toISOString(),
        location: cohortLocation.trim() || "Kigali, Rwanda",
        capacity: Math.max(1, Number(cohortCapacity) || 30),
        status: "upcoming",
      });
      await invalidateEntityCache("programs");
      await syncAll(true);
      toast.success(`Class "${cohortName.trim()}" saved.`);
      setCohortModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create class.");
    } finally {
      setSavingCohort(false);
    }
  };

  const openChaptersManager = (cohort: { id: string; name: string }) => {
    setChaptersCohort(cohort);
  };

  const targetActivities = React.useMemo(
    () =>
      targetProgram
        ? fullScope.activities.filter((a) => a.programId === targetProgram.id)
        : fullScope.activities,
    [targetProgram, fullScope.activities]
  );

  return (
    <StaffPage title="Courses">
        {isLoading && !summaryStats ? (
          <CoursesSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#14265B]">
                  {scope.programs.length === 1 ? scope.programs[0].name : "All programs"}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {isAdmin
                    ? "Build courses with chapters and lessons, then open them to students. Each course first needs a class and at least one lesson."
                    : "Build courses with chapters and lessons, then submit them. A manager or administrator approves each one before students see it."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isAdmin && fullScope.programs.length > 1 && (
                  <Select value={programFilter} onValueChange={setProgramFilter}>
                    <SelectTrigger aria-label="Program" className="h-9 w-full sm:w-52">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All programs</SelectItem>
                      {fullScope.programs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {primaryProgram && (
                  <>
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={() => startAdding("class")}
                      disabled={scope.activities.length === 0}
                    >
                      <Plus className="h-4 w-4" />
                      <span>New class</span>
                    </SecondaryButton>
                    <PrimaryButton
                      type="button"
                      size="sm"
                      onClick={() => startAdding("course")}
                      disabled={scope.activities.length === 0}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Create a course</span>
                    </PrimaryButton>
                  </>
                )}
              </div>
            </div>

            {/* 8 Counting-Number KPI Cards */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      All courses
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {summaryStats?.totalCourses ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <BookOpen className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Open courses
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#047857]">
                      {summaryStats?.publishedCourses ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Not finished yet
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#C26227]">
                      {summaryStats?.draftCourses ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <FileEdit className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Being checked
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#1D4ED8]">
                      {summaryStats?.underReviewCourses ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <Clock className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Closed
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#64748B]">
                      {summaryStats?.archivedCourses ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F1F5F9] text-[#64748B]">
                    <Archive className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Students
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {summaryStats?.totalEnrolledLearners ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Average progress
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#047857]">
                      {summaryStats?.averageCompletionPercent ?? 0}%
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <TrendingUp className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Quizzes and assignments
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#C26227]">
                      {summaryStats?.totalAssessments ?? 0}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <ClipboardList className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Course Filter & Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-3.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: "All Courses" },
                    { key: "published", label: "Open to students" },
                    { key: "draft", label: "Not finished yet" },
                    { key: "under_review", label: "Being checked" },
                    { key: "archived", label: "Closed" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setStatusTab(t.key)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer",
                      statusTab === t.key
                        ? "border-[#14265B] bg-[#14265B] text-white"
                        : "border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#F5F6FA]"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search courses..."
                  className="pl-9"
                />
              </div>
            </div>

            {/* Courses Grid */}
            {filteredCourses.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <BookOpen className="mb-2 h-8 w-8 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    No courses in this view
                  </h3>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Press Create a course to make your first one.
                  </p>
                  {primaryProgram && (
                    <div className="mt-4">
                      <PrimaryButton
                        size="sm"
                        onClick={() => startAdding("course")}
                      >
                        <Plus className="h-4 w-4" />
                        <span>Create a course</span>
                      </PrimaryButton>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredCourses.map((course) => {
                  const meta = course.courseMeta ?? {};
                  const levelLabel = String(meta.level ?? "beginner");
                  const estHours = Number(meta.estimatedHours ?? 0);
                  const matchedCohort = scope.cohorts.find(
                    (c) => c.id === course.cohortId
                  );
                  const lessonCount = matchedCohort
                    ? courseLessons.filter((l) => l.cohortId === matchedCohort.id)
                        .length
                    : 0;
                  const isBusy = updatingId === course.id;

                  return (
                    <Card
                      key={course.id}
                      className="flex flex-col overflow-hidden border-[#E5E7EB]"
                    >
                      <CoverFlyerBanner
                        src={course.coverImage || DEFAULT_COVER_FLYER}
                        alt={course.title}
                        size="card"
                        className="h-40 rounded-none"
                      />
                      <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="orange">{course.category}</Badge>
                              <Badge variant="outline" className="capitalize">
                                {levelLabel}
                              </Badge>
                            </div>
                            <StatusBadge
                              status={courseReviewState(course) ?? course.publishStatus}
                            />
                          </div>

                          <h3 className="font-serif text-base font-bold text-[#14265B]">
                            {course.title}
                          </h3>
                          {fullScope.programs.length > 1 && (
                            <p className="text-xs text-[#64748B]">{course.programName}</p>
                          )}
                          {course.subtitle && (
                            <p className="text-xs font-semibold text-[#C26227]">
                              {course.subtitle}
                            </p>
                          )}
                          <p className="line-clamp-2 text-xs text-[#64748B]">
                            {course.summary}
                          </p>
                          {courseReviewState(course) && (
                            <p className="rounded-lg border border-[#EF863E] px-3 py-2 text-xs text-[#C26227]">
                              <span className="font-bold">What to change: </span>
                              {readCourseReview(course.courseMeta)?.note}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[#475569]">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#14265B]" />
                              {course.enrolledLearners} {course.enrolledLearners === 1 ? "student" : "students"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <PlayCircle className="h-3.5 w-3.5 text-[#EF863E]" />
                              {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
                            </span>
                            {estHours > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-[#14265B]" />
                                {estHours}h
                              </span>
                            )}
                            <span>{course.averageCompletionPercent}% done</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <SecondaryButton
                              type="button"
                              size="sm"
                              onClick={() => openEditCourse(course)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>Change</span>
                            </SecondaryButton>
                            <SecondaryButton
                              type="button"
                              size="sm"
                              onClick={() => setPreviewCourseId(course.id)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Eye className="h-3 w-3" />
                              <span>See it</span>
                            </SecondaryButton>
                            <SecondaryButton
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleDuplicateCourse(course)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </SecondaryButton>
                            {course.publishStatus === "draft" && (
                              <SecondaryButton
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => setDeletingCourse(course)}
                                className="h-7 px-2.5 text-[11px]"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Delete</span>
                              </SecondaryButton>
                            )}
                            {matchedCohort && (
                              <SecondaryButton
                                type="button"
                                size="sm"
                                onClick={() =>
                                  openChaptersManager({
                                    id: matchedCohort.id,
                                    name: matchedCohort.name,
                                  })
                                }
                                className="h-7 px-2.5 text-[11px]"
                              >
                                <Video className="h-3 w-3" />
                                <span>Chapters</span>
                              </SecondaryButton>
                            )}
                          </div>

                          {course.publishStatus === "published" ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleUnpublish(course)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              Hide from students
                            </Button>
                          ) : isAdmin ? (
                            <PrimaryButton
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handlePublish(course)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              {course.publishStatus === "under_review" ? "Approve" : "Open to students"}
                            </PrimaryButton>
                          ) : course.publishStatus !== "under_review" ? (
                            <PrimaryButton
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleSubmitForReview(course)}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              Send to be checked
                            </PrimaryButton>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Cohorts & Curriculum Management Section */}
            <Card className="border-t-4 border-t-[#14265B]">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg text-[#14265B]">
                    Classes and their lessons ({scope.cohorts.length})
                  </CardTitle>
                  <p className="text-xs text-[#64748B]">
                    Open a class to add chapters, videos, files and slides.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <SecondaryButton size="sm" asChild>
                    <Link href={`${portalBase}/applications`}>Applications</Link>
                  </SecondaryButton>
                  <SecondaryButton size="sm" asChild>
                    <Link href={`${portalBase}/participants`}>Students</Link>
                  </SecondaryButton>
                </div>
              </CardHeader>
              <CardContent>
                {scope.cohorts.length === 0 ? (
                  <p className="rounded-[8px] border border-dashed border-[#CBD5E1] py-8 text-center text-xs text-[#64748B]">
                    No classes yet. Press New class to make one.
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {scope.cohorts.map((c) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (c.participantIds.length / Math.max(1, c.capacity)) *
                            100
                        )
                      );
                      const lessonsCount = courseLessons.filter(
                        (l) => l.cohortId === c.id
                      ).length;
                      return (
                        <div
                          key={c.id}
                          className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif text-sm font-bold text-[#14265B]">
                              {c.name}
                            </span>
                            <StatusBadge status={c.status} />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                              {formatDate(c.startDate)} – {formatDate(c.endDate)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                              {c.location}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <p className="flex items-center justify-between text-[#475569]">
                              <span>
                                {c.participantIds.length} / {c.capacity} students ({pct}%)
                              </span>
                              <span>{c.mentorIds.length} {c.mentorIds.length === 1 ? "mentor" : "mentors"}</span>
                            </p>
                            <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#EF863E]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#14265B]">
                              <PlayCircle className="h-3.5 w-3.5 text-[#EF863E]" />
                              {lessonsCount} {lessonsCount === 1 ? "lesson" : "lessons"}
                            </span>
                            <PrimaryButton
                              type="button"
                              size="sm"
                              onClick={() =>
                                openChaptersManager({ id: c.id, name: c.name })
                              }
                              className="h-7 px-2.5 text-[11px]"
                            >
                              <Video className="h-3.5 w-3.5" />
                              <span>Chapters and videos</span>
                            </PrimaryButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Phase 11: Course-Level Analytics & Reporting */}
            <CourseAnalyticsPanel />
          </div>
        )}

        {/* Comprehensive Create / Edit Course Modal */}
        <CourseEditorModal
          open={courseModalOpen}
          onOpenChange={setCourseModalOpen}
          program={targetProgram}
          activities={targetActivities}
          cohorts={fullScope.cohorts}
          editingCourse={editingCourse}
          onSaved={() => syncAll(true)}
        />

        <Dialog open={choosingFor !== null} onOpenChange={(open) => !open && setChoosingFor(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">Choose a program</DialogTitle>
              <DialogDescription>
                {choosingFor === "class"
                  ? "The new class belongs to this program."
                  : "The new course belongs to this program."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              {scope.programs.map((p) => {
                const ready = fullScope.activities.some((a) => a.programId === p.id);
                return (
                  <Button
                    key={p.id}
                    type="button"
                    variant="outline"
                    disabled={!ready}
                    onClick={() => choosingFor && addTo(choosingFor, p)}
                    className="h-auto min-h-11 w-full flex-col items-start whitespace-normal py-2 text-left"
                  >
                    <span>{p.name}</span>
                    {!ready && (
                      <span className="text-xs font-normal">No course type in this program yet. A manager or super admin can add one.</span>
                    )}
                  </Button>
                );
              })}
            </div>
          </DialogContent>
        </Dialog>

        {/* Create Cohort Modal */}
        <Dialog open={cohortModalOpen} onOpenChange={setCohortModalOpen}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                New class
              </DialogTitle>
              <DialogDescription>
                The class is added to{" "}
                <strong>{targetProgram?.name}</strong>.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateCohort} className="space-y-4">
              <FormField id="coh-act" label="Course type" required>
                <Select
                  value={cohortActivityId}
                  onValueChange={setCohortActivityId}
                >
                  <SelectTrigger id="coh-act">
                    <SelectValue placeholder="Choose" />
                  </SelectTrigger>
                  <SelectContent>
                    {targetActivities.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="coh-name" label="Class name" required>
                <Input
                  id="coh-name"
                  placeholder="for example: Tech Sisters Web Dev Class 2026"
                  value={cohortName}
                  onChange={(e) => setCohortName(e.target.value)}
                  required
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField id="coh-start" label="Start date" required>
                  <Input
                    id="coh-start"
                    type="date"
                    value={cohortStart}
                    onChange={(e) => setCohortStart(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="coh-end" label="End date" required>
                  <Input
                    id="coh-end"
                    type="date"
                    value={cohortEnd}
                    onChange={(e) => setCohortEnd(e.target.value)}
                    required
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField id="coh-loc" label="Location" required>
                  <Input
                    id="coh-loc"
                    value={cohortLocation}
                    onChange={(e) => setCohortLocation(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="coh-cap" label="How many students can join?" required>
                  <Input
                    id="coh-cap"
                    type="number"
                    min={1}
                    max={500}
                    value={cohortCapacity}
                    onChange={(e) => setCohortCapacity(e.target.value)}
                    required
                  />
                </FormField>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCohortModalOpen(false)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingCohort}>
                  Make the class
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Phase 2-6: Interactive Curriculum Builder Modal */}
        <ChapterBuilderModal
          open={Boolean(chaptersCohort)}
          onOpenChange={(open) => !open && setChaptersCohort(null)}
          cohort={chaptersCohort}
          onChanged={() => syncAll(true)}
        />

        {/* Phase 7: Course Structure Preview & Publishing Workflow Modal */}
        <Dialog
          open={Boolean(deletingCourse)}
          onOpenChange={(open) => !open && setDeletingCourse(null)}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Delete this course?</DialogTitle>
              <DialogDescription>
                &ldquo;{deletingCourse?.title}&rdquo; and all its chapters, lessons, quizzes and assignments
                will be deleted for good. A course with students or applications cannot be deleted.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <SecondaryButton type="button" onClick={() => setDeletingCourse(null)}>
                Cancel
              </SecondaryButton>
              <Button
                type="button"
                variant="destructive"
                disabled={updatingId !== null}
                onClick={() => void handleDeleteCourse()}
              >
                <Trash2 className="h-4 w-4" />
                Delete course
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <CourseStructurePreviewModal
          open={Boolean(previewCourseId)}
          onOpenChange={(open) => !open && setPreviewCourseId(null)}
          courseId={previewCourseId}
          onOpenCurriculum={(cohort) => openChaptersManager(cohort)}
          onStatusChanged={() => syncAll(true)}
        />
      </StaffPage>
  );
}
