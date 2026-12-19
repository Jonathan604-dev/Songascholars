"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  Globe,
  Layers,
  MapPin,
  PlayCircle,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  useStudentWorkspace,
  type StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";

function formatCourseMode(mode: string): string {
  const m = (mode || "").toLowerCase();
  if (m === "online") return "E-learning";
  if (m === "hybrid") return "Hybrid";
  return "In-person";
}

function formatLevel(level?: string): string {
  const l = (level || "beginner").trim();
  return l.charAt(0).toUpperCase() + l.slice(1);
}

function CourseFacts({ course }: { course: StudentCatalogCourse }) {
  const facts: Array<{ label: string; value: string }> = [];
  if (course.startDate) facts.push({ label: "Starts", value: formatDate(course.startDate) });
  if (course.endDate) facts.push({ label: "Ends", value: formatDate(course.endDate) });
  if (course.deadline) facts.push({ label: "Enroll by", value: formatDate(course.deadline) });
  facts.push({
    label: "Fee",
    value:
      course.isFree === false && (course.priceAmount ?? 0) > 0
        ? `RWF ${Number(course.priceAmount).toLocaleString()}`
        : "Free",
  });
  facts.push({
    label: "Who can join",
    value: `${course.genderFocus === "female" ? "Girls & young women" : "Everyone"}, ages ${course.ageMin}–${course.ageMax}`,
  });
  if (course.maxLearners) facts.push({ label: "Seats", value: String(course.maxLearners) });
  if (course.language) facts.push({ label: "Language", value: course.language });
  if (course.accessDurationDays)
    facts.push({ label: "Access", value: `${course.accessDurationDays} days` });
  facts.push({
    label: "Certificate",
    value: course.certificateEnabled === false ? "No" : "Yes, on completion",
  });
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7EB] p-4 sm:grid-cols-3 dark:border-slate-800">
      {facts.map((f) => (
        <div key={f.label}>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            {f.label}
          </dt>
          <dd className="text-sm font-medium text-[#14265B] dark:text-slate-100">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailList({ title, items }: { title: string; items?: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
        {title}
      </h4>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[#475569] dark:text-slate-300">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-14 w-full rounded-[10px]" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-44 w-full rounded-none" />
            <CardContent className="space-y-2 pt-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function ApplicantCoursesPage() {
  const router = useRouter();
  const { data, loading, reload } = useStudentWorkspace();

  const [search, setSearch] = React.useState("");
  const [programFilter, setProgramFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [detailsCourse, setDetailsCourse] =
    React.useState<StudentCatalogCourse | null>(null);
  const [enrollingId, setEnrollingId] = React.useState<string | null>(null);

  const enrolledCohortIds = React.useMemo(
    () => new Set((data?.enrolledCourses ?? []).map((c) => c.cohortId)),
    [data?.enrolledCourses]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.catalogCourses ?? [])
      .filter((c) =>
        programFilter === "all" ? true : c.programSlug === programFilter
      )
      .filter((c) => (modeFilter === "all" ? true : c.mode === modeFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.programName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      });
  }, [data?.catalogCourses, programFilter, modeFilter, search]);

  const handleStartStudying = async (course: StudentCatalogCourse) => {
    if (course.cohortId && enrolledCohortIds.has(course.cohortId)) {
      router.push(`/applicant/my-courses/${course.cohortId}`);
      return;
    }

    setEnrollingId(course.id);
    try {
      const res = await liveLearningApi.enrollInCourse(course.id);
      await invalidateEntityCache("learning");
      await reload(true);
      toast.success(`You are enrolled in "${res.cohortName}". Starting classroom...`);
      setDetailsCourse(null);
      router.push(`/applicant/my-courses/${res.cohortId}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start this course."
      );
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Browse Courses">
        {loading && !data ? (
          <CatalogSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search courses or programs..."
                  className="pl-9"
                />
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger className="w-full sm:w-[210px]">
                    <SelectValue placeholder="All Programs" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Programs</SelectItem>
                    <SelectItem value="leadership-academy">
                      Songa Leadership Academy
                    </SelectItem>
                    <SelectItem value="girls-initiative">
                      Songa Girls Initiative
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select value={modeFilter} onValueChange={setModeFilter}>
                  <SelectTrigger className="w-full sm:w-[155px]">
                    <SelectValue placeholder="All Modes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Modes</SelectItem>
                    <SelectItem value="in_person">In person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Course Cards */}
            {filtered.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <BookOpen className="mb-3 h-8 w-8 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    No courses match your filters
                  </h3>
                  <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
                    Try clearing your search or switching program filter.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((course) => {
                  const isEnrolled = Boolean(
                    course.cohortId && enrolledCohortIds.has(course.cohortId)
                  );
                  const isBusy = enrollingId === course.id;

                  return (
                    <Card
                      key={course.id}
                      className="flex flex-col overflow-hidden border-[#E5E7EB] dark:border-slate-800"
                    >
                      <CoverFlyerBanner
                        src={course.coverImage || DEFAULT_COVER_FLYER}
                        alt={course.title}
                        size="card"
                        className="h-44 rounded-none"
                      />
                      <CardContent className="flex-1 space-y-2.5 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="orange">
                            {course.programShortName}
                          </Badge>
                          {isEnrolled ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              Enrolled
                            </Badge>
                          ) : (
                            <StatusBadge status={course.status} />
                          )}
                        </div>
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          {course.title}
                        </h3>
                        <p className="line-clamp-3 text-sm text-[#475569] dark:text-slate-300">
                          {course.summary}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                            {formatLevel(course.level)}
                          </span>
                          {(course.duration || course.learningHours) && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                              <Clock className="h-3 w-3" />
                              {course.duration || `${course.learningHours} Hours`}
                            </span>
                          )}
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            {formatCourseMode(course.mode)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#64748B] dark:text-slate-400">
                          {typeof course.totalChapters === "number" && course.totalChapters > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-[#14265B] dark:text-slate-200">
                              <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                              {course.totalChapters} {course.totalChapters === 1 ? "Module" : "Modules"} ·{" "}
                              {course.totalLessons ?? 0} {course.totalLessons === 1 ? "Lesson" : "Lessons"}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            {course.mode === "online" ? (
                              <Globe className="h-3.5 w-3.5" />
                            ) : (
                              <MapPin className="h-3.5 w-3.5" />
                            )}
                            {course.location}
                          </span>
                          {course.deadline && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatDate(course.deadline)}
                            </span>
                          )}
                        </div>
                      </CardContent>
                      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] dark:border-slate-800 pt-3">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => setDetailsCourse(course)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Details</span>
                        </SecondaryButton>

                        {isEnrolled && course.cohortId ? (
                          <PrimaryButton size="sm" asChild>
                            <Link
                              href={`/applicant/my-courses/${course.cohortId}`}
                            >
                              <span>Continue Studying</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </PrimaryButton>
                        ) : (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleStartStudying(course)}
                            className="gap-1.5"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>
                              {isBusy ? "Starting..." : "Start Studying"}
                            </span>
                          </PrimaryButton>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Course Details Modal */}
        <Dialog
          open={Boolean(detailsCourse)}
          onOpenChange={(open) => !open && setDetailsCourse(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
            {detailsCourse && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-xl font-bold text-[#14265B] dark:text-slate-100">
                    {detailsCourse.title}
                  </DialogTitle>
                  <DialogDescription>
                    {detailsCourse.programName} · {detailsCourse.category} ·{" "}
                    {detailsCourse.location}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-5">
                  <CoverFlyerBanner
                    src={detailsCourse.coverImage || DEFAULT_COVER_FLYER}
                    alt={detailsCourse.title}
                    size="modal"
                  />

                  {/* Level, Duration & Mode Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                      {formatLevel(detailsCourse.level)}
                    </span>
                    {(detailsCourse.duration || detailsCourse.learningHours) && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                        <Clock className="h-3.5 w-3.5" />
                        {detailsCourse.duration || `${detailsCourse.learningHours} Hours`}
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {formatCourseMode(detailsCourse.mode)}
                    </span>
                    {detailsCourse.instructor && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] px-3 py-1 text-xs font-medium text-[#475569] dark:border-slate-700 dark:text-slate-300">
                        <Users className="h-3.5 w-3.5" />
                        {detailsCourse.instructor}
                      </span>
                    )}
                  </div>

                  {detailsCourse.subtitle && (
                    <p className="text-base font-medium text-[#14265B] dark:text-slate-100">
                      {detailsCourse.subtitle}
                    </p>
                  )}
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#334155] dark:text-slate-200">
                    {detailsCourse.description || detailsCourse.summary}
                  </p>

                  <CourseFacts course={detailsCourse} />

                  {detailsCourse.targetAudience && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Who this course is for
                      </h4>
                      <p className="text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.targetAudience}
                      </p>
                    </div>
                  )}
                  <DetailList
                    title="What you will learn"
                    items={detailsCourse.learningObjectives}
                  />
                  {detailsCourse.skills && detailsCourse.skills.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Skills you will gain
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {detailsCourse.skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] dark:bg-orange-950/40 dark:text-orange-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <DetailList title="Prerequisites" items={detailsCourse.prerequisites} />

                  {/* Course Curriculum */}
                  <div className="rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-base font-bold text-[#14265B] dark:text-slate-100">
                        Course curriculum
                      </h4>
                      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                        {detailsCourse.totalChapters ?? detailsCourse.curriculum?.length ?? 0}{" "}
                        {(detailsCourse.totalChapters ?? detailsCourse.curriculum?.length ?? 0) === 1
                          ? "Module"
                          : "Modules"}{" "}
                        · {detailsCourse.totalLessons ?? 0} Lessons
                        {(detailsCourse.totalQuizzes ?? 0) > 0
                          ? ` · ${detailsCourse.totalQuizzes} Quizzes`
                          : ""}
                        {(detailsCourse.totalAssignments ?? 0) > 0
                          ? ` · ${detailsCourse.totalAssignments} Assignments`
                          : ""}
                      </span>
                    </div>

                    {detailsCourse.curriculum && detailsCourse.curriculum.length > 0 ? (
                      <div className="space-y-4">
                        {detailsCourse.curriculum.map((mod, idx) => {
                          const hasModulePrefix = /^module\s+\d+/i.test(mod.title);
                          const heading = hasModulePrefix
                            ? mod.title
                            : `Module ${idx + 1}: ${mod.title}`;
                          return (
                            <div
                              key={mod.id}
                              className="rounded-[10px] border border-[#E5E7EB] bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                            >
                              <h5 className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                                {heading}
                              </h5>
                              {mod.description && (
                                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                                  {mod.description}
                                </p>
                              )}
                              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-[#334155] dark:text-slate-200">
                                {mod.lessons.map((lesson, lIdx) => (
                                  <li key={lesson.id}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span>
                                        {/^lesson\s+\d+/i.test(lesson.title)
                                          ? lesson.title
                                          : `Lesson ${lIdx + 1}: ${lesson.title}`}
                                      </span>
                                      <span className="text-xs text-[#64748B] dark:text-slate-400">
                                        {lesson.type}
                                        {lesson.durationMinutes
                                          ? ` · ${lesson.durationMinutes} min`
                                          : ""}
                                      </span>
                                    </div>
                                  </li>
                                ))}
                                {mod.quizzes.map((quiz) => (
                                  <li key={quiz.id}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 font-medium text-[#14265B] dark:text-slate-100">
                                        <ClipboardCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                                        {quiz.title}
                                      </span>
                                      <span className="text-xs text-[#64748B] dark:text-slate-400">
                                        Quiz · {quiz.questionCount} questions
                                      </span>
                                    </div>
                                  </li>
                                ))}
                                {mod.assignments.map((asg) => (
                                  <li key={asg.id}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 font-medium text-[#14265B] dark:text-slate-100">
                                        <FileText className="h-3.5 w-3.5 text-[#14265B] dark:text-blue-400" />
                                        {asg.title}
                                      </span>
                                      <span className="text-xs text-[#64748B] dark:text-slate-400">
                                        Assignment · {asg.maxScore} pts
                                      </span>
                                    </div>
                                  </li>
                                ))}
                                {mod.lessons.length === 0 &&
                                  mod.quizzes.length === 0 &&
                                  mod.assignments.length === 0 && (
                                    <li className="text-xs italic text-[#64748B] dark:text-slate-400">
                                      Sessions will appear here as they are added.
                                    </li>
                                  )}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[#64748B] dark:text-slate-400">
                        Curriculum modules are being finalized by the instructor.
                      </p>
                    )}
                  </div>
                  {detailsCourse.benefits.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        What You Will Gain
                      </h4>
                      <ul className="space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.eligibility.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Eligibility
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.eligibility.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detailsCourse.requirements.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        Requirements
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.requirements.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      onClick={() => setDetailsCourse(null)}
                    >
                      Close
                    </SecondaryButton>
                    <PrimaryButton
                      type="button"
                      size="sm"
                      disabled={enrollingId === detailsCourse.id}
                      onClick={() => void handleStartStudying(detailsCourse)}
                      className="gap-1.5"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>
                        {detailsCourse.cohortId &&
                        enrolledCohortIds.has(detailsCourse.cohortId)
                          ? "Continue Studying"
                          : enrollingId === detailsCourse.id
                          ? "Starting..."
                          : "Start Studying"}
                      </span>
                    </PrimaryButton>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
