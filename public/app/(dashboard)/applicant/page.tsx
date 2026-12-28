"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Info,
  Layers,
  Play,
  PlayCircle,
  Trophy,
  Video,
} from "lucide-react";
import { joinBlock } from "@/features/student/course-application";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
} from "@/features/student/useStudentWorkspace";
import { StreakLine } from "@/features/student/StreakAndBadges";
import { useStudyTools } from "@/features/student/useStudyTools";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { WeeklyGoalCard } from "@/features/student/WeeklyGoalCard";
import { GettingStarted } from "@/features/student/GettingStarted";
import { useCourseEnrollment } from "@/features/student/useCourseEnrollment";
import {
  classroomHref,
  countLabel,
  courseToContinue,
  formatLearningTime,
  isCourseFinished,
  isUpcomingClass,
  recentActivities,
} from "@/features/student/learner-data";
import { formatDate, formatDateTime, formatPersonName } from "@/lib/utils/formatters";

function StudentDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-44 w-full rounded-[16px]" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-7 w-14" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-64 rounded-[14px] lg:col-span-6" />
        <Skeleton className="h-64 rounded-[14px] lg:col-span-6" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-64 rounded-[14px] lg:col-span-7" />
        <Skeleton className="h-64 rounded-[14px] lg:col-span-5" />
      </div>
    </div>
  );
}

function formatDatePill(dateStr: string): { month: string; day: string } {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return { month: "TBD", day: "--" };
  return {
    month: d.toLocaleString("en-US", { month: "short" }).toUpperCase(),
    day: String(d.getDate()).padStart(2, "0"),
  };
}

export default function ApplicantDashboardPage() {
  const { user, data, loading, error, reload } = useStudentWorkspace();
  const studyTools = useStudyTools();
  const { t } = useLanguage();

  const enrolledCourses = data?.enrolledCourses ?? [];
  const catalogCourses = data?.catalogCourses ?? [];

  const enrolledCohortIds = React.useMemo(
    () => new Set(enrolledCourses.map((c) => c.cohortId)),
    [enrolledCourses]
  );

  const availableCatalogCourses = React.useMemo(
    () =>
      catalogCourses.filter(
        (c) =>
          !joinBlock(c) &&
          (!c.cohortId || !enrolledCohortIds.has(c.cohortId))
      ),
    [catalogCourses, enrolledCohortIds]
  );

  const {
    startCourse: handleStartStudying,
    enrollingId,
    actionLabel,
    confirmationDialog,
  } = useCourseEnrollment(data, reload);

  const applications = data?.applications ?? [];
  const nextCourse = courseToContinue(enrolledCourses);
  const completedCoursesCount = enrolledCourses.filter(isCourseFinished).length;
  const overallProgress = data?.stats.averageProgressPercent ?? 0;
  const attendance = data?.stats.attendanceRatePercent ?? null;
  const upcomingSessions = (data?.sessions ?? [])
    .filter((s) => isUpcomingClass(s))
    .slice(0, 3);
  const nextClass = upcomingSessions[0];
  const activities = React.useMemo(() => (data ? recentActivities(data) : []), [data]);

  // SVG Donut ring geometry
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, overallProgress)) / 100) * circumference;

  const continueHref = nextCourse ? classroomHref(nextCourse) : "/applicant/courses";

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Dashboard")}>
        {loading && !data ? (
          <StudentDashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
              >
                {t(error)}
              </div>
            )}

            {/* Hero Welcome Banner (Solid Deep Navy + Burnt Orange Accent — Zero Gradients) */}
            <div className="relative overflow-hidden rounded-[16px] bg-[#14265B] text-white shadow-sm">
              <div className="grid gap-6 p-6 md:grid-cols-12 md:items-center md:p-8">
                <div className="space-y-3 md:col-span-7">
                  <h2 className="font-serif text-2xl font-bold leading-tight text-white sm:text-3xl">
                    {enrolledCourses.length > 0 ? t("Welcome back,") : t("Welcome,")}{" "}
                    <span className="text-[#EF863E]">
                      {user ? formatPersonName(user.firstName) : ""}!
                    </span>
                  </h2>
                  <p className="max-w-lg text-sm text-white/85 sm:text-base">
                    {enrolledCourses.length > 0
                      ? t("Continue learning, build your skills, and achieve your goals.")
                      : t("Choose a course, send your application, and start learning.")}
                  </p>
                  <div className="pt-1">
                    <Link
                      href={continueHref}
                      className="inline-flex items-center gap-2 rounded-full bg-[#EF863E] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#D9702A]"
                    >
                      <span>
                        {!nextCourse
                          ? t("Browse Courses")
                          : isCourseFinished(nextCourse)
                            ? t("Review My Course")
                            : nextCourse.completedLessons > 0
                              ? t("Continue My Course")
                              : t("Start My Course")}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <div className="md:col-span-5">
                  <dl className="space-y-3 rounded-[12px] border-l-4 border-l-[#EF863E] bg-[#0E1B42] p-5 text-sm">
                    {nextCourse ? (
                      <>
                        <div>
                          <dt className="text-xs font-semibold text-[#EF863E]">{t("Next lesson")}</dt>
                          <dd className="mt-0.5 font-bold text-white">
                            {nextCourse.nextLessonTitle ??
                              (nextCourse.totalLessons > 0
                                ? t("You finished all the lessons")
                                : t("Your teacher has not added lessons yet"))}
                          </dd>
                          <dd className="text-xs text-white/75">{nextCourse.cohortName}</dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold text-[#EF863E]">{t("Next live class")}</dt>
                          <dd className="mt-0.5 font-bold text-white">
                            {nextClass ? nextClass.title : t("No class planned")}
                          </dd>
                          {nextClass && (
                            <dd className="text-xs text-white/75">
                              {formatDate(nextClass.date)} · {nextClass.startTime}
                            </dd>
                          )}
                        </div>
                      </>
                    ) : (
                      <div>
                        <dt className="text-xs font-semibold text-[#EF863E]">{t("Open now")}</dt>
                        <dd className="mt-0.5 font-bold text-white">
                          {t(countLabel(data?.stats.openCoursesCount ?? 0, "course") ?? "")}{" "}{t("you can join")}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            </div>

            {data && enrolledCourses.length === 0 && (
              <GettingStarted applications={applications} />
            )}

            {enrolledCourses.length > 0 && (
            <>
            {/* 4 Circular-Icon KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <Card className="border-[#E5E7EB]">
                <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 bg-[#14265B] text-white">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      {t("My Courses")}
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {data?.stats.enrolledCoursesCount ?? 0}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {t(countLabel(data?.stats.openCoursesCount ?? 0, "more course") ?? "")}{" "}{t("to join")}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 bg-[#EF863E] text-white">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      {t("Completed Courses")}
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {completedCoursesCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {t(countLabel(data?.stats.completedLessonsCount ?? 0, "lesson") ?? "")}{" "}{t("finished")}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 bg-[#14265B] text-white">
                    <Award className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      {t("Learning Time")}
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {formatLearningTime(data?.stats.learningMinutes ?? 0)}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {attendance === null ? t("No classes yet") : t("{0}% of classes attended", attendance)}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 bg-[#EF863E] text-white">
                    <Trophy className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      {t("Certificates Earned")}
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {data?.stats.certificatesCount ?? 0}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {t(countLabel(data?.stats.applicationsCount ?? 0, "application") ?? "")}{" "}{t("sent")}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {studyTools.data && enrolledCourses.length > 0 && <StreakLine tools={studyTools.data} />}
            <WeeklyGoalCard />

            {/* Middle Row: My Learning Progress + Upcoming Sessions */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* My Learning Progress */}
              <Card className="lg:col-span-6">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#14265B]">
                      {t("My Learning Progress")}
                    </h3>
                    <Link
                      href="/applicant/learning-path"
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E]"
                    >
                      <span>{t("View Details")}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <div className="flex flex-col items-center gap-6 sm:flex-row">
                    {/* Circular Progress Ring */}
                    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                      <svg
                        className="h-36 w-36 -rotate-90"
                        viewBox="0 0 120 120"
                        aria-label={t("Overall progress {0}%", overallProgress)}
                      >
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#E6EAF4"
                          strokeWidth="12"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#14265B"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeOffset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="font-serif text-2xl font-bold text-[#14265B]">
                          {overallProgress}%
                        </span>
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {t("Overall Progress")}
                        </span>
                      </div>
                    </div>

                    {/* Track Bars */}
                    <div className="w-full flex-1 space-y-4">
                      {enrolledCourses.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B]">
                          {t("Enroll in a course to track your live progress across modules and lessons.")}
                        </div>
                      ) : (
                        enrolledCourses.slice(0, 3).map((course, idx) => (
                          <div key={course.enrollmentId} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[#14265B] truncate">
                                {course.cohortName}
                              </span>
                              <span className="font-bold text-[#14265B] tabular-nums">
                                {course.progressPercent}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E6EAF4]">
                              <div
                                className={`h-full rounded-full ${
                                  idx % 2 === 1
                                    ? "bg-[#EF863E]"
                                    : "bg-[#14265B]"
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, course.progressPercent))}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Upcoming Sessions */}
              <Card className="lg:col-span-6">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#14265B]">
                      {t("Next Live Classes")}
                    </h3>
                    <Link
                      href="/applicant/sessions"
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E]"
                    >
                      <span>{t("View All")}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {upcomingSessions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#CBD5E1] py-10 text-center">
                      <Clock className="mb-2 h-7 w-7 text-[#94A3B8]" />
                      <p className="text-sm font-semibold text-[#14265B]">
                        {t("No live class planned")}
                      </p>
                      <p className="mt-1 text-xs text-[#64748B]">
                        {t("When your teacher plans one, you will see it here.")}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {upcomingSessions.map((ses) => {
                        const pill = formatDatePill(ses.date);
                        return (
                          <div
                            key={ses.id}
                            className="flex flex-col gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[8px] bg-[#E6EAF4] text-[#14265B]">
                                <span className="text-[10px] font-bold leading-none">
                                  {pill.month}
                                </span>
                                <span className="mt-0.5 text-base font-extrabold leading-none">
                                  {pill.day}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-[#14265B]">
                                  {ses.title}
                                </p>
                                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#64748B]">
                                  <Clock className="h-3 w-3" />
                                  <span>
                                    {ses.startTime} – {ses.endTime}
                                  </span>
                                </p>
                              </div>
                            </div>

                            {ses.meetingLink ? (
                              <a
                                href={ses.meetingLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-[#14265B] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>{t("Join class")}</span>
                              </a>
                            ) : (
                              <Link
                                href="/applicant/sessions"
                                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-[#14265B] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>{t("Details")}</span>
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            </>
            )}

            {/* Bottom Row: My Courses + Recent Activities */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* My Courses & Available Published Courses */}
              <Card className="lg:col-span-7">
                <CardContent className="p-5 space-y-5">
                  {enrolledCourses.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          {t("My Courses")}
                        </h3>
                        <Link
                          href="/applicant/my-courses"
                          className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
                        >
                          <span>{t("View All")}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {enrolledCourses.slice(0, 6).map((course) => {
                          const isDone = isCourseFinished(course);
                          return (
                            <div
                              key={course.enrollmentId}
                              className="flex flex-col justify-between overflow-hidden rounded-[12px] border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900"
                            >
                              <CoverFlyerBanner
                                src={course.coverImage || DEFAULT_COVER_FLYER}
                                alt={course.cohortName}
                                size="thumb"
                                className="h-24 rounded-none"
                              />
                              <div className="flex flex-1 flex-col justify-between space-y-3 p-3">
                                <div>
                                  <p className="line-clamp-2 text-sm font-bold text-[#14265B] dark:text-slate-100">
                                    {course.cohortName}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                                    {course.programShortName}
                                  </p>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6EAF4] dark:bg-slate-800">
                                      <div
                                        className="h-full rounded-full bg-[#EF863E]"
                                        style={{
                                          width: `${Math.min(100, Math.max(0, course.progressPercent))}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="text-[11px] font-bold text-[#14265B] dark:text-slate-100">
                                      {course.progressPercent}%
                                    </span>
                                  </div>

                                  {isDone && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#047857]">
                                      <CheckCircle2 className="h-4 w-4" />
                                      <span>{t("Completed")}</span>
                                    </span>
                                  )}
                                  <Link
                                    href={classroomHref(course)}
                                    className="inline-flex min-h-10 w-full items-center justify-center rounded-full bg-[#14265B] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                                  >
                                    {isDone
                                      ? t("Review")
                                      : course.completedLessons > 0
                                        ? t("Continue")
                                        : t("Start")}
                                  </Link>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* All Published Courses Posted by Admin */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                        {t("Available Courses (")}{availableCatalogCourses.length})
                      </h3>
                      <Link
                        href="/applicant/courses"
                        className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
                      >
                        <span>{t("Browse All")}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {availableCatalogCourses.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {availableCatalogCourses.slice(0, 6).map((course) => {
                          const isBusy = enrollingId === course.id;
                          return (
                            <div
                              key={course.id}
                              className="flex flex-col justify-between overflow-hidden rounded-[12px] border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900"
                            >
                              <CoverFlyerBanner
                                src={course.coverImage || DEFAULT_COVER_FLYER}
                                alt={course.title}
                                size="thumb"
                                className="h-24 rounded-none"
                              />
                              <div className="flex flex-1 flex-col justify-between space-y-3 p-3">
                                <div className="space-y-1">
                                  <p className="line-clamp-2 text-sm font-bold text-[#14265B] dark:text-slate-100">
                                    {course.title}
                                  </p>
                                  <p className="text-[11px] font-semibold text-[#C26227]">
                                    {course.programShortName}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] text-[#64748B] dark:text-slate-400">
                                    {course.level && (
                                      <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 font-semibold capitalize text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                                        {course.level}
                                      </span>
                                    )}
                                    {(course.duration || course.learningHours) && (
                                      <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                                        {course.duration || `${course.learningHours}h`}
                                      </span>
                                    )}
                                    {(course.totalLessons ?? 0) > 0 && (
                                        <span className="inline-flex items-center gap-0.5 font-medium">
                                          <Layers className="h-3 w-3 text-[#EF863E]" />
                                          {t(countLabel(course.totalLessons ?? 0, "lesson"))}
                                        </span>
                                      )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleStartStudying(course)}
                                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#14265B] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#EF863E] disabled:opacity-60"
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  <span>{isBusy ? t("Starting...") : t(actionLabel(course))}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : enrolledCourses.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#CBD5E1] py-10 text-center">
                        <BookOpen className="mb-2 h-7 w-7 text-[#94A3B8]" />
                        <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                          {t("No courses available yet")}
                        </p>
                        <Link
                          href="/applicant/courses"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#EF863E] hover:underline"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          <span>{t("Browse Courses")}</span>
                        </Link>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        {t("You already joined every open course.")}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Recent Activities */}
              <Card className="lg:col-span-5">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#14265B]">
                      {t("Recent Activity")}
                    </h3>
                  </div>

                  {activities.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#64748B]">
                      {t("Lessons you finish and work you send will show here.")}
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {activities.map((act) => (
                        <li
                          key={act.id}
                          className="flex items-start gap-3 border-b border-[#E5E7EB] pb-3 last:border-0 last:pb-0"
                        >
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              act.kind === "done"
                                ? "bg-[#ECFDF5] text-[#047857]"
                                : act.kind === "certificate"
                                  ? "bg-[#FFF3EB] text-[#EF863E]"
                                  : "bg-[#EFF6FF] text-[#1D4ED8]"
                            }`}
                          >
                            {act.kind === "done" ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : act.kind === "certificate" ? (
                              <Trophy className="h-3.5 w-3.5" />
                            ) : act.kind === "news" ? (
                              <Info className="h-4 w-4" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#14265B] leading-snug">
                              {t(act.title)}
                            </p>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {formatDateTime(act.date)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
        {confirmationDialog}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
