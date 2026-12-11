"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, MapPin, Users } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function CoordinatorProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Assigned Programs">
        {scope.programs.length === 0 ? (
          <EmptyState
            title="No assigned programs"
            description="Programs assigned to your coordinator profile will appear here."
          />
        ) : (
          <div className="space-y-8">
            {scope.programs.map((program) => {
              const progActs = scope.activities.filter(
                (a) => a.programId === program.id
              );
              const progCohorts = scope.cohorts.filter((c) =>
                progActs.some((a) => a.id === c.activityId)
              );

              return (
                <Card
                  key={program.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-2xl">{program.name}</CardTitle>
                      <StatusBadge status={program.status} />
                    </div>
                    <p className="text-sm text-[#64748B]">{program.mission}</p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Program Activities
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {progActs.map((act) => (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3 text-sm"
                          >
                            <div>
                              <p className="font-bold text-[#14265B]">
                                {act.name}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {act.description}
                              </p>
                            </div>
                            <StatusBadge
                              status={
                                act.status === "planned"
                                  ? "planned"
                                  : act.status
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Cohorts &amp; Key Dates
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {progCohorts.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-[10px] border border-[#E5E7EB] bg-white p-4 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif text-sm font-bold text-[#14265B]">
                                {c.name}
                              </span>
                              <StatusBadge status={c.status} />
                            </div>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                              {formatDate(c.startDate)} – {formatDate(c.endDate)}
                            </p>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                              {c.location}
                            </p>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                              {c.participantIds.length} / {c.capacity} enrolled
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/applications">
                          Applications
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/participants">
                          Participants
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/reports">Program Reports</Link>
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
