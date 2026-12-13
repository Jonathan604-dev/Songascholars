"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  Download,
  FileCheck,
  GraduationCap,
  Printer,
  Radio,
  RefreshCw,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { ChartCard } from "@/components/dashboard/ChartCard";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  liveCoordinatorApi,
  type CoordinatorDashboardPayload,
  type CoordinatorParticipantsPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? "");
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function CoordinatorReportsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [participantsData, setParticipantsData] =
    React.useState<CoordinatorParticipantsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const [dash, parts] = await Promise.all([
          liveCoordinatorApi.getDashboard(
            user.id,
            Boolean(opts?.forceRefresh)
          ),
          liveCoordinatorApi.getParticipants(
            user.id,
            Boolean(opts?.forceRefresh)
          ),
        ]);
        setDashboard(dash);
        setParticipantsData(parts);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load live program reports from Neon PostgreSQL."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void loadData({ silent: false });
  }, [loadData]);

  React.useEffect(() => {
    if (!user?.id) return;
    const socket = connectRealtimeSocket();
    setRealtimeConnected(socket.connected);

    const onConnect = () => setRealtimeConnected(true);
    const onDisconnect = () => setRealtimeConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((ev) => {
      if (
        [
          "programs",
          "opportunities",
          "applications",
          "learning",
          "events",
        ].includes(ev.entity)
      ) {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const stats = dashboard?.stats;
  const partStats = participantsData?.stats;
  const programName =
    dashboard?.programs.map((p) => p.name).join(" & ") || "Assigned Program";

  const courseChartData = React.useMemo(
    () =>
      (dashboard?.opportunities ?? []).slice(0, 8).map((opp) => ({
        name:
          opp.title.length > 22 ? `${opp.title.slice(0, 20)}...` : opp.title,
        applications: Number(opp.applicationCount ?? 0),
        lessons: Array.isArray(opp.lessons) ? opp.lessons.length : 0,
      })),
    [dashboard?.opportunities]
  );

  const cohortChartData = React.useMemo(
    () =>
      (dashboard?.cohorts ?? []).slice(0, 8).map((c) => ({
        name: c.name.length > 20 ? `${c.name.slice(0, 18)}...` : c.name,
        enrolled: Number(c.enrolledCount ?? 0),
        capacity: Number(c.capacity ?? 0),
      })),
    [dashboard?.cohorts]
  );

  const handleExportCsv = () => {
    if (!dashboard) return;
    const rows: string[][] = [
      ["Songa Scholars Foundation — Live Program Report"],
      ["Program", programName],
      ["Generated", new Date().toISOString()],
      [],
      ["KEY METRIC", "VALUE"],
      ["Total Courses & Opportunities", String(stats?.totalCourses ?? 0)],
      ["Open Courses", String(stats?.openCourses ?? 0)],
      ["Total Applications", String(stats?.totalApplications ?? 0)],
      ["Pending Reviews", String(stats?.pendingReviews ?? 0)],
      ["Accepted Applications", String(stats?.acceptedCount ?? 0)],
      ["Enrolled Participants", String(partStats?.enrolledParticipants ?? 0)],
      ["Active Applicants", String(partStats?.activeApplicants ?? 0)],
      ["Average Progress (%)", String(partStats?.avgProgressPct ?? 0)],
      ["Overall Attendance Rate (%)", String(stats?.attendanceRatePct ?? 0)],
      ["Total Training Sessions", String(stats?.totalSessionsCount ?? 0)],
      ["Assigned Mentors", String(stats?.assignedMentorsCount ?? 0)],
      ["Upcoming Events", String(stats?.upcomingEventsCount ?? 0)],
      ["Total Event RSVPs", String(stats?.totalEventRsvps ?? 0)],
      [],
      ["COURSES", "Category", "Status", "Deadline", "Applications"],
      ...(dashboard.opportunities ?? []).map((o) => [
        o.title,
        o.category,
        o.status,
        o.deadline.slice(0, 10),
        String(o.applicationCount),
      ]),
      [],
      [
        "LEARNERS",
        "Email",
        "Role",
        "Attendance (%)",
        "Progress (%)",
        "Assignments",
        "Certificates",
      ],
      ...(participantsData?.items ?? []).map((p) => [
        `${p.firstName} ${p.lastName}`,
        p.email,
        p.role,
        String(p.attendanceRatePct),
        String(p.progressPercent),
        String(p.assignmentsSubmitted),
        String(p.certificatesCount),
      ]),
    ];

    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `songa-program-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded live program report CSV.");
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Reports & Analytics">
        {loading && !dashboard ? (
          <div className="space-y-6">
            <Skeleton className="h-24 w-full rounded-[12px]" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-[12px]" />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-72 w-full rounded-[12px]" />
              <Skeleton className="h-72 w-full rounded-[12px]" />
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Report Header Bar */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-xl font-bold text-[#14265B]">
                      {programName} — Live Analytics Report
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        realtimeConnected
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : "bg-[#FEF3C7] text-[#B45309]"
                      }`}
                    >
                      <Radio className="h-3 w-3" />
                      {realtimeConnected ? "Live Real-Time" : "Reconnecting"}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    All statistics, funnels, cohort utilization, attendance, and
                    learner progress below are computed live from Neon
                    PostgreSQL.
                  </p>
                </div>

                <div className="no-print flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={refreshing}
                    onClick={() => void loadData({ forceRefresh: true })}
                  >
                    <RefreshCw
                      className={`mr-1.5 h-3.5 w-3.5 ${
                        refreshing ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </Button>
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() => window.print()}
                  >
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print / PDF
                  </SecondaryButton>
                  <PrimaryButton
                    type="button"
                    size="sm"
                    onClick={handleExportCsv}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export CSV
                  </PrimaryButton>
                </div>
              </CardContent>
            </Card>

            {/* Executive KPI Row 1 */}
            <StatCardRow>
              <StatCard
                label="Courses & Opportunities"
                value={stats?.totalCourses ?? 0}
                trend={`${stats?.openCourses ?? 0} open · ${stats?.totalActivities ?? 0} tracks`}
                icon={<BookOpen className="h-5 w-5" />}
              />
              <StatCard
                label="Total Applications"
                value={stats?.totalApplications ?? 0}
                trend={`${stats?.pendingReviews ?? 0} pending · ${stats?.acceptedCount ?? 0} accepted`}
                icon={<FileCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Total Learners"
                value={partStats?.totalUsers ?? 0}
                trend={`${partStats?.enrolledParticipants ?? 0} enrolled · ${partStats?.activeApplicants ?? 0} applicants`}
                icon={<GraduationCap className="h-5 w-5" />}
              />
              <StatCard
                label="Avg Learner Progress"
                value={`${partStats?.avgProgressPct ?? stats?.avgProgressPct ?? 0}%`}
                trend={`${partStats?.completedEnrollments ?? 0} completed enrollments`}
                icon={<TrendingUp className="h-5 w-5" />}
              />
            </StatCardRow>

            {/* Executive KPI Row 2 */}
            <StatCardRow>
              <StatCard
                label="Overall Attendance"
                value={`${stats?.attendanceRatePct ?? partStats?.avgAttendancePct ?? 0}%`}
                trend="Present & late across sessions"
                icon={<CheckSquare className="h-5 w-5" />}
              />
              <StatCard
                label="Training Sessions"
                value={stats?.totalSessionsCount ?? 0}
                trend={`${stats?.upcomingSessionsCount ?? 0} upcoming scheduled`}
                icon={<Calendar className="h-5 w-5" />}
              />
              <StatCard
                label="Assigned Mentors"
                value={stats?.assignedMentorsCount ?? 0}
                trend={`${stats?.activeCohorts ?? 0} active cohorts`}
                icon={<UserCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Events & RSVPs"
                value={stats?.upcomingEventsCount ?? 0}
                trend={`${stats?.totalEventRsvps ?? 0} total attendee RSVPs`}
                icon={<CalendarDays className="h-5 w-5" />}
              />
            </StatCardRow>

            {/* Charts Row */}
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Application Pipeline Funnel"
                description="Live distribution across all application stages."
                isEmpty={(stats?.totalApplications ?? 0) === 0}
              >
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={dashboard?.statusBreakdown ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="status" stroke="#64748B" fontSize={11} />
                    <YAxis
                      stroke="#64748B"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <ChartTooltip />
                    <Bar dataKey="count" fill="#14265B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard
                title="Applications per Posted Course"
                description="Applicant demand across your published courses."
                isEmpty={courseChartData.length === 0}
              >
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={courseChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" stroke="#64748B" fontSize={11} />
                    <YAxis
                      stroke="#64748B"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <ChartTooltip />
                    <Legend />
                    <Bar
                      dataKey="applications"
                      name="Applications"
                      fill="#EF863E"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="lessons"
                      name="Online Lessons"
                      fill="#14265B"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            {/* Cohort Capacity vs Enrollment Chart */}
            <ChartCard
              title="Cohort Capacity vs. Live Enrollment"
              description="Compare current enrolled learners against cohort seat capacity."
              isEmpty={cohortChartData.length === 0}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={cohortChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" stroke="#64748B" fontSize={11} />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <ChartTooltip />
                  <Legend />
                  <Bar
                    dataKey="enrolled"
                    name="Enrolled"
                    fill="#15803D"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="capacity"
                    name="Capacity"
                    fill="#CBD5E1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            {/* Detailed Live Tables */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Courses Performance Summary */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#EF863E]" />
                    Courses Summary ({dashboard?.opportunities.length ?? 0})
                  </CardTitle>
                  <Link
                    href="/coordinator/courses"
                    className="no-print text-xs font-bold text-[#14265B] hover:text-[#D9702A]"
                  >
                    Manage
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {(dashboard?.opportunities ?? []).length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No courses posted yet.
                    </p>
                  ) : (
                    (dashboard?.opportunities ?? []).map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#14265B]">
                            {o.title}
                          </p>
                          <p className="text-[#64748B]">
                            {o.category} · Deadline {formatDate(o.deadline)} ·{" "}
                            {Array.isArray(o.lessons) ? o.lessons.length : 0}{" "}
                            modules
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#14265B]">
                            {o.applicationCount} apps
                          </span>
                          <StatusBadge status={o.status} />
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Learner Performance Summary */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Award className="h-4 w-4 text-[#EF863E]" />
                    Learner Progress &amp; Attendance (
                    {participantsData?.items.length ?? 0})
                  </CardTitle>
                  <Link
                    href="/coordinator/participants"
                    className="no-print text-xs font-bold text-[#14265B] hover:text-[#D9702A]"
                  >
                    View All
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {(participantsData?.items ?? []).length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No learners recorded yet.
                    </p>
                  ) : (
                    (participantsData?.items ?? []).slice(0, 8).map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#14265B]">
                            {p.firstName} {p.lastName}
                          </p>
                          <p className="text-[#64748B]">
                            {p.email} · {p.role}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 font-semibold text-[#14265B]">
                          <span>Att: {p.attendanceRatePct}%</span>
                          <span>Prog: {p.progressPercent}%</span>
                          <span className="text-[#D9702A]">
                            {p.certificatesCount} certs
                          </span>
                        </div>
                      </div>
                    ))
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
