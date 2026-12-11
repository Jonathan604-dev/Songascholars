"use client";

import * as React from "react";
import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  Award,
  BookOpen,
  CalendarPlus,
  ClipboardList,
  ExternalLink,
  GraduationCap,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  AnnouncementsList,
  ProgressRing,
  QuickActions,
  StatCardRow,
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { downloadSessionIcs } from "@/lib/utils/ics";

export default function ParticipantDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const nextSession = React.useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return (
      scope.sessions.find(
        (s) =>
          s.date >= todayIso &&
          (s.status === "scheduled" || s.status === "rescheduled")
      ) ?? scope.sessions[scope.sessions.length - 1]
    );
  }, [scope.sessions]);

  const nextSessionCohort = scope.cohorts.find(
    (c) => c.id === nextSession?.cohortId
  );

  const pendingAssignments = React.useMemo(() => {
    return scope.assignments.filter((asg) => {
      const sub = state.db.submissions.find(
        (s) => s.assignmentId === asg.id && s.participantId === user?.id
      );
      return !sub || sub.status === "not_started";
    });
  }, [scope.assignments, state.db.submissions, user?.id]);

  const averageProgress = React.useMemo(() => {
    if (scope.enrollments.length === 0) return 0;
    const sum = scope.enrollments.reduce(
      (acc, e) => acc + e.progressPercent,
      0
    );
    return Math.round(sum / scope.enrollments.length);
  }, [scope.enrollments]);

  const completedMaterialsCount = scope.materials.filter((m) =>
    m.completedByParticipantIds?.includes(user?.id ?? "")
  ).length;

  const daysUntilNext = nextSession
    ? differenceInCalendarDays(parseISO(nextSession.date), new Date())
    : null;

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Participant Dashboard">
        <div className="space-y-6">
          {/* Welcome + Attendance Ring + Progress */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="flex flex-col justify-between gap-6 pt-6 lg:flex-row lg:items-center">
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
                  Songa Participant Portal
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                  Welcome, {user?.firstName ?? "Participant"}
                </h2>
                <p className="text-sm text-[#64748B]">
                  Enrolled in{" "}
                  <strong className="text-[#14265B]">
                    {scope.cohorts.map((c) => c.name).join(", ") ||
                      "Active Songa Cohort"}
                  </strong>
                </p>
                <div className="max-w-sm space-y-1.5 pt-2">
                  <div className="flex justify-between text-xs font-bold text-[#14265B]">
                    <span>Learning progress</span>
                    <span className="tabular-nums">{averageProgress}%</span>
                  </div>
                  <Progress value={averageProgress} />
                </div>
              </div>

              <div className="flex items-center gap-6 shrink-0">
                <ProgressRing
                  value={scope.attendanceRate}
                  label="Attendance rate"
                />
              </div>
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Enrolled Cohorts"
              value={scope.enrollments.length}
              trend="Active Songa learning tracks"
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Pending Assignments"
              value={pendingAssignments.length}
              trend="Due in your enrolled cohorts"
              icon={<ClipboardList className="h-5 w-5" />}
            />
            <StatCard
              label="Resources Completed"
              value={`${completedMaterialsCount}/${scope.materials.length}`}
              trend="Cohort study materials"
              icon={<BookOpen className="h-5 w-5" />}
            />
            <StatCard
              label="Demo Certificates"
              value={scope.certificates.length}
              trend="Preview & print available"
              icon={<Award className="h-5 w-5" />}
            />
          </StatCardRow>

          {/* Next Session Card */}
          {nextSession && (
            <Card className="border-l-4 border-l-[#14265B] bg-[#E6EAF4]/45">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 pb-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tracking-wider text-[#D9702A] uppercase">
                      Next Training Session
                    </span>
                    <StatusBadge status={nextSession.status} />
                    {daysUntilNext !== null && daysUntilNext >= 0 && (
                      <span className="rounded-full bg-[#14265B] px-2.5 py-0.5 text-[11px] font-bold text-[#EF863E]">
                        {daysUntilNext === 0
                          ? "Today"
                          : `In ${daysUntilNext} day${daysUntilNext === 1 ? "" : "s"}`}
                      </span>
                    )}
                  </div>
                  <CardTitle className="text-xl">{nextSession.title}</CardTitle>
                  <p className="text-xs text-[#64748B]">
                    {nextSessionCohort?.name} · {formatDate(nextSession.date)} ·{" "}
                    {nextSession.startTime}–{nextSession.endTime} (Kigali UTC+2)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      downloadSessionIcs(nextSession, nextSessionCohort?.name);
                      toast.success("Session calendar (.ics) downloaded.");
                    }}
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span>Add to calendar</span>
                  </SecondaryButton>
                  {nextSession.meetingLink && (
                    <PrimaryButton size="sm" asChild>
                      <a
                        href={nextSession.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>Online link</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </PrimaryButton>
                  )}
                </div>
              </CardHeader>
              <CardContent className="text-xs text-[#1E293B]">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                  <span>{nextSession.location ?? "Kigali Learning Center"}</span>
                </p>
              </CardContent>
            </Card>
          )}

          <QuickActions
            actions={[
              { label: "Training Schedule", href: "/participant/schedule" },
              { label: "Learning Resources", href: "/participant/resources" },
              { label: "Submit Assignments", href: "/participant/assignments" },
              { label: "Share Feedback", href: "/participant/feedback" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <UpcomingList
              title="Pending Assignments"
              items={pendingAssignments.slice(0, 4).map((a) => ({
                id: a.id,
                title: a.title,
                date: a.dueDate,
                meta: `Max ${a.maxScore ?? 100} pts`,
                href: "/participant/assignments",
                status: "not_started",
              }))}
              emptyText="All current assignments have been submitted!"
            />
            <AnnouncementsList
              title="Recent Announcements"
              announcements={scope.announcements.slice(0, 4)}
            />
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
