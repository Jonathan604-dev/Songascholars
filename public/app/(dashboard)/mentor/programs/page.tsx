"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Calendar, ClipboardCheck, MapPin, Users } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function MentorProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="My Programs & Cohorts">
        {scope.cohorts.length === 0 ? (
          <EmptyState
            title="No assigned cohorts"
            description="Cohorts assigned to you by a Program Coordinator will appear here."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {scope.cohorts.map((cohort) => {
              const activity = state.db.activities.find(
                (a) => a.id === cohort.activityId
              );
              const program = state.db.programs.find(
                (p) => p.id === activity?.programId
              );
              const cohortSessions = scope.sessions.filter(
                (s) => s.cohortId === cohort.id
              );
              const cohortLessons = scope.materials.filter(
                (m) => m.cohortId === cohort.id
              );
              const cohortAssignments = scope.assignments.filter(
                (a) => a.cohortId === cohort.id
              );

              return (
                <Card
                  key={cohort.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wider text-[#D9702A] uppercase">
                        {program?.name}
                      </span>
                      <StatusBadge status={cohort.status} />
                    </div>
                    <CardTitle className="text-xl">{cohort.name}</CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Activity: {activity?.name}
                    </p>
                  </CardHeader>

                  <CardContent className="space-y-4 text-sm">
                    <div className="space-y-1.5 text-xs text-[#64748B]">
                      <p className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                        <span>
                          {formatDate(cohort.startDate)} –{" "}
                          {formatDate(cohort.endDate)}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                        <span>{cohort.location}</span>
                      </p>
                      <p className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                        <span>
                          Participants: {cohort.participantIds.length} /{" "}
                          {cohort.capacity} · Sessions: {cohortSessions.length}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F6F8FC] dark:bg-slate-900 border border-[#E5EAF2] dark:border-slate-800 px-2 py-1 text-[11px] font-semibold text-[#14265B] dark:text-slate-200">
                          <BookOpen className="h-3 w-3 text-[#EF863E]" />
                          {cohortLessons.length} Lessons
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#F6F8FC] dark:bg-slate-900 border border-[#E5EAF2] dark:border-slate-800 px-2 py-1 text-[11px] font-semibold text-[#14265B] dark:text-slate-200">
                          <ClipboardCheck className="h-3 w-3 text-[#EF863E]" />
                          {cohortAssignments.length} Assignments
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <SecondaryButton size="sm" asChild>
                        <Link href="/mentor/participants">Participants</Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/mentor/assessments">Assessments</Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/mentor/attendance">Attendance</Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/mentor/materials">Materials</Link>
                      </SecondaryButton>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
