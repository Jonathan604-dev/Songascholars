"use client";

import Link from "next/link";
import { Award, BookOpen, ClipboardList, Compass, GraduationCap } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseStepsCard } from "@/features/student/CourseStepsCard";
import {
  courseStage,
  isCourseFinished,
  sortCourses,
  waitingApplications,
} from "@/features/student/learner-data";
import { NextForYou } from "@/features/student/MyCourseCard";
import { LearningPathsSection, StartingTestCards } from "@/features/student/StudentGuidance";
import {
  useStudentWorkspace,
  type StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { useLanguage } from "@/lib/i18n/useLanguage";

function LearningPathSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

function LearningPathContent({
  data,
  reload,
}: {
  data: StudentWorkspaceData;
  reload: (force?: boolean) => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const courses = sortCourses(data.enrolledCourses);
  const waiting = waitingApplications(data);
  const tasksLeft = courses
    .filter((c) => courseStage(c) !== "ended")
    .reduce((sum, c) => sum + (c.openQuizzes ?? 0) + (c.openAssignments ?? 0), 0);
  const { stats } = data;
  const lessonsPercent =
    stats.totalLessonsCount > 0
      ? Math.round((stats.completedLessonsCount / stats.totalLessonsCount) * 100)
      : 0;

  const kpiCards = [
    {
      label: "Courses finished",
      value: `${courses.filter(isCourseFinished).length} of ${courses.length}`,
      icon: GraduationCap,
    },
    {
      label: "Lessons done",
      value: `${stats.completedLessonsCount} of ${stats.totalLessonsCount}`,
      icon: BookOpen,
    },
    { label: "Tasks left", value: tasksLeft, icon: ClipboardList },
    { label: "Certificates", value: stats.certificatesCount, icon: Award },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#64748B] dark:text-slate-400">
          {t("See what you have done and what to do next, step by step.")}
        </p>
        <SecondaryButton size="sm" asChild>
          <Link href="/applicant/courses">
            <Compass className="h-4 w-4 text-[#EF863E]" />
            <span>{t("Browse Courses")}</span>
          </Link>
        </SecondaryButton>
      </div>

      {courses.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpiCards.map(({ label, value, icon: Icon }) => (
              <Card key={label}>
                <CardContent className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      {t(label)}
                    </span>
                    <Icon className="h-4 w-4 text-[#EF863E]" />
                  </div>
                  <p className="text-2xl font-bold text-[#14265B] dark:text-slate-100">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex justify-between text-sm font-bold text-[#14265B] dark:text-slate-100">
                <span>{t("All my lessons")}</span>
                <span>{lessonsPercent}%</span>
              </div>
              <Progress value={lessonsPercent} aria-label={t("All my lessons")} />
            </CardContent>
          </Card>
        </>
      )}

      <NextForYou courses={courses} />
      <StartingTestCards data={data} reload={reload} />
      <LearningPathsSection data={data} reload={reload} />

      {courses.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
            {t("My courses, step by step")}
          </h2>
          {courses.map((course, i) => (
            <CourseStepsCard
              key={course.enrollmentId}
              course={course}
              data={data}
              startOpen={i === 0}
            />
          ))}
        </section>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center py-14 text-center">
            <GraduationCap className="mb-3 h-10 w-10 text-[#94A3B8]" />
            <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
              {waiting.length > 0 ? t("You have applied for a course") : t("Start with your first course")}
            </h2>
            <p className="mb-4 mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
              {waiting.length > 0
                ? t("When you get a place, all the lessons will show here step by step.")
                : t("When you join a course, all its lessons show here step by step.")}
            </p>
            <PrimaryButton size="sm" asChild>
              <Link href={waiting.length > 0 ? "/applicant/applications" : "/applicant/courses"}>
                {waiting.length > 0 ? t("See my applications") : t("Browse Courses")}
              </Link>
            </PrimaryButton>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ApplicantLearningPathPage() {
  const { t } = useLanguage();
  const { data, loading, error, reload } = useStudentWorkspace();

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Learning Path")}>
        {loading && !data ? (
          <LearningPathSkeleton />
        ) : !data ? (
          <ErrorState
            title={t("Could not load your learning path")}
            message={t(error ?? "Check your internet and try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <LearningPathContent data={data} reload={reload} />
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
