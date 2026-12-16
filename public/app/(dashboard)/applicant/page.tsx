"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { toast } from "sonner";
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
  type StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate } from "@/lib/utils/formatters";

function StudentDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-44 w-full rounded-[16px]" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex items-center gap-4 p-4">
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
  const router = useRouter();
  const { user, data, loading, error, reload } = useStudentWorkspace();
  const [enrollingId, setEnrollingId] = React.useState<string | null>(null);

  const enrolledCourses = data?.enrolledCourses ?? [];
  const catalogCourses = data?.catalogCourses ?? [];

  const enrolledCohortIds = React.useMemo(
    () => new Set(enrolledCourses.map((c) => c.cohortId)),
    [enrolledCourses]
  );

  const availableCatalogCourses = React.useMemo(
    () =>
      catalogCourses.filter(
        (c) => !c.cohortId || !enrolledCohortIds.has(c.cohortId)
      ),
    [catalogCourses, enrolledCohortIds]
  );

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
      router.push(`/applicant/my-courses/${res.cohortId}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start this course."
      );
    } finally {
      setEnrollingId(null);
    }
  };
  const materials = data?.materials ?? [];
  const sessions = data?.sessions ?? [];
  const attendanceRecords = data?.attendanceRecords ?? [];
  const certificates = data?.certificates ?? [];
  const announcements = data?.announcements ?? [];
  const applications = data?.applications ?? [];

  const completedCoursesCount = React.useMemo(
    () =>
      enrolledCourses.filter(
        (c) => c.enrollmentStatus === "completed" || c.progressPercent >= 100
      ).length,
    [enrolledCourses]
  );

  // Real learning hours computed from completed lessons' durations + attended sessions (2h each fallback)
  const learningHours = React.useMemo(() => {
    const lessonMinutes = materials
      .filter((m) => m.completed)
      .reduce((sum, m) => sum + (m.durationMinutes ?? 45), 0);
    const attendedSessions = attendanceRecords.filter(
      (r) => r.status === "present" || r.status === "late"
    ).length;
    const totalMinutes = lessonMinutes + attendedSessions * 120;
    return Math.round(totalMinutes / 60);
  }, [materials, attendanceRecords]);

  const overallProgress = data?.stats.averageProgressPercent ?? 0;

  const upcomingSessions = React.useMemo(
    () =>
      sessions
        .filter((s) => s.status === "scheduled" || s.status === "rescheduled")
        .slice(0, 3),
    [sessions]
  );

  // Build real Recent Activities timeline from Neon data
  const recentActivities = React.useMemo(() => {
    const items: {
      id: string;
      kind: "completed" | "started" | "certificate" | "announcement";
      title: string;
      date: string;
    }[] = [];

    for (const cert of certificates.slice(0, 2)) {
      items.push({
        id: `cert-${cert.id}`,
        kind: "certificate",
        title: `Certificate: ${cert.cohortName}`,
        date: cert.issuedAt || cert.createdAt,
      });
    }
    for (const c of enrolledCourses.slice(0, 2)) {
      items.push({
        id: `course-${c.enrollmentId}`,
        kind: c.progressPercent >= 100 ? "completed" : "started",
        title:
          c.progressPercent >= 100
            ? `You completed: ${c.cohortName}`
            : `Enrolled in: ${c.cohortName}`,
        date: c.enrolledAt,
      });
    }
    for (const app of applications.slice(0, 2)) {
      items.push({
        id: `app-${app.id}`,
        kind: "started",
        title: `Application (${(app.status || "submitted").replace(/_/g, " ")}): ${app.opportunityTitle}`,
        date: app.updatedAt,
      });
    }
    for (const an of announcements.slice(0, 2)) {
      items.push({
        id: `an-${an.id}`,
        kind: "announcement",
        title: `New announcement: ${an.title}`,
        date: an.publishedAt,
      });
    }

    return items
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .slice(0, 4);
  }, [certificates, enrolledCourses, applications, announcements]);

  // SVG Donut ring geometry
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, overallProgress)) / 100) * circumference;

  const continueHref = enrolledCourses[0]
    ? `/applicant/my-courses/${enrolledCourses[0].cohortId}`
    : "/applicant/courses";

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Dashboard">
        {loading && !data ? (
          <StudentDashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            {/* Hero Welcome Banner (Solid Deep Navy + Burnt Orange Accent — Zero Gradients) */}
            <div className="relative overflow-hidden rounded-[16px] bg-[#14265B] text-white shadow-sm">
              <div className="grid gap-6 p-6 md:grid-cols-12 md:items-center md:p-8">
                <div className="space-y-3 md:col-span-7">
                  <h2 className="font-serif text-2xl font-bold leading-tight text-white sm:text-3xl">
                    Welcome back,{" "}
                    <span className="text-[#EF863E]">
                      {user?.firstName ?? "Scholar"}!
                    </span>
                  </h2>
                  <p className="max-w-lg text-sm text-white/85 sm:text-base">
                    Continue learning, build your skills, and achieve your goals.
                  </p>
                  <div className="pt-1">
                    <Link
                      href={continueHref}
                      className="inline-flex items-center gap-2 rounded-full bg-[#EF863E] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#D9702A]"
                    >
                      <span>
                        {enrolledCourses.length > 0
                          ? "Continue My Course"
                          : "Explore Courses"}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <div className="md:col-span-5">
                  <div className="rounded-[12px] border-l-4 border-l-[#EF863E] bg-[#0E1B42] p-5">
                    <p className="font-serif text-sm italic leading-relaxed text-white">
                      &ldquo;Education is the key to a brighter future.&rdquo;
                    </p>
                    <p className="mt-2 text-xs font-semibold text-[#EF863E]">
                      — Songa Scholars Foundation
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Circular-Icon KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="border-[#E5E7EB]">
                <CardContent className="flex items-center gap-4 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14265B] text-white">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      My Enrolled Courses
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {data?.stats.enrolledCoursesCount ?? 0}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {data?.stats.openCoursesCount ?? 0} open in catalog
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex items-center gap-4 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EF863E] text-white">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      Completed Courses
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {completedCoursesCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {data?.stats.completedLessonsCount ?? 0} lessons finished
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex items-center gap-4 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14265B] text-white">
                    <Award className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      Learning Hours
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {learningHours}h
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {data?.stats.attendanceRatePercent ?? 0}% attendance rate
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E5E7EB]">
                <CardContent className="flex items-center gap-4 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EF863E] text-white">
                    <Trophy className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B]">
                      Certificates Earned
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#14265B]">
                      {data?.stats.certificatesCount ?? 0}
                    </p>
                    <p className="text-[11px] font-semibold text-[#047857]">
                      {data?.stats.applicationsCount ?? 0} applications
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Middle Row: My Learning Progress + Upcoming Sessions */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* My Learning Progress */}
              <Card className="lg:col-span-6">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#14265B]">
                      My Learning Progress
                    </h3>
                    <Link
                      href="/applicant/learning-path"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E]"
                    >
                      <span>View Details</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <div className="flex flex-col items-center gap-6 sm:flex-row">
                    {/* Circular Progress Ring */}
                    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                      <svg
                        className="h-36 w-36 -rotate-90"
                        viewBox="0 0 120 120"
                        aria-label={`Overall progress ${overallProgress}%`}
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
                          Overall Progress
                        </span>
                      </div>
                    </div>

                    {/* Track Bars */}
                    <div className="w-full flex-1 space-y-4">
                      {enrolledCourses.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B]">
                          Enroll in a course to track your live progress across
                          modules and lessons.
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
                      Upcoming Sessions
                    </h3>
                    <Link
                      href="/applicant/sessions"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E]"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {upcomingSessions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#CBD5E1] py-10 text-center">
                      <Clock className="mb-2 h-7 w-7 text-[#94A3B8]" />
                      <p className="text-sm font-semibold text-[#14265B]">
                        No upcoming sessions yet
                      </p>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Scheduled live sessions for your cohorts will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {upcomingSessions.map((ses) => {
                        const pill = formatDatePill(ses.date);
                        return (
                          <div
                            key={ses.id}
                            className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3"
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
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-[#14265B] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>Join Session</span>
                              </a>
                            ) : (
                              <Link
                                href="/applicant/sessions"
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] bg-[#14265B] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>Details</span>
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

            {/* Bottom Row: My Courses + Recent Activities */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* My Courses & Available Published Courses */}
              <Card className="lg:col-span-7">
                <CardContent className="p-5 space-y-5">
                  {enrolledCourses.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          My Courses
                        </h3>
                        <Link
                          href="/applicant/my-courses"
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
                        >
                          <span>View All</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {enrolledCourses.map((course) => {
                          const isDone =
                            course.enrollmentStatus === "completed" ||
                            course.progressPercent >= 100;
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

                                  {isDone ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#047857]">
                                      <CheckCircle2 className="h-4 w-4" />
                                      <span>Completed</span>
                                    </span>
                                  ) : (
                                    <Link
                                      href={`/applicant/my-courses/${course.cohortId}`}
                                      className="inline-flex w-full items-center justify-center rounded-full bg-[#14265B] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0E1B42]"
                                    >
                                      Continue Learning
                                    </Link>
                                  )}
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
                        Available Courses ({availableCatalogCourses.length})
                      </h3>
                      <Link
                        href="/applicant/courses"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
                      >
                        <span>Browse All</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {availableCatalogCourses.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {availableCatalogCourses.map((course) => {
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
                                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                                      {course.level || "Beginner"}
                                    </span>
                                    {(course.duration || course.learningHours) && (
                                      <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-200">
                                        {course.duration || `${course.learningHours}h`}
                                      </span>
                                    )}
                                    {typeof course.totalChapters === "number" &&
                                      course.totalChapters > 0 && (
                                        <span className="inline-flex items-center gap-0.5 font-medium">
                                          <Layers className="h-3 w-3 text-[#EF863E]" />
                                          {course.totalChapters}m · {course.totalLessons ?? 0}l
                                        </span>
                                      )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleStartStudying(course)}
                                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#14265B] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#EF863E] disabled:opacity-60"
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  <span>{isBusy ? "Starting..." : "Start Studying"}</span>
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
                          No courses available yet
                        </p>
                        <Link
                          href="/applicant/courses"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#EF863E] hover:underline"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          <span>Browse Course Catalog</span>
                        </Link>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        You are enrolled in all currently published courses.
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
                      Recent Activities
                    </h3>
                    <Link
                      href="/applicant/notifications"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#14265B] hover:text-[#EF863E]"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {recentActivities.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#64748B]">
                      Your recent learning activity and announcements will appear
                      here.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {recentActivities.map((act) => (
                        <li
                          key={act.id}
                          className="flex items-start gap-3 border-b border-[#E5E7EB] pb-3 last:border-0 last:pb-0"
                        >
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              act.kind === "completed"
                                ? "bg-[#ECFDF5] text-[#047857]"
                                : act.kind === "certificate"
                                  ? "bg-[#FFF3EB] text-[#EF863E]"
                                  : "bg-[#EFF6FF] text-[#1D4ED8]"
                            }`}
                          >
                            {act.kind === "completed" ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : act.kind === "certificate" ? (
                              <Trophy className="h-3.5 w-3.5" />
                            ) : act.kind === "announcement" ? (
                              <Info className="h-4 w-4" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#14265B] leading-snug">
                              {act.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {formatDate(act.date)}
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
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
