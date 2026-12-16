"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Layers,
  PlayCircle,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
  type StudentEnrolledCourse,
} from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";

type CourseTab = "all" | "in_progress" | "not_started" | "completed";

function classifyCourseStatus(
  course: StudentEnrolledCourse
): "completed" | "in_progress" | "not_started" {
  if (
    course.enrollmentStatus === "completed" ||
    (course.totalLessons > 0 && course.completedLessons >= course.totalLessons) ||
    course.progressPercent >= 100
  ) {
    return "completed";
  }
  if (course.completedLessons > 0 || course.progressPercent > 0) {
    return "in_progress";
  }
  return "not_started";
}

function MyCoursesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-7 w-12" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-40 w-full rounded-none" />
            <CardContent className="space-y-3 pt-4">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-2.5 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function ApplicantMyCoursesPage() {
  const { data, loading } = useStudentWorkspace();
  const [activeTab, setActiveTab] = React.useState<CourseTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  const courses = data?.enrolledCourses ?? [];

  const counts = React.useMemo(() => {
    let inProgress = 0;
    let notStarted = 0;
    let completed = 0;
    let lessonsCompleted = 0;
    let totalMinutes = 0;

    for (const c of courses) {
      const st = classifyCourseStatus(c);
      if (st === "completed") completed += 1;
      else if (st === "in_progress") inProgress += 1;
      else notStarted += 1;
      lessonsCompleted += c.completedLessons;
      totalMinutes += c.completedMinutes ?? 0;
    }

    const learningHours = Math.round((totalMinutes / 60) * 10) / 10;

    return {
      total: courses.length,
      inProgress,
      notStarted,
      completed,
      lessonsCompleted,
      learningHours,
    };
  }, [courses]);

  const spotlightCourse = React.useMemo(() => {
    const inProg = courses.find((c) => classifyCourseStatus(c) === "in_progress");
    if (inProg) return inProg;
    const notStarted = courses.find((c) => classifyCourseStatus(c) === "not_started");
    if (notStarted) return notStarted;
    return courses[0] ?? null;
  }, [courses]);

  const filteredCourses = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (activeTab === "all") return true;
        return classifyCourseStatus(c) === activeTab;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.cohortName.toLowerCase().includes(q) ||
          c.programName.toLowerCase().includes(q) ||
          c.activityName.toLowerCase().includes(q) ||
          c.mentors.some((m) => m.name.toLowerCase().includes(q))
        );
      });
  }, [courses, activeTab, searchQuery]);

  const kpiCards = [
    {
      label: "Total Enrolled",
      value: counts.total,
      icon: GraduationCap,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "In Progress",
      value: counts.inProgress,
      icon: PlayCircle,
      accent: "text-[#EF863E]",
    },
    {
      label: "Not Started",
      value: counts.notStarted,
      icon: BookOpen,
      accent: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Completed",
      value: counts.completed,
      icon: CheckCircle2,
      accent: "text-emerald-700 dark:text-emerald-400",
    },
    {
      label: "Lessons Done",
      value: counts.lessonsCompleted,
      icon: Layers,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "Learning Hours",
      value: `${counts.learningHours}h`,
      icon: Clock,
      accent: "text-[#EF863E]",
    },
  ];

  const tabs: Array<{ id: CourseTab; label: string; count: number }> = [
    { id: "all", label: "All Courses", count: counts.total },
    { id: "in_progress", label: "In Progress", count: counts.inProgress },
    { id: "not_started", label: "Not Started", count: counts.notStarted },
    { id: "completed", label: "Completed", count: counts.completed },
  ];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Courses">
        {loading && !data ? (
          <MyCoursesSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
                  My Learning Courses
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Manage your enrolled courses, track your lesson progress, and jump right back into your classroom.
                </p>
              </div>
              <SecondaryButton size="sm" asChild>
                <Link href="/applicant/courses" className="gap-1.5">
                  <Compass className="h-4 w-4 text-[#EF863E]" />
                  <span>Explore More Courses</span>
                </Link>
              </SecondaryButton>
            </div>

            {/* 6 Counting-Number KPI Cards */}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
              {kpiCards.map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <Card
                    key={kpi.label}
                    className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <CardContent className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                          {kpi.label}
                        </span>
                        <Icon className="h-4 w-4 text-[#EF863E]" />
                      </div>
                      <p className={cn("text-2xl font-bold", kpi.accent)}>
                        {kpi.value}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Overall Progress Bar (Live) */}
            {courses.length > 0 && (
              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                      Overall Progress
                    </span>
                    <span className="text-sm font-bold text-[#14265B] dark:text-[#EF863E]">
                      {data?.stats?.averageProgressPercent ?? 0}%
                    </span>
                  </div>
                  <Progress
                    value={Math.min(100, data?.stats?.averageProgressPercent ?? 0)}
                    className="h-2.5"
                  />
                </CardContent>
              </Card>
            )}

            {/* Continue Learning Spotlight */}
            {spotlightCourse && (
              <div className="rounded-xl bg-[#14265B] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[#EF863E]" />
                    Continue Learning
                  </div>
                  <h3 className="font-serif text-lg sm:text-xl font-bold">
                    {spotlightCourse.cohortName}
                  </h3>
                  <p className="text-xs text-slate-200">
                    {spotlightCourse.nextLessonTitle
                      ? `Next Lesson: ${spotlightCourse.nextLessonTitle}`
                      : `${spotlightCourse.programName} · ${spotlightCourse.activityName}`}
                  </p>
                  <div className="pt-1 max-w-md space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-200">
                      <span>
                        {spotlightCourse.completedLessons} of{" "}
                        {spotlightCourse.totalLessons} lessons completed
                      </span>
                      <span className="font-bold text-[#EF863E]">
                        {spotlightCourse.progressPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full bg-[#EF863E] transition-all"
                        style={{
                          width: `${Math.min(100, spotlightCourse.progressPercent)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  <PrimaryButton size="sm" asChild>
                    <Link
                      href={
                        spotlightCourse.nextLessonId
                          ? `/applicant/my-courses/${spotlightCourse.cohortId}?lesson=${encodeURIComponent(spotlightCourse.nextLessonId)}`
                          : `/applicant/my-courses/${spotlightCourse.cohortId}`
                      }
                      className="gap-1.5"
                    >
                      <PlayCircle className="h-4 w-4" />
                      <span>
                        {classifyCourseStatus(spotlightCourse) === "not_started"
                          ? "Start Course"
                          : "Continue Learning"}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </PrimaryButton>
                </div>
              </div>
            )}

            {/* Empty State when not enrolled in anything */}
            {courses.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] dark:bg-slate-800 text-[#14265B] dark:text-slate-100">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    No enrolled courses yet
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
                    Apply to any open course from Songa Leadership Academy or
                    Songa Girls Initiative. Once accepted and enrolled, your
                    interactive classroom will appear here.
                  </p>
                  <div className="mt-4">
                    <PrimaryButton size="sm" asChild>
                      <Link href="/applicant/courses" className="gap-1.5">
                        <Compass className="h-4 w-4" />
                        <span>Browse Courses</span>
                      </Link>
                    </PrimaryButton>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Filter Tabs & Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {tabs.map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                            active
                              ? "bg-[#14265B] text-white"
                              : "bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 text-[#14265B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          )}
                        >
                          <span>{tab.label}</span>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[10px]",
                              active
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            )}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search my courses..."
                      className="pl-9 h-9 text-xs bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Course Cards Grid */}
                {filteredCourses.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
                      No courses match this filter.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {filteredCourses.map((course) => {
                      const status = classifyCourseStatus(course);
                      const isCompleted = status === "completed";
                      const classroomHref = course.nextLessonId
                        ? `/applicant/my-courses/${course.cohortId}?lesson=${encodeURIComponent(course.nextLessonId)}`
                        : `/applicant/my-courses/${course.cohortId}`;

                      return (
                        <Card
                          key={course.enrollmentId}
                          className="overflow-hidden flex flex-col justify-between border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900"
                        >
                          <div>
                            <div className="h-40 relative">
                              <CoverFlyerBanner
                                src={course.coverImage || DEFAULT_COVER_FLYER}
                                alt={course.cohortName}
                              />
                              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                                <Badge variant="orange" className="text-[10px]">
                                  {course.programShortName || course.programName}
                                </Badge>
                              </div>
                              <div className="absolute top-3 right-3">
                                <Badge
                                  className={cn(
                                    "text-[10px] text-white",
                                    isCompleted
                                      ? "bg-emerald-700"
                                      : status === "in_progress"
                                      ? "bg-[#EF863E]"
                                      : "bg-slate-700"
                                  )}
                                >
                                  {isCompleted
                                    ? "Completed"
                                    : status === "in_progress"
                                    ? "In Progress"
                                    : "Not Started"}
                                </Badge>
                              </div>
                            </div>

                            <CardContent className="p-4 space-y-3">
                              <div>
                                <h3 className="font-serif text-base font-bold text-[#14265B] dark:text-slate-100 line-clamp-1">
                                  {course.cohortName}
                                </h3>
                                <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-1">
                                  {course.activityName}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B] dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                                  {course.totalChapters ?? 0} chapters
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <BookOpen className="h-3.5 w-3.5" />
                                  {course.completedLessons}/{course.totalLessons}{" "}
                                  lessons
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5" />
                                  Enrolled {formatDate(course.enrolledAt)}
                                </span>
                              </div>

                              {course.mentors.length > 0 && (
                                <p className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                                  <UserCheck className="h-3.5 w-3.5 text-[#EF863E] shrink-0" />
                                  <span className="truncate">
                                    Instructor:{" "}
                                    <strong className="text-[#14265B] dark:text-slate-200">
                                      {course.mentors.map((m) => m.name).join(", ")}
                                    </strong>
                                  </span>
                                </p>
                              )}

                              <div className="space-y-1 pt-1">
                                <div className="flex items-center justify-between text-xs font-bold text-[#14265B] dark:text-slate-100">
                                  <span className="inline-flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Progress
                                  </span>
                                  <span>{course.progressPercent}%</span>
                                </div>
                                <Progress value={course.progressPercent} />
                              </div>

                              {!isCompleted && course.nextLessonTitle && (
                                <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                                  Next:{" "}
                                  <span className="font-medium text-[#14265B] dark:text-slate-200">
                                    {course.nextLessonTitle}
                                  </span>
                                </p>
                              )}
                            </CardContent>
                          </div>

                          <CardFooter className="border-t border-[#E5E7EB] dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-2">
                            {isCompleted && course.certificateId ? (
                              <SecondaryButton size="sm" asChild>
                                <Link
                                  href="/applicant/certificates"
                                  className="gap-1.5 text-xs"
                                >
                                  <Award className="h-3.5 w-3.5 text-[#EF863E]" />
                                  <span>View Certificate</span>
                                </Link>
                              </SecondaryButton>
                            ) : (
                              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                                {course.totalMinutes
                                  ? `${Math.round((course.totalMinutes / 60) * 10) / 10}h total`
                                  : "Self-paced"}
                              </span>
                            )}
                            <PrimaryButton size="sm" asChild>
                              <Link href={classroomHref} className="gap-1.5 text-xs">
                                <span>
                                  {isCompleted
                                    ? "Review Course"
                                    : status === "not_started"
                                    ? "Start Course"
                                    : "Continue Learning"}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </PrimaryButton>
                          </CardFooter>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
