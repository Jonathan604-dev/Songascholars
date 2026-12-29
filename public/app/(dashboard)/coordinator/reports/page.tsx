"use client";

import * as React from "react";
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Megaphone,
  Printer,
  Radio,
  RefreshCw,
  Users,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseAnalyticsPanel } from "@/features/coordinators/CourseAnalyticsPanel";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { runSoon } from "@/lib/utils/run-soon";
import { StaffPage, useStaffScope } from "@/features/coordinators/staff-portal";

interface CohortSummaryRow {
  id: string;
  cohort: string;
  status: string;
  enrolled: number;
  capacity: number;
  utilization: number;
  sessionsCount: number;
  attendanceRate: number;
  avgProgress: number;
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="space-y-3 pt-5">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function CoordinatorReportsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = useStaffScope();
  // Students who left a class are not counted.
  const inClass = React.useMemo(
    () => scope.enrollments.filter((e) => e.status !== "withdrawn"),
    [scope.enrollments]
  );

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);

  const userId = user?.id;
  const syncWorkspace = React.useCallback(
    async (skipCache = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      if (skipCache) setRefreshing(true);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          userId,
          skipCache
        );
        if (ws) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            programs: Array.isArray(ws.programs)
              ? (ws.programs as typeof prev.programs)
              : prev.programs,
            activities: Array.isArray(ws.activities)
              ? (ws.activities as typeof prev.activities)
              : prev.activities,
            cohorts: Array.isArray(ws.cohorts)
              ? (ws.cohorts as typeof prev.cohorts)
              : prev.cohorts,
            opportunities: Array.isArray(ws.opportunities)
              ? (ws.opportunities as typeof prev.opportunities)
              : prev.opportunities,
            applications: Array.isArray(ws.applications)
              ? (ws.applications as typeof prev.applications)
              : prev.applications,
            enrollments: Array.isArray(ws.enrollments)
              ? (ws.enrollments as typeof prev.enrollments)
              : prev.enrollments,
            trainingSessions: Array.isArray(ws.trainingSessions)
              ? (ws.trainingSessions as typeof prev.trainingSessions)
              : prev.trainingSessions,
            attendanceRecords: Array.isArray(ws.attendanceRecords)
              ? (ws.attendanceRecords as typeof prev.attendanceRecords)
              : prev.attendanceRecords,
            events: Array.isArray(ws.events)
              ? (ws.events as typeof prev.events)
              : prev.events,
            announcements: Array.isArray(ws.announcements)
              ? (ws.announcements as typeof prev.announcements)
              : prev.announcements,
          }));
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error ? err.message : "Could not load the newest numbers."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    void syncWorkspace(true);
  }), [syncWorkspace]);

  React.useEffect(() => {
    const unsubscribe = subscribeCacheInvalidation(() => {
      void syncWorkspace(true);
    });
    return unsubscribe;
  }, [syncWorkspace]);

  const sessionIds = React.useMemo(
    () => new Set(scope.sessions.map((s) => s.id)),
    [scope.sessions]
  );

  const scopedAttendance = React.useMemo(
    () => state.db.attendanceRecords.filter((r) => sessionIds.has(r.sessionId)),
    [state.db.attendanceRecords, sessionIds]
  );

  const stats = React.useMemo(() => {
    const apps = scope.applications;
    const appSubmitted = apps.filter((a) => a.status === "submitted").length;
    const appReview = apps.filter((a) => a.status === "under_review").length;
    const appInfo = apps.filter((a) => a.status === "information_required").length;
    const appEnrolled = apps.filter((a) => a.status === "enrolled").length;
    const appWaitlisted = apps.filter((a) => a.status === "waitlisted").length;
    const appAccepted = apps.filter((a) => a.status === "accepted").length;
    const appRejected = apps.filter((a) => a.status === "rejected").length;

    const activeEnrollments = inClass.filter(
      (e) => e.status === "active"
    ).length;
    const completedEnrollments = inClass.filter(
      (e) => e.status === "completed"
    ).length;
    const avgProgress =
      inClass.length > 0
        ? Math.round(
            inClass.reduce((s, e) => s + e.progressPercent, 0) /
              inClass.length
          )
        : 0;

    const totalCapacity = scope.cohorts.reduce((s, c) => s + c.capacity, 0);
    const totalEnrolled = inClass.length;
    const utilization =
      totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;

    const sessionsScheduled = scope.sessions.filter(
      (s) => s.status === "scheduled" || s.status === "rescheduled"
    ).length;
    const sessionsCompleted = scope.sessions.filter(
      (s) => s.status === "completed"
    ).length;
    const sessionsCancelled = scope.sessions.filter(
      (s) => s.status === "cancelled"
    ).length;

    const attPresent = scopedAttendance.filter((r) => r.status === "present").length;
    const attLate = scopedAttendance.filter((r) => r.status === "late").length;
    const attExcused = scopedAttendance.filter((r) => r.status === "excused").length;
    const attAbsent = scopedAttendance.filter((r) => r.status === "absent").length;
    const attRate =
      scopedAttendance.length > 0
        ? Math.round(((attPresent + attLate) / scopedAttendance.length) * 100)
        : 0;

    const upcomingEvents = scope.events.filter((e) => e.status === "upcoming").length;
    const totalRsvps = scope.events.reduce(
      (sum, e) => sum + Number(e.registrations ?? 0),
      0
    );

    const openOpportunities = scope.opportunities.filter(
      (o) => o.status === "open" || o.status === "closing_soon"
    ).length;

    const announcementsCount = state.db.announcements.filter((a) =>
      scope.programs.some((p) => p.id === a.programId)
    ).length;

    return {
      totalApps: apps.length,
      appSubmitted,
      appReview,
      appInfo,
      appEnrolled,
      appWaitlisted,
      appAccepted,
      appRejected,
      totalEnrollments: inClass.length,
      activeEnrollments,
      completedEnrollments,
      avgProgress,
      totalCohorts: scope.cohorts.length,
      totalCapacity,
      utilization,
      totalSessions: scope.sessions.length,
      sessionsScheduled,
      sessionsCompleted,
      sessionsCancelled,
      totalAttendance: scopedAttendance.length,
      attPresent,
      attLate,
      attExcused,
      attAbsent,
      attRate,
      totalEvents: scope.events.length,
      upcomingEvents,
      totalRsvps,
      totalOpportunities: scope.opportunities.length,
      openOpportunities,
      announcementsCount,
    };
  }, [scope, inClass, scopedAttendance, state.db.announcements]);

  const cohortRows: CohortSummaryRow[] = React.useMemo(() => {
    return scope.cohorts.map((c) => {
      const enrs = inClass.filter((e) => e.cohortId === c.id);
      const avgProgress =
        enrs.length > 0
          ? Math.round(
              enrs.reduce((acc, e) => acc + e.progressPercent, 0) / enrs.length
            )
          : 0;
      const cohortSessions = scope.sessions.filter((s) => s.cohortId === c.id);
      const cohortSessionIds = new Set(cohortSessions.map((s) => s.id));
      const cohortAtt = scopedAttendance.filter((r) =>
        cohortSessionIds.has(r.sessionId)
      );
      const cohortAttPresent = cohortAtt.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const attendanceRate =
        cohortAtt.length > 0
          ? Math.round((cohortAttPresent / cohortAtt.length) * 100)
          : 0;
      const enrolled = enrs.length;
      const utilization =
        c.capacity > 0 ? Math.round((enrolled / c.capacity) * 100) : 0;

      return {
        id: c.id,
        cohort: c.name,
        status: c.status,
        enrolled,
        capacity: c.capacity,
        utilization,
        sessionsCount: cohortSessions.length,
        attendanceRate,
        avgProgress,
      };
    });
  }, [scope.cohorts, inClass, scope.sessions, scopedAttendance]);

  const columns: ColumnDef<CohortSummaryRow, unknown>[] = [
    { accessorKey: "cohort", header: "Class" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "enrolled",
      header: "Students and places",
      cell: ({ row }) => `${row.original.enrolled} of ${row.original.capacity}`,
    },
    {
      accessorKey: "utilization",
      header: "How full",
      cell: ({ row }) => `${row.original.utilization}%`,
    },
    { accessorKey: "sessionsCount", header: "Classes held" },
    {
      accessorKey: "attendanceRate",
      header: "Attendance",
      cell: ({ row }) => `${row.original.attendanceRate}%`,
    },
    {
      accessorKey: "avgProgress",
      header: "Average progress",
      cell: ({ row }) => `${row.original.avgProgress}%`,
    },
  ];

  const programTitle =
    scope.programs.map((p) => p.name).join(", ") || "Program";

  return (
    <StaffPage title="Learning reports">
        {loading && scope.programs.length === 0 ? (
          <ReportsSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Header Actions */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#14265B]">
                {programTitle}
              </p>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                <span>Print</span>
              </PrimaryButton>
            </div>

            {/* Row 1: Core Counting Statistics */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Applications
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.totalApps}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.appAccepted} accepted · {stats.appSubmitted} waiting
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <FileText className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Students in classes
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.totalEnrollments}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.activeEnrollments} learning now · {stats.avgProgress}% average progress
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Classes and places
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {stats.totalCohorts}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.totalCapacity} places · {stats.utilization}% full
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Users className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Lessons in class
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats.totalSessions}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.sessionsScheduled} planned · {stats.sessionsCompleted} finished
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Operations & Engagement Counting Statistics */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Attendance marks
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {stats.totalAttendance}
                    </p>
                    <p className="mt-1 text-xs text-[#047857] font-semibold">
                      {stats.attRate}% came
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#ECFDF5] text-[#047857]">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Events
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {stats.totalEvents}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.upcomingEvents} upcoming · {stats.totalRsvps} people coming
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#FFF7ED] text-[#C26227]">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Courses
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {stats.totalOpportunities}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {stats.openOpportunities} open to join
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#EEF2FF] text-[#14265B]">
                    <Briefcase className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Announcements
                    </p>
                    <p className="mt-1 font-serif text-2xl font-bold text-[#14265B]">
                      {stats.announcementsCount}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Sent to students
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#FEF3C7] text-[#B45309]">
                    <Megaphone className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Pipeline & Attendance Counting Breakdowns */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-[#14265B]">
                    Applications step by step
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Submitted", count: stats.appSubmitted, color: "text-[#1D4ED8]" },
                      { label: "Being checked", count: stats.appReview, color: "text-[#B45309]" },
                      { label: "More info needed", count: stats.appInfo, color: "text-[#B45309]" },
                      { label: "Waiting list", count: stats.appWaitlisted, color: "text-[#C26227]" },
                      { label: "Accepted", count: stats.appAccepted, color: "text-[#047857]" },
                      { label: "In a class", count: stats.appEnrolled, color: "text-[#047857]" },
                      { label: "Not accepted", count: stats.appRejected, color: "text-[#B91C1C]" },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-center"
                      >
                        <p className={`font-serif text-2xl font-bold ${item.color}`}>
                          {item.count}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                          {item.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-[#14265B]">
                    Attendance
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Present", count: stats.attPresent, color: "text-[#047857]" },
                      { label: "Late", count: stats.attLate, color: "text-[#C26227]" },
                      { label: "Excused", count: stats.attExcused, color: "text-[#1D4ED8]" },
                      { label: "Absent", count: stats.attAbsent, color: "text-[#B91C1C]" },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-center"
                      >
                        <p className={`font-serif text-2xl font-bold ${item.color}`}>
                          {item.count}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                          {item.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Cohort Operational Table */}
            <Card>
              <CardHeader>
                <CardTitle>Each class</CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={cohortRows}
                  columns={columns}
                  compact={state.compactTables}
                  searchPlaceholder="Search classes"
                  csvExport={{
                    moduleName: "coordinator-program-report",
                    columns: [
                      { header: "Class", accessor: (r) => r.cohort },
                      { header: "Status", accessor: (r) => r.status },
                      { header: "Students", accessor: (r) => r.enrolled },
                      { header: "Places", accessor: (r) => r.capacity },
                      { header: "How full (%)", accessor: (r) => r.utilization },
                      { header: "Classes held", accessor: (r) => r.sessionsCount },
                      {
                        header: "Attendance (%)",
                        accessor: (r) => r.attendanceRate,
                      },
                      { header: "Average progress (%)", accessor: (r) => r.avgProgress },
                    ],
                  }}
                />
              </CardContent>
            </Card>

            {/* Phase 11: Course-Level LMS Analytics & Reporting */}
            <CourseAnalyticsPanel />
          </div>
        )}
      </StaffPage>
  );
}
