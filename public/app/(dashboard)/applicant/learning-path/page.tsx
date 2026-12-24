"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  GraduationCap,
  Route as RouteIcon,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { LearningPathsSection, StartingTestCards } from "@/features/student/StudentGuidance";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";

export default function ApplicantLearningPathPage() {
  const { data, loading, reload } = useStudentWorkspace();
  const enrolledCourses = data?.enrolledCourses ?? [];
  const materials = data?.materials ?? [];
  const overallProgress = data?.stats.averageProgressPercent ?? 0;

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference -
    (Math.min(100, Math.max(0, overallProgress)) / 100) * circumference;

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Learning Path">
        {loading && !data ? (
          <div className="space-y-6">
            <Skeleton className="h-44 w-full rounded-[12px]" />
            <Skeleton className="h-64 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Overall Progress Summary */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardContent className="flex flex-col items-center justify-between gap-6 p-6 md:flex-row">
                <div className="flex flex-col items-center gap-5 sm:flex-row">
                  <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
                    <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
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
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-serif text-2xl font-bold text-[#14265B]">
                        {overallProgress}%
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B]">
                        Overall
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1 text-center sm:text-left">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C26227]">
                      <RouteIcon className="h-3.5 w-3.5" />
                      <span>Your Songa Learning Journey</span>
                    </p>
                    <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                      {data?.stats.completedLessonsCount ?? 0} of{" "}
                      {data?.stats.totalLessonsCount ?? 0} Lessons Completed
                    </h2>
                    <p className="text-sm text-[#64748B]">
                      Across {enrolledCourses.length} enrolled course
                      {enrolledCourses.length === 1 ? "" : "s"} ·{" "}
                      {data?.stats.certificatesCount ?? 0} certificate
                      {(data?.stats.certificatesCount ?? 0) === 1 ? "" : "s"}{" "}
                      earned
                    </p>
                  </div>
                </div>

                <PrimaryButton size="sm" asChild>
                  <Link href="/applicant/courses">
                    <Compass className="h-4 w-4" />
                    <span>Explore More Courses</span>
                  </Link>
                </PrimaryButton>
              </CardContent>
            </Card>

            <StartingTestCards data={data} reload={reload} />
            <LearningPathsSection data={data} reload={reload} />

            {/* Step-by-Step Course Milestones */}
            {enrolledCourses.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                  <GraduationCap className="mb-3 h-10 w-10 text-[#94A3B8]" />
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    Your learning path starts with your first course
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B]">
                    Apply to a course in Songa Leadership Academy or Songa Girls
                    Initiative to unlock structured modules, milestones, and
                    certificates.
                  </p>
                  <div className="mt-4">
                    <PrimaryButton size="sm" asChild>
                      <Link href="/applicant/courses">
                        <span>Browse Courses</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </PrimaryButton>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5">
                {enrolledCourses.map((course, idx) => {
                  const courseLessons = materials.filter(
                    (m) => m.cohortId === course.cohortId
                  );
                  return (
                    <Card key={course.enrollmentId}>
                      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="default">Track {idx + 1}</Badge>
                            <Badge variant="orange">
                              {course.programShortName}
                            </Badge>
                          </div>
                          <CardTitle className="font-serif text-xl text-[#14265B]">
                            {course.cohortName}
                          </CardTitle>
                        </div>
                        <PrimaryButton size="sm" asChild>
                          <Link
                            href={`/applicant/my-courses/${course.cohortId}`}
                          >
                            <span>Open Classroom</span>
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </PrimaryButton>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-bold text-[#14265B]">
                            <span>
                              {course.completedLessons} / {course.totalLessons}{" "}
                              lessons completed
                            </span>
                            <span>{course.progressPercent}%</span>
                          </div>
                          <Progress value={course.progressPercent} />
                        </div>

                        {courseLessons.length === 0 ? (
                          <p className="rounded-[8px] border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                            Lessons for this cohort will appear here as soon as
                            your mentor publishes them.
                          </p>
                        ) : (
                          <ol className="space-y-2 border-l-2 border-[#E6EAF4] pl-4">
                            {courseLessons.map((lesson) => (
                              <li
                                key={lesson.id}
                                className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {lesson.completed ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                                  ) : (
                                    <Circle className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#14265B] truncate">
                                      {lesson.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B]">
                                      {lesson.moduleName} ·{" "}
                                      {lesson.type.toUpperCase()}
                                    </p>
                                  </div>
                                </div>
                                <Link
                                  href={`/applicant/my-courses/${course.cohortId}`}
                                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#C26227] hover:underline"
                                >
                                  <BookOpen className="h-3.5 w-3.5" />
                                  <span>
                                    {lesson.completed ? "Review" : "Start"}
                                  </span>
                                </Link>
                              </li>
                            ))}
                            <li className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-[#14265B]">
                              <Award className="h-4 w-4 text-[#EF863E]" />
                              <span>
                                Milestone: Earn {course.cohortName} Certificate
                              </span>
                            </li>
                          </ol>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
