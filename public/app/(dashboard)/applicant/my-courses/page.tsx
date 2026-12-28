"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Layers,
  PlayCircle,
  Search,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { applicationAction, applicationHref } from "@/features/student/course-application";
import { messageFor } from "@/features/student/GettingStarted";
import {
  courseStage,
  formatLearningTime,
  isUpcomingClass,
  sortCourses,
  waitingApplications,
  type CourseStage,
} from "@/features/student/learner-data";
import { ReviewCourseButton } from "@/features/community/CourseReviewParts";
import { useMyCommunity } from "@/features/community/useMyCommunity";
import { LessonSearch } from "@/features/student/LessonSearch";
import { MyCourseCard, NextForYou } from "@/features/student/MyCourseCard";
import {
  useStudentWorkspace,
  type StudentEnrolledCourse,
} from "@/features/student/useStudentWorkspace";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

type CourseTab = "all" | CourseStage;

const TAB_LABELS: Record<CourseStage, string> = {
  in_progress: "In progress",
  not_started: "Not started",
  soon: "Coming soon",
  finished: "Finished",
  ended: "Time is over",
};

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
  const { t } = useLanguage();
  const { data, loading, error, reload } = useStudentWorkspace();
  const community = useMyCommunity();
  const [activeTab, setActiveTab] = React.useState<CourseTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  const courses = React.useMemo(
    () => sortCourses(data?.enrolledCourses ?? []),
    [data?.enrolledCourses]
  );
  const waiting = React.useMemo(() => (data ? waitingApplications(data) : []), [data]);
  const nextClassOf = (cohortId: string) =>
    (data?.sessions ?? []).find((s) => s.cohortId === cohortId && isUpcomingClass(s));

  const reviewButton = (course: StudentEnrolledCourse) => {
    // The server accepts a review once the course is really finished, also marked by the teacher.
    const done = course.enrollmentStatus === "completed" || course.certificateStatus === "issued";
    const { courseId } = course;
    if (!done || !courseId || !community.data?.reviewsOn) return null;
    return (
      <ReviewCourseButton
        courseId={courseId}
        courseName={course.cohortName}
        given={community.data.reviews.find((r) => r.courseId === courseId)}
        onSaved={() => community.reload()}
      />
    );
  };

  const countOf = (stage: CourseStage) => courses.filter((c) => courseStage(c) === stage).length;
  const lessonsDone = courses.reduce((sum, c) => sum + c.completedLessons, 0);

  const q = searchQuery.trim().toLowerCase();
  const shownCourses = courses.filter(
    (c) =>
      (activeTab === "all" || courseStage(c) === activeTab) &&
      [c.cohortName, c.programName, ...c.mentors.map((m) => m.name)].some((text) =>
        text.toLowerCase().includes(q)
      )
  );

  const kpiCards = [
    {
      label: "My Courses",
      value: courses.length,
      icon: GraduationCap,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "In Progress",
      value: countOf("in_progress"),
      icon: PlayCircle,
      accent: "text-[#EF863E]",
    },
    {
      label: "Not Started",
      value: countOf("not_started") + countOf("soon"),
      icon: BookOpen,
      accent: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Finished",
      value: countOf("finished"),
      icon: CheckCircle2,
      accent: "text-emerald-700 dark:text-emerald-400",
    },
    {
      label: "Lessons Done",
      value: lessonsDone,
      icon: Layers,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "Learning Time",
      value: formatLearningTime(data?.stats.learningMinutes ?? 0),
      icon: Clock,
      accent: "text-[#EF863E]",
    },
  ];

  const tabs: Array<{ id: CourseTab; label: string; count: number }> = [
    { id: "all", label: "All", count: courses.length },
    ...(Object.keys(TAB_LABELS) as CourseStage[])
      .map((id) => ({ id, label: TAB_LABELS[id], count: countOf(id) }))
      // Keep the chosen tab when a live update empties it.
      .filter((tab) => tab.count > 0 || tab.id === activeTab),
  ];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("My Courses")}>
        {loading && !data ? (
          <MyCoursesSkeleton />
        ) : !data ? (
          <ErrorState
            title={t("Could not load your courses")}
            message={t(error ?? "Check your internet and try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <div className="space-y-6">
            {/* Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                {t("Open a course to go on with your lessons.")}
              </p>
              <SecondaryButton size="sm" asChild>
                <Link href="/applicant/courses" className="gap-1.5">
                  <Compass className="h-4 w-4 text-[#EF863E]" />
                  <span>{t("Browse Courses")}</span>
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
                      <div className="flex items-center justify-between gap-2 *:last:shrink-0">
                        <span className="text-[11px] font-semibold sm:uppercase sm:tracking-wide text-[#64748B] dark:text-slate-400">
                          {t(kpi.label)}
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

            {/* Overall Progress Bar */}
            {courses.length > 0 && (
              <Card className="border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#14265B] dark:text-slate-100">
                      {t("Overall Progress")}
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

            <NextForYou courses={courses} />

            {data.materials.length > 0 && <LessonSearch data={data} />}

            {waiting.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                  {t("Courses I applied for")}
                </h2>
                {waiting.map((application) => (
                  <Card key={application.id}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1 basis-60 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[#14265B] dark:text-slate-100">
                            {application.opportunityTitle}
                          </p>
                          <StatusBadge status={application.status} />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-slate-400">
                          {t(messageFor(application))}
                        </p>
                      </div>
                      <SecondaryButton size="sm" asChild>
                        <Link href={applicationHref(application)}>
                          {t(applicationAction(application))}
                        </Link>
                      </SecondaryButton>
                    </CardContent>
                  </Card>
                ))}
              </section>
            )}

            {/* Empty State when not enrolled in anything */}
            {courses.length === 0 ? waiting.length === 0 && (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] dark:bg-slate-800 text-[#14265B] dark:text-slate-100">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    {t("You have no course yet")}
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
                    {t("Choose a course and apply. When you get a place, it will show here.")}
                  </p>
                  <div className="mt-4">
                    <PrimaryButton size="sm" asChild>
                      <Link href="/applicant/courses" className="gap-1.5">
                        <Compass className="h-4 w-4" />
                        <span>{t("Browse Courses")}</span>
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
                          aria-pressed={active}
                          onClick={() => setActiveTab(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                            active
                              ? "bg-[#14265B] text-white"
                              : "bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 text-[#14265B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          )}
                        >
                          <span>{t(tab.label)}</span>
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
                      aria-label={t("Search my courses")}
                      placeholder={t("Search my courses...")}
                      className="pl-9 h-9 text-xs bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Course Cards Grid */}
                {shownCourses.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-[#64748B] dark:text-slate-400">
                      {t("No course matches.")}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {shownCourses.map((course) => (
                      <MyCourseCard
                        key={course.enrollmentId}
                        course={course}
                        nextClass={nextClassOf(course.cohortId)}
                        review={reviewButton(course)}
                        onLeft={() => reload(true)}
                      />
                    ))}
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
