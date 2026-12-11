"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, MapPin, UserCheck } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function ParticipantProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { activities, programs, users } = state.db;
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="My Programs">
        {scope.enrollments.length === 0 ? (
          <EmptyState
            title="No active program enrollments"
            description="Once an accepted application is enrolled into a cohort, it will appear here."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {scope.enrollments.map((enrollment) => {
              const cohort = scope.cohorts.find(
                (c) => c.id === enrollment.cohortId
              );
              const activity = activities.find(
                (a) => a.id === cohort?.activityId
              );
              const program = programs.find((p) => p.id === activity?.programId);
              const mentors = (cohort?.mentorIds ?? [])
                .map((id) => users.find((u) => u.id === id))
                .filter(Boolean);

              return (
                <Card
                  key={enrollment.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wider text-[#D9702A] uppercase">
                        {program?.name ?? "Songa Program"}
                      </span>
                      <StatusBadge status={enrollment.status} />
                    </div>
                    <CardTitle className="text-xl">
                      {activity?.name ?? "Cohort Activity"}
                    </CardTitle>
                    <p className="text-xs font-bold text-[#14265B]">
                      {cohort?.name}
                    </p>
                  </CardHeader>

                  <CardContent className="space-y-4 text-sm">
                    <p className="text-[#64748B]">
                      {program?.description ?? activity?.description}
                    </p>

                    <div className="space-y-1.5 text-xs text-[#64748B]">
                      {cohort && (
                        <>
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
                        </>
                      )}
                      <p className="flex items-center gap-2">
                        <UserCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                        <span>
                          Assigned Trainer(s):{" "}
                          <strong className="text-[#14265B]">
                            {mentors
                              .map((m) => `${m!.firstName} ${m!.lastName}`)
                              .join(", ") || "Songa Mentor"}
                          </strong>
                        </span>
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-xs font-bold text-[#14265B]">
                        <span>Cohort Progress</span>
                        <span className="tabular-nums">
                          {enrollment.progressPercent}%
                        </span>
                      </div>
                      <Progress value={enrollment.progressPercent} />
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <SecondaryButton size="sm" asChild>
                        <Link href="/participant/schedule">View Schedule</Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/participant/resources">
                          Learning Resources
                        </Link>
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
