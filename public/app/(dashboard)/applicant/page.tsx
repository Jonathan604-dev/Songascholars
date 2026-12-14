"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  MapPin,
  Megaphone,
  TrendingUp,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

function StudentDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-96" />
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-[12px]" />
        <Skeleton className="h-56 w-full rounded-[12px]" />
      </div>
    </div>
  );
}

export default function ApplicantDashboardPage() {
  const { user, data, loading, error } = useStudentWorkspace();

  const stats = data?.stats;
  const enrolledCourses = data?.enrolledCourses ?? [];
  const upcomingSessions = React.useMemo(
    () =>
      (data?.sessions ?? [])
        .filter((s) => s.status === "scheduled" || s.status === "rescheduled")
        .slice(0, 4),
    [data?.sessions]
  );
  const recentAnnouncements = React.useMemo(
    () => (data?.announcements ?? []).slice(0, 4),
    [data?.announcements]
  );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="E-Learning Dashboard">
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

            {/* Welcome Banner */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardContent className="flex flex-col justify-between gap-4 pt-6 md:flex-row md:items-center">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-widest text-[#C26227]">
                    Songa Scholars E-Learning
                  </p>
                  <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                    Welcome back, {user?.firstName ?? "Scholar"}
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    Continue your enrolled courses, join live training sessions,
                    complete lessons, and explore new programs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <PrimaryButton size="sm" asChild>
                    <Link href="/applicant/courses">
                      <Compass className="h-4 w-4" />
                      <span>Browse Courses</span>
                    </Link>
                  </PrimaryButton>
                  {enrolledCourses[0] ? (
                    <SecondaryButton size="sm" asChild>
                      <Link
                        href={`/applicant/my-courses/${enrolledCourses[0].cohortId}`}
                      >
                        <BookOpen className="h-4 w-4" />
                        <span>Continue Learning</span>
                      </Link>
                    </SecondaryButton>
                  ) : (
                    <SecondaryButton size="sm" asChild>
                      <Link href="/applicant/applications">
                        <span>My Applications</span>
                      </Link>
                    </SecondaryButton>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 6 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Enrolled Courses
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats?.enrolledCoursesCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats?.openCoursesCount ?? 0} open courses in catalog
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Lessons Completed
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats?.completedLessonsCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Of {stats?.totalLessonsCount ?? 0} total lessons
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Average Progress
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {stats?.averageProgressPercent ?? 0}%
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats?.attendanceRatePercent ?? 0}% attendance rate
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <TrendingUp className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Upcoming Sessions
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats?.upcomingSessionsCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Scheduled live classes
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <Calendar className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Pending Assignments
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#B45309]">
                      {stats?.pendingAssignmentsCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats?.submittedAssignmentsCount ?? 0} submitted
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FEF3C7] text-[#B45309]">
                    <ClipboardList className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Certificates Earned
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats?.certificatesCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats?.applicationsCount ?? 0} total applications
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <Award className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Continue Learning Section */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-lg text-[#14265B]">
                  Continue Learning
                </CardTitle>
                <Link
                  href="/applicant/my-courses"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#C26227] hover:underline"
                >
                  <span>View all courses</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                {enrolledCourses.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#CBD5E1] py-10 text-center">
                    <GraduationCap className="mb-2 h-8 w-8 text-[#94A3B8]" />
                    <p className="text-sm font-bold text-[#14265B]">
                      You are not enrolled in a course yet
                    </p>
                    <p className="mt-1 max-w-md text-xs text-[#64748B]">
                      Browse open courses from Songa Leadership Academy and Songa
                      Girls Initiative, submit your application, and start learning
                      once enrolled.
                    </p>
                    <div className="mt-4">
                      <PrimaryButton size="sm" asChild>
                        <Link href="/applicant/courses">
                          <Compass className="h-4 w-4" />
                          <span>Browse Courses</span>
                        </Link>
                      </PrimaryButton>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {enrolledCourses.map((course) => (
                      <div
                        key={course.enrollmentId}
                        className="flex flex-col justify-between gap-4 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant="orange">
                              {course.programShortName}
                            </Badge>
                            <StatusBadge status={course.enrollmentStatus} />
                          </div>
                          <h3 className="font-serif text-base font-bold text-[#14265B]">
                            {course.cohortName}
                          </h3>
                          <p className="text-xs text-[#64748B]">
                            {course.activityName} · {course.completedLessons}/
                            {course.totalLessons} lessons completed
                          </p>
                          <div className="space-y-1 pt-1">
                            <div className="flex items-center justify-between text-xs font-semibold text-[#14265B]">
                              <span>Course Progress</span>
                              <span>{course.progressPercent}%</span>
                            </div>
                            <Progress value={course.progressPercent} />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <PrimaryButton size="sm" asChild>
                            <Link
                              href={`/applicant/my-courses/${course.cohortId}`}
                            >
                              <span>Open Classroom</span>
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </PrimaryButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Bottom 2 Columns: Upcoming Live Sessions & Recent Announcements */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-lg text-[#14265B]">
                    Upcoming Live Sessions
                  </CardTitle>
                  <Link
                    href="/applicant/sessions"
                    className="text-xs font-bold text-[#C26227] hover:underline"
                  >
                    Full schedule
                  </Link>
                </CardHeader>
                <CardContent>
                  {upcomingSessions.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#64748B]">
                      No upcoming live sessions scheduled yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {upcomingSessions.map((ses) => (
                        <div
                          key={ses.id}
                          className="flex flex-col justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1">
                            <p className="font-serif text-sm font-bold text-[#14265B]">
                              {ses.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {formatDate(ses.date)} · {ses.startTime}–
                                {ses.endTime}
                              </span>
                              {ses.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {ses.location}
                                </span>
                              )}
                            </div>
                          </div>
                          {ses.meetingLink && (
                            <SecondaryButton size="sm" asChild>
                              <a
                                href={ses.meetingLink}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Join</span>
                              </a>
                            </SecondaryButton>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-lg text-[#14265B]">
                    Recent Announcements
                  </CardTitle>
                  <Link
                    href="/applicant/announcements"
                    className="text-xs font-bold text-[#C26227] hover:underline"
                  >
                    View all
                  </Link>
                </CardHeader>
                <CardContent>
                  {recentAnnouncements.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#64748B]">
                      No announcements published yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {recentAnnouncements.map((an) => (
                        <div
                          key={an.id}
                          className="space-y-1 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C26227]">
                              <Megaphone className="h-3.5 w-3.5" />
                              {an.cohortName || an.programName || "Songa Update"}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {formatDate(an.publishedAt)}
                            </span>
                          </div>
                          <p className="font-serif text-sm font-bold text-[#14265B]">
                            {an.title}
                          </p>
                          <p className="line-clamp-2 text-xs text-[#475569]">
                            {an.body}
                          </p>
                        </div>
                      ))}
                    </div>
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
