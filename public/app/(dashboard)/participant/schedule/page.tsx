"use client";

import * as React from "react";
import { CalendarDays, CalendarPlus, Clock, List, MapPin } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { CalendarView } from "@/components/shared/CalendarView";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { downloadSessionIcs } from "@/lib/utils/ics";

export default function ParticipantSchedulePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { users } = state.db;
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [statusFilters, setStatusFilters] = React.useState<string[]>([]);

  const filtered = React.useMemo(
    () =>
      scope.sessions.filter(
        (s) => statusFilters.length === 0 || statusFilters.includes(s.status)
      ),
    [scope.sessions, statusFilters]
  );

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Training Schedule">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterDropdown
              label="Status"
              options={[
                { value: "scheduled", label: "Scheduled" },
                { value: "rescheduled", label: "Rescheduled" },
                { value: "completed", label: "Completed" },
                { value: "cancelled", label: "Cancelled" },
              ]}
              selected={statusFilters}
              onChange={setStatusFilters}
            />

            <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
              <Button
                type="button"
                variant={view === "list" ? "primaryDark" : "ghost"}
                size="sm"
                onClick={() => setView("list")}
              >
                <List className="h-4 w-4" />
                <span>List</span>
              </Button>
              <Button
                type="button"
                variant={view === "calendar" ? "primaryDark" : "ghost"}
                size="sm"
                onClick={() => setView("calendar")}
              >
                <CalendarDays className="h-4 w-4" />
                <span>Calendar</span>
              </Button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No sessions match your filter"
              description="Try clearing the status filter to see all cohort sessions."
            />
          ) : view === "calendar" ? (
            <CalendarView
              items={filtered.map((s) => ({
                id: s.id,
                title: s.title,
                date: s.date,
                timeLabel: s.startTime,
              }))}
              onSelectItem={(item) => {
                const session = filtered.find((s) => s.id === item.id);
                if (session) {
                  toast.info(
                    `${session.title} · ${formatDate(session.date)} ${session.startTime}–${session.endTime}`
                  );
                }
              }}
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((session) => {
                const cohort = scope.cohorts.find(
                  (c) => c.id === session.cohortId
                );
                const trainer = users.find((u) => u.id === session.trainerId);
                return (
                  <Card key={session.id}>
                    <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={session.status} />
                          <span className="text-xs font-bold text-[#64748B]">
                            {cohort?.name}
                          </span>
                        </div>
                        <h3 className="font-serif text-base font-bold text-[#14265B]">
                          {session.title}
                        </h3>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748B]">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                            {formatDate(session.date)} · {session.startTime}–
                            {session.endTime} (Kigali)
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                            {session.location || "Kigali"}
                          </span>
                          {trainer && (
                            <span>
                              Trainer: {trainer.firstName} {trainer.lastName}
                            </span>
                          )}
                        </div>
                        {session.rescheduleReason && (
                          <p className="text-xs text-[#B45309]">
                            Reschedule note: {session.rescheduleReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        <SecondaryButton
                          size="sm"
                          onClick={() => {
                            downloadSessionIcs(session, cohort?.name);
                            toast.success("Session (.ics) downloaded.");
                          }}
                        >
                          <CalendarPlus className="h-4 w-4" />
                          <span>Add to calendar</span>
                        </SecondaryButton>
                        {session.meetingLink && (
                          <Button type="button" variant="outline" size="sm" asChild>
                            <a
                              href={session.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Join Link
                            </a>
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
