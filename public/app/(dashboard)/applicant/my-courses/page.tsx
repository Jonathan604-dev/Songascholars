"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  GraduationCap,
  MapPin,
  UserCheck,
} from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentWorkspace } from "@/features/student/useStudentWorkspace";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantMyCoursesPage() {
  const { data, loading } = useStudentWorkspace();
  const courses = data?.enrolledCourses ?? [];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Courses">
        {loading && !data ? (
          <div className="grid gap-6 md:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="space-y-3 pt-6">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-6 w-64" />
                  <Skeleton className="h-3 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] text-[#14265B]">
                <GraduationCap className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-[#14265B]">
                No enrolled courses yet
              </h3>
              <p className="mt-1 max-w-md text-sm text-[#64748B]">
                Apply to any open course from Songa Leadership Academy or Songa
                Girls Initiative. Once accepted and enrolled, your interactive
                classroom will appear here.
              </p>
              <div className="mt-4">
                <PrimaryButton size="sm" asChild>
                  <Link href="/applicant/courses">
                    <Compass className="h-4 w-4" />
                    <span>Browse Courses</span>
                  </Link>
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {courses.map((course) => (
              <Card
                key={course.enrollmentId}
                className="flex flex-col justify-between border-t-4 border-t-[#14265B]"
              >
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="orange">{course.programName}</Badge>
                    <StatusBadge status={course.enrollmentStatus} />
                  </div>
                  <CardTitle className="font-serif text-xl text-[#14265B]">
                    {course.cohortName}
                  </CardTitle>
                  <p className="text-xs font-semibold text-[#64748B]">
                    {course.activityName}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {course.activityDescription && (
                    <p className="line-clamp-2 text-sm text-[#475569]">
                      {course.activityDescription}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(course.startDate)} – {formatDate(course.endDate)}
                    </span>
                    {course.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {course.location}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" />
                      {course.completedLessons}/{course.totalLessons} lessons
                    </span>
                  </div>

                  {course.mentors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <UserCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                      <span>
                        Mentors:{" "}
                        <strong className="text-[#14265B]">
                          {course.mentors.map((m) => m.name).join(", ")}
                        </strong>
                      </span>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-bold text-[#14265B]">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                        Overall Progress
                      </span>
                      <span>{course.progressPercent}%</span>
                    </div>
                    <Progress value={course.progressPercent} />
                  </div>
                </CardContent>
                <CardFooter className="border-t border-[#E5E7EB] pt-3 flex justify-end">
                  <PrimaryButton size="sm" asChild>
                    <Link href={`/applicant/my-courses/${course.cohortId}`}>
                      <span>Open Classroom</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </PrimaryButton>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
