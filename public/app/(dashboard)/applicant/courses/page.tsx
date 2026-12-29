"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bell,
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
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { ErrorState } from "@/components/shared/States";
import { CourseReviewList } from "@/features/community/CourseReviewParts";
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
import { countLabel } from "@/features/student/learner-data";
import {
  currentApplication,
  isPaidCourse,
  joinBlock,
} from "@/features/student/course-application";
import { courseButtonLabel, courseHref } from "@/features/student/MyCourseCard";
import { MatchingLessons } from "@/features/student/LessonSearch";
import { StartingTestCards } from "@/features/student/StudentGuidance";
import {
  useStudentWorkspace,
  type StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";
import { useCourseEnrollment } from "@/features/student/useCourseEnrollment";
import { livePublicApi } from "@/lib/api/live-services";
import { formatDate, formatPersonName, formatRwf } from "@/lib/utils/formatters";
import { useChanged } from "@/lib/hooks/useChanged";
import { searchLessons } from "@/lib/utils/lesson-search";
import { useLanguage } from "@/lib/i18n/useLanguage";

function formatCourseMode(mode: string): string {
  const m = (mode || "").toLowerCase();
  if (m === "online") return "Online";
  if (m === "hybrid") return "Online and in person";
  return "In person";
}

/** Empty when the team has not set a level: nothing is shown then. */
function formatLevel(level?: string): string {
  const l = (level ?? "").trim();
  return l.charAt(0).toUpperCase() + l.slice(1);
}

const LESSON_KINDS: Record<string, string> = {
  text: "Reading",
  pdf: "Document",
};

/** "text" -> "Reading", "live_session" -> "Live session". */
function lessonKind(type: string): string {
  const words = type.replace(/[_-]+/g, " ");
  return LESSON_KINDS[type] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

function courseFee(course: StudentCatalogCourse): string {
  return isPaidCourse(course) ? formatRwf(course.priceAmount) : "Free";
}

/** Shown only when the team set a number of places for the course. */
function seatsText(course: StudentCatalogCourse): string {
  if (!course.maxLearners || course.seatsLeft === null || course.seatsLeft === undefined) return "";
  return course.seatsLeft === 0
    ? "No places left"
    : `${countLabel(course.seatsLeft, "place")} left`;
}

function CourseFacts({ course }: { course: StudentCatalogCourse }) {
  const { t } = useLanguage();
  const facts: Array<{ label: string; value: string }> = [];
  if (course.startDate) facts.push({ label: "Starts", value: formatDate(course.startDate) });
  if (course.endDate) facts.push({ label: "Ends", value: formatDate(course.endDate) });
  if (course.deadline) facts.push({ label: "Join by", value: formatDate(course.deadline) });
  facts.push({
    label: "Fee",
    value: courseFee(course),
  });
  facts.push({
    label: "Who can join",
    value: `${course.genderFocus === "female" ? "Girls & young women" : "Everyone"}, ages ${course.ageMin}–${course.ageMax}`,
  });
  if (seatsText(course)) facts.push({ label: "Places", value: seatsText(course) });
  if (course.language) facts.push({ label: "Language", value: course.language });
  if (course.accessDurationDays)
    facts.push({ label: "Access", value: `${course.accessDurationDays} days` });
  facts.push({
    label: "Certificate",
    value: course.certificateEnabled === false ? "No" : "Yes, when you finish",
  });
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7EB] p-4 sm:grid-cols-3 dark:border-slate-800">
      {facts.map((f) => (
        <div key={f.label}>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            {t(f.label)}
          </dt>
          <dd className="text-sm font-medium text-[#14265B] dark:text-slate-100">{t(f.value)}</dd>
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
  return (
    <React.Suspense fallback={null}>
      <CoursesPage />
    </React.Suspense>
  );
}

function CoursesPage() {
  const { t } = useLanguage();
  const { user, data, loading, error, reload } = useStudentWorkspace();

  // The search box at the top of every page sends its words here.
  const askedFor = useSearchParams().get("q") ?? "";
  const [search, setSearch] = React.useState(askedFor);
  if (useChanged(askedFor)) setSearch(askedFor);
  const [programFilter, setProgramFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [showFilter, setShowFilter] = React.useState<"all" | "open" | "mine">("all");
  // Kept by id, so the window follows live changes to the course.
  const [detailsId, setDetailsId] = React.useState<string | null>(null);
  const detailsCourse = data?.catalogCourses.find((c) => c.id === detailsId) ?? null;
  const [toldIds, setToldIds] = React.useState<string[]>([]);

  const joinedByCohort = React.useMemo(
    () => new Map((data?.enrolledCourses ?? []).map((c) => [c.cohortId, c])),
    [data?.enrolledCourses]
  );
  const joinedCourse = (course: StudentCatalogCourse) =>
    course.cohortId ? joinedByCohort.get(course.cohortId) : undefined;

  const programs = React.useMemo(
    () =>
      Array.from(
        new Map((data?.catalogCourses ?? []).map((c) => [c.programSlug, c.programName]))
      ),
    [data?.catalogCourses]
  );

  const applications = data?.applications ?? [];
  const isMine = (c: StudentCatalogCourse) =>
    Boolean(joinedCourse(c) ?? currentApplication(applications, c.id));
  // Courses to join now first, then the learner's own, then those that cannot be joined.
  const place = (c: StudentCatalogCourse) => (isMine(c) ? 1 : joinBlock(c) ? 2 : 0);
  const words = search.trim().toLowerCase();
  const lessonHits = React.useMemo(
    () => (words.length >= 2 ? searchLessons(data?.materials ?? [], words) : []),
    [data?.materials, words]
  );
  const filtered = (data?.catalogCourses ?? [])
    .filter(
      (c) =>
        (programFilter === "all" || c.programSlug === programFilter) &&
        (modeFilter === "all" || c.mode === modeFilter) &&
        (showFilter === "all" || place(c) === (showFilter === "open" ? 0 : 1)) &&
        [c.title, c.summary, c.programName, c.category, ...(c.skills ?? []), ...(c.tags ?? [])].some(
          (text) => text.toLowerCase().includes(words)
        )
    )
    .sort((a, b) => place(a) - place(b));
  const filtersOn =
    Boolean(words) || programFilter !== "all" || modeFilter !== "all" || showFilter !== "all";
  const clearFilters = () => {
    setSearch("");
    setProgramFilter("all");
    setModeFilter("all");
    setShowFilter("all");
  };

  const tellMe = async (course: StudentCatalogCourse) => {
    if (!user?.email) return;
    try {
      await livePublicApi.notifyMe(course.slug, user.email);
      setToldIds((ids) => [...ids, course.id]);
      toast.success(t("We will send you a notification here when \"{0}\" opens.", course.title));
      void reload(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not save. Please try again."));
    }
  };

  const {
    startCourse: handleStartStudying,
    enrollingId,
    actionLabel,
    confirmationDialog,
  } = useCourseEnrollment(data, reload);

  /** The one main button of a course: go on, follow the application, join, or say why not. */
  const mainButton = (course: StudentCatalogCourse) => {
    const joined = joinedCourse(course);
    if (joined) {
      return (
        <PrimaryButton size="sm" asChild>
          <Link href={courseHref(joined)}>
            <span>{t(courseButtonLabel(joined))}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </PrimaryButton>
      );
    }
    const block = currentApplication(applications, course.id) ? null : joinBlock(course);
    if (block && course.availability === "coming_soon") {
      const told = course.askedToHear || toldIds.includes(course.id);
      return (
        <SecondaryButton type="button" size="sm" disabled={told} onClick={() => void tellMe(course)}>
          <Bell className="h-3.5 w-3.5" />
          <span>{told ? t("We will tell you") : t("Tell me when it opens")}</span>
        </SecondaryButton>
      );
    }
    if (block) {
      return (
        <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{t(block.reason)}</p>
      );
    }
    return (
      <PrimaryButton
        type="button"
        size="sm"
        loading={enrollingId === course.id}
        onClick={() => void handleStartStudying(course)}
      >
        <PlayCircle className="h-3.5 w-3.5" />
        <span>{t(actionLabel(course))}</span>
      </PrimaryButton>
    );
  };

  const statusBadge = (course: StudentCatalogCourse) => {
    if (joinedCourse(course)) {
      return <Badge className="bg-emerald-700 text-white">{t("Joined")}</Badge>;
    }
    const application = currentApplication(applications, course.id);
    if (application) return <StatusBadge status={application.status} />;
    const block = joinBlock(course);
    return block ? (
      <Badge variant="neutral">{t(block.label)}</Badge>
    ) : (
      <StatusBadge status={course.status} />
    );
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Browse Courses")}>
        {loading && !data ? (
          <CatalogSkeleton />
        ) : !data ? (
          <ErrorState
            title={t("Could not load the courses")}
            message={t(error ?? "Check your internet and try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <div className="space-y-6">
            <StartingTestCards data={data} reload={reload} />

            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label={t("Search courses")}
                  placeholder={t("Search courses...")}
                  className="pl-9"
                />
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <Select
                  value={showFilter}
                  onValueChange={(v) => setShowFilter(v as typeof showFilter)}
                >
                  <SelectTrigger className="w-full sm:w-[170px]" aria-label={t("Which courses")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All courses")}</SelectItem>
                    <SelectItem value="open">{t("I can join now")}</SelectItem>
                    <SelectItem value="mine">{t("Joined or applied")}</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger className="w-full sm:w-[210px]" aria-label={t("Program")}>
                    <SelectValue placeholder={t("All programs")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All programs")}</SelectItem>
                    {programs.map(([slug, name]) => (
                      <SelectItem key={slug} value={slug}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={modeFilter} onValueChange={setModeFilter}>
                  <SelectTrigger className="w-full sm:w-[200px]" aria-label={t("Online or in person")}>
                    <SelectValue placeholder={t("Online or in person")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("Online or in person")}</SelectItem>
                    <SelectItem value="in_person">{t("In person")}</SelectItem>
                    <SelectItem value="online">{t("Online")}</SelectItem>
                    <SelectItem value="hybrid">{t("Both")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {data && <MatchingLessons data={data} hits={lessonHits} />}

            {/* Course Cards */}
            {filtered.length === 0 && lessonHits.length > 0 ? null : filtered.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <BookOpen className="mb-3 h-8 w-8 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    {(data?.catalogCourses ?? []).length === 0
                      ? t("No courses yet")
                      : t("No course matches")}
                  </h3>
                  <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
                    {(data?.catalogCourses ?? []).length === 0
                      ? t("New courses will show here as soon as they open.")
                      : t("Try other words, or show all courses.")}
                  </p>
                  {filtersOn && (
                    <SecondaryButton type="button" size="sm" className="mt-4" onClick={clearFilters}>
                      {t("Show all courses")}
                    </SecondaryButton>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((course) => {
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
                          {statusBadge(course)}
                        </div>
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          {course.title}
                        </h3>
                        <p className="line-clamp-3 text-sm text-[#475569] dark:text-slate-300">
                          {course.summary}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {formatLevel(course.level) && (
                            <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                              {t(formatLevel(course.level))}
                            </span>
                          )}
                          {(course.duration || course.learningHours) && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                              <Clock className="h-3 w-3" />
                              {course.duration || t("{0} hours", course.learningHours)}
                            </span>
                          )}
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            {t(formatCourseMode(course.mode))}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#64748B] dark:text-slate-400">
                          {typeof course.totalChapters === "number" && course.totalChapters > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-[#14265B] dark:text-slate-200">
                              <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                              {t(countLabel(course.totalChapters, "chapter"))} ·{" "}
                              {t(countLabel(course.totalLessons ?? 0, "lesson"))}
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
                          <span className="inline-flex items-center gap-1 font-medium text-[#14265B] dark:text-slate-200">
                            <Wallet className="h-3.5 w-3.5 text-[#EF863E]" />
                            {t(courseFee(course))}
                          </span>
                          {seatsText(course) && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" />
                              {t(seatsText(course))}
                            </span>
                          )}
                          {course.deadline && !joinBlock(course) && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {t("Join by")}{" "}{formatDate(course.deadline)}
                            </span>
                          )}
                        </div>
                      </CardContent>
                      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] dark:border-slate-800 pt-3">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => setDetailsId(course.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t("Details")}</span>
                        </SecondaryButton>

                        {mainButton(course)}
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
          onOpenChange={(open) => !open && setDetailsId(null)}
        >
          <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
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
                    {formatLevel(detailsCourse.level) && (
                      <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                        {t(formatLevel(detailsCourse.level))}
                      </span>
                    )}
                    {(detailsCourse.duration || detailsCourse.learningHours) && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                        <Clock className="h-3.5 w-3.5" />
                        {detailsCourse.duration || t("{0} hours", detailsCourse.learningHours)}
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {t(formatCourseMode(detailsCourse.mode))}
                    </span>
                    {detailsCourse.instructor && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] px-3 py-1 text-xs font-medium text-[#475569] dark:border-slate-700 dark:text-slate-300">
                        <Users className="h-3.5 w-3.5" />
                        {formatPersonName(detailsCourse.instructor)}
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
                        {t("Who this course is for")}
                      </h4>
                      <p className="text-sm text-[#475569] dark:text-slate-300">
                        {detailsCourse.targetAudience}
                      </p>
                    </div>
                  )}
                  <DetailList
                    title={t("What you will learn")}
                    items={detailsCourse.learningObjectives}
                  />
                  {detailsCourse.skills && detailsCourse.skills.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        {t("Skills you will gain")}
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
                  <DetailList title={t("What you should know first")} items={detailsCourse.prerequisites} />
                  <DetailList
                    title={t("Courses to finish first")}
                    items={detailsCourse.requiredCourses?.map((c) =>
                      c.done ? `${c.title} (finished)` : c.title
                    )}
                  />

                  <CourseReviewList key={detailsCourse.id} courseId={detailsCourse.id} />

                  {/* Course Curriculum */}
                  <div className="rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-base font-bold text-[#14265B] dark:text-slate-100">
                        {t("Lessons in this course")}
                      </h4>
                      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                        {[
                          countLabel(
                            detailsCourse.totalChapters ?? detailsCourse.curriculum?.length ?? 0,
                            "chapter"
                          ),
                          countLabel(detailsCourse.totalLessons ?? 0, "lesson"),
                          detailsCourse.totalQuizzes
                            ? countLabel(detailsCourse.totalQuizzes, "quiz", "quizzes")
                            : "",
                          detailsCourse.totalAssignments
                            ? countLabel(detailsCourse.totalAssignments, "assignment")
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>

                    {detailsCourse.curriculum && detailsCourse.curriculum.length > 0 ? (
                      <div className="space-y-4">
                        {detailsCourse.curriculum.map((mod, idx) => {
                          const hasModulePrefix = /^(module|chapter)\s+\d+/i.test(mod.title);
                          const heading = hasModulePrefix
                            ? mod.title
                            : `Chapter ${idx + 1}: ${mod.title}`;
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
                                          : t("Lesson {0}: {1}", lIdx + 1, lesson.title)}
                                      </span>
                                      <span className="text-xs text-[#64748B] dark:text-slate-400">
                                        {t(lessonKind(lesson.type))}
                                        {lesson.durationMinutes
                                          ? t(" · {0} min", lesson.durationMinutes)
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
                                        {t("Quiz ·")}{" "}{quiz.questionCount}{" "}{quiz.questionCount === 1 ? t("question") : t("questions")}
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
                                        {t("Assignment ·")}{" "}{asg.maxScore}{" "}{t("marks")}
                                      </span>
                                    </div>
                                  </li>
                                ))}
                                {mod.lessons.length === 0 &&
                                  mod.quizzes.length === 0 &&
                                  mod.assignments.length === 0 && (
                                    <li className="text-xs italic text-[#64748B] dark:text-slate-400">
                                      {t("No lessons here yet.")}
                                    </li>
                                  )}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[#64748B] dark:text-slate-400">
                        {t("The lessons are not ready yet.")}
                      </p>
                    )}
                  </div>
                  {detailsCourse.benefits.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                        {t("What you get")}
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
                        {t("Who can apply")}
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
                        {t("What you need")}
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
                      onClick={() => setDetailsId(null)}
                    >
                      {t("Close")}
                    </SecondaryButton>
                    {mainButton(detailsCourse)}
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
        {confirmationDialog}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
