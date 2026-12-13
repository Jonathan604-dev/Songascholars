"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  FileCheck,
  GraduationCap,
  Layers,
  MapPin,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  ActivityFeed,
  QuickActions,
  StatCardRow,
} from "@/components/dashboard/DashboardWidgets";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  liveApplicationsApi,
  liveCoordinatorApi,
  type CoordinatorDashboardPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function CoordinatorDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading coordinator dashboard">
      <Card className="border-t-4 border-t-[#EF863E]">
        <CardHeader className="space-y-2">
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </CardHeader>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Card key={idx} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-9 w-9 rounded-[10px]" />
            </div>
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-36" />
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-56 w-full rounded-[10px]" />
        </Card>
        <Card className="p-6 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-16 w-full rounded-[10px]" />
          <Skeleton className="h-16 w-full rounded-[10px]" />
          <Skeleton className="h-16 w-full rounded-[10px]" />
        </Card>
      </div>
    </div>
  );
}

export default function CoordinatorDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [decidingId, setDecidingId] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) {
        setRefreshing(true);
      }
      setError(null);
      try {
        const data = await liveCoordinatorApi.getDashboard(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setDashboard(data);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not load live coordinator dashboard from database.";
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  // Initial load from IndexedDB SWR cache + live Neon PostgreSQL revalidation
  React.useEffect(() => {
    void loadDashboard({ silent: false });
  }, [loadDashboard]);

  // Real-time Socket.IO connection & live invalidation listener
  React.useEffect(() => {
    if (!user?.id) return;

    const socket = connectRealtimeSocket();
    setRealtimeConnected(socket.connected);

    const onConnect = () => setRealtimeConnected(true);
    const onDisconnect = () => setRealtimeConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsubInvalidate = subscribeCacheInvalidation((event) => {
      const relevant = [
        "programs",
        "opportunities",
        "applications",
        "learning",
        "events",
        "announcements",
      ];
      if (relevant.includes(event.entity)) {
        void loadDashboard({ silent: true, forceRefresh: true });
      }
    });

    const unsubNotifications = subscribeLiveNotifications(() => {
      void loadDashboard({ silent: true, forceRefresh: true });
    });

    const onFocus = () => {
      void loadDashboard({ silent: true });
    };
    window.addEventListener("focus", onFocus);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsubInvalidate();
      unsubNotifications();
      window.removeEventListener("focus", onFocus);
    };
  }, [user?.id, loadDashboard]);

  const handleQuickDecision = async (
    applicationId: string,
    status: "shortlisted" | "accepted" | "rejected"
  ) => {
    setDecidingId(applicationId);
    try {
      await liveApplicationsApi.decide(applicationId, status);
      toast.success(`Application marked as ${status}.`);
      await loadDashboard({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update application."
      );
    } finally {
      setDecidingId(null);
    }
  };

  const assignedProgramNames =
    dashboard?.programs.map((p) => p.name).join(" & ") ||
    "Assigned Program";

  const stats = dashboard?.stats;

  const activityItems = React.useMemo(
    () =>
      (dashboard?.recentActivity ?? []).map((log) => ({
        id: log.id,
        title: `${log.module} · ${log.action}`,
        description: log.description,
        timestamp: log.timestamp,
        status: log.status,
      })),
    [dashboard?.recentActivity]
  );

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell
        role="coordinator"
        pageTitle={
          dashboard?.programs.length === 1
            ? `${dashboard.programs[0].shortName} Dashboard`
            : "Program Coordinator Dashboard"
        }
      >
        {loading && !dashboard ? (
          <CoordinatorDashboardSkeleton />
        ) : error && !dashboard ? (
          <Card className="border-[#B91C1C]/30 bg-[#FEF2F2]">
            <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-serif text-lg font-bold text-[#B91C1C]">
                  Unable to reach live database
                </h2>
                <p className="text-sm text-[#7F1D1D]">{error}</p>
              </div>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => void loadDashboard({ forceRefresh: true })}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" />
                Retry Connection
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Live Welcome & Status Banner */}
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-xl sm:text-2xl">
                        Welcome,{" "}
                        {user
                          ? `${user.firstName} ${user.lastName}`
                          : "Coordinator"}
                      </CardTitle>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          realtimeConnected
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : "bg-[#FEF3C7] text-[#B45309]"
                        }`}
                      >
                        <Radio className="h-3 w-3" />
                        {realtimeConnected ? "Live Real-Time" : "Reconnecting"}
                      </span>
                    </div>
                    <p className="text-sm text-[#64748B]">
                      Coordinating{" "}
                      <strong className="text-[#14265B]">
                        {assignedProgramNames}
                      </strong>
                      {dashboard?.programs[0]?.audience
                        ? ` — ${dashboard.programs[0].audience}.`
                        : "."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={refreshing}
                      onClick={() => void loadDashboard({ forceRefresh: true })}
                    >
                      <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${
                          refreshing ? "animate-spin" : ""
                        }`}
                      />
                      {refreshing ? "Syncing..." : "Refresh Data"}
                    </Button>
                    <PrimaryButton size="sm" asChild>
                      <Link href="/coordinator/courses">
                        <Plus className="mr-1.5 h-4 w-4" />
                        Post New Course
                      </Link>
                    </PrimaryButton>
                  </div>
                </div>
              </CardHeader>
              {dashboard?.programs[0]?.mission && (
                <CardContent className="pt-0 text-xs text-[#475569]">
                  {dashboard.programs[0].mission}
                </CardContent>
              )}
            </Card>

            {/* Primary Real-Time Statistics Row 1 */}
            <StatCardRow>
              <StatCard
                label="Courses & Opportunities"
                value={stats?.totalCourses ?? 0}
                trend={`${stats?.openCourses ?? 0} open for applications`}
                icon={<BookOpen className="h-5 w-5" />}
              />
              <StatCard
                label="Total Applications"
                value={stats?.totalApplications ?? 0}
                trend={`${stats?.pendingReviews ?? 0} pending review`}
                icon={<FileCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Enrolled Participants"
                value={stats?.totalParticipants ?? 0}
                trend={`${stats?.activeCohorts ?? 0} active cohorts (${stats?.totalCohorts ?? 0} total)`}
                icon={<GraduationCap className="h-5 w-5" />}
              />
              <StatCard
                label="Avg Learner Progress"
                value={`${stats?.avgProgressPct ?? 0}%`}
                trend={`${stats?.acceptedCount ?? 0} accepted · ${stats?.shortlistedCount ?? 0} shortlisted`}
                icon={<TrendingUp className="h-5 w-5" />}
              />
            </StatCardRow>

            {/* Secondary Real-Time Statistics Row 2 */}
            <StatCardRow>
              <StatCard
                label="Upcoming Sessions"
                value={stats?.upcomingSessionsCount ?? 0}
                trend={`${stats?.totalSessionsCount ?? 0} total scheduled`}
                icon={<Calendar className="h-5 w-5" />}
              />
              <StatCard
                label="Attendance Rate"
                value={`${stats?.attendanceRatePct ?? 0}%`}
                trend="Present & late across cohorts"
                icon={<CheckSquare className="h-5 w-5" />}
              />
              <StatCard
                label="Assigned Mentors"
                value={stats?.assignedMentorsCount ?? 0}
                trend={`${stats?.totalActivities ?? 0} program tracks`}
                icon={<UserCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Upcoming Events"
                value={stats?.upcomingEventsCount ?? 0}
                trend={`${stats?.totalEventRsvps ?? 0} total RSVPs · ${stats?.announcementsCount ?? 0} announcements`}
                icon={<CalendarDays className="h-5 w-5" />}
              />
            </StatCardRow>

            {/* Quick Actions */}
            <QuickActions
              actions={[
                { label: "Post New Course", href: "/coordinator/courses" },
                { label: "Review Applications", href: "/coordinator/applications" },
                { label: "Manage Participants", href: "/coordinator/participants" },
                { label: "Schedule Session", href: "/coordinator/sessions" },
                { label: "Manage Events", href: "/coordinator/events" },
                { label: "Post Announcement", href: "/coordinator/announcements" },
              ]}
            />

            {/* Charts & Pending Review Queue */}
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Applications by Status"
                description="Live application pipeline counts directly from Neon PostgreSQL."
                isEmpty={(stats?.totalApplications ?? 0) === 0}
              >
                <ResponsiveContainer width="100%" height={240}>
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

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">
                      Pending Review Queue
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      {dashboard?.pendingQueue.length ?? 0} applications awaiting
                      coordinator decision
                    </p>
                  </div>
                  <SecondaryButton size="sm" asChild>
                    <Link href="/coordinator/applications">View All</Link>
                  </SecondaryButton>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(dashboard?.pendingQueue ?? []).length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                      No pending applications awaiting review right now.
                    </div>
                  ) : (
                    (dashboard?.pendingQueue ?? []).slice(0, 5).map((app) => (
                      <div
                        key={app.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-bold text-[#14265B]">
                              {app.applicantName}
                            </p>
                            <StatusBadge status={app.status} />
                          </div>
                          <p className="truncate text-xs text-[#64748B]">
                            {app.opportunityTitle} · Ref {app.reference}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={decidingId === app.id}
                            onClick={() =>
                              void handleQuickDecision(app.id, "shortlisted")
                            }
                          >
                            Shortlist
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="bg-[#15803D] text-white hover:bg-[#166534]"
                            disabled={decidingId === app.id}
                            onClick={() =>
                              void handleQuickDecision(app.id, "accepted")
                            }
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Accept
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                            disabled={decidingId === app.id}
                            onClick={() =>
                              void handleQuickDecision(app.id, "rejected")
                            }
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Posted Courses & Program Tracks */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">
                      Posted Courses &amp; Opportunities
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Live courses stored in Neon PostgreSQL for your program
                    </p>
                  </div>
                  <PrimaryButton size="sm" asChild>
                    <Link href="/coordinator/courses">
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Manage Courses
                    </Link>
                  </PrimaryButton>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(dashboard?.opportunities ?? []).length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-2">
                      <p className="text-sm font-medium text-[#14265B]">
                        No courses posted yet for this program
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Click &ldquo;Post New Course&rdquo; to publish your first
                        course to the public catalog.
                      </p>
                    </div>
                  ) : (
                    (dashboard?.opportunities ?? []).slice(0, 6).map((opp) => (
                      <div
                        key={opp.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-3.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#14265B]">
                              {opp.title}
                            </p>
                            <StatusBadge status={opp.status} />
                          </div>
                          <p className="text-xs text-[#64748B]">
                            {opp.category} · {opp.location} · Deadline{" "}
                            {formatDate(opp.deadline)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#14265B]">
                          <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1">
                            {opp.applicationCount} applicants
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">
                      Program Tracks &amp; Cohorts
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Live activities and cohort enrollment capacity
                    </p>
                  </div>
                  <SecondaryButton size="sm" asChild>
                    <Link href="/coordinator/programs">Program Details</Link>
                  </SecondaryButton>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                      Activities ({dashboard?.activities.length ?? 0})
                    </p>
                    {(dashboard?.activities ?? []).length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No activities configured yet.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(dashboard?.activities ?? []).map((act) => (
                          <div
                            key={act.id}
                            className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#14265B]">
                                {act.name}
                              </span>
                              <StatusBadge status={act.status} />
                            </div>
                            <p className="text-[11px] text-[#64748B] line-clamp-2">
                              {act.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                      Cohorts ({dashboard?.cohorts.length ?? 0})
                    </p>
                    {(dashboard?.cohorts ?? []).length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No cohorts created yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(dashboard?.cohorts ?? []).slice(0, 4).map((c) => (
                          <div
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-bold text-[#14265B]">{c.name}</p>
                              <p className="text-[#64748B] flex items-center gap-1.5">
                                <MapPin className="h-3 w-3 text-[#EF863E]" />
                                {c.location} · {formatDate(c.startDate)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#14265B]">
                                {c.enrolledCount}/{c.capacity} enrolled
                              </span>
                              <StatusBadge status={c.status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Upcoming Sessions, Events & Real Audit Activity */}
            <div className="grid gap-6 lg:grid-cols-3">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#EF863E]" />
                    Upcoming Sessions
                  </CardTitle>
                  <Link
                    href="/coordinator/sessions"
                    className="text-xs font-bold text-[#14265B] hover:text-[#D9702A]"
                  >
                    Manage
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {(dashboard?.upcomingSessions ?? []).length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No upcoming training sessions scheduled.
                    </p>
                  ) : (
                    (dashboard?.upcomingSessions ?? []).slice(0, 4).map((s) => (
                      <div
                        key={s.id}
                        className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs space-y-0.5"
                      >
                        <p className="font-bold text-[#14265B]">{s.title}</p>
                        <p className="text-[#64748B]">
                          {s.cohortName} · {formatDate(s.date)} ({s.startTime}–
                          {s.endTime})
                        </p>
                        {s.trainerName && (
                          <p className="text-[11px] text-[#475569]">
                            Trainer: {s.trainerName}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-[#EF863E]" />
                    Program Events &amp; Announcements
                  </CardTitle>
                  <Link
                    href="/coordinator/events"
                    className="text-xs font-bold text-[#14265B] hover:text-[#D9702A]"
                  >
                    Manage
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {(dashboard?.events ?? []).length === 0 &&
                  (dashboard?.announcements ?? []).length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No upcoming events or announcements yet.
                    </p>
                  ) : (
                    <>
                      {(dashboard?.events ?? []).slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-[#14265B]">
                              {ev.title}
                            </p>
                            <span className="rounded-full bg-[#FFF3EB] px-2 py-0.5 text-[10px] font-bold text-[#D9702A]">
                              {ev.rsvpCount} RSVPs
                            </span>
                          </div>
                          <p className="text-[#64748B]">
                            {formatDate(ev.date)} · {ev.location}
                          </p>
                        </div>
                      ))}
                      {(dashboard?.announcements ?? []).slice(0, 2).map((an) => (
                        <div
                          key={an.id}
                          className="rounded-[10px] border border-[#14265B]/15 bg-white p-3 text-xs space-y-0.5"
                        >
                          <p className="font-bold text-[#14265B] flex items-center gap-1.5">
                            <Megaphone className="h-3.5 w-3.5 text-[#EF863E]" />
                            {an.title}
                          </p>
                          <p className="text-[#64748B] line-clamp-2">
                            {an.body}
                          </p>
                        </div>
                      ))}
                    </>
                  )}
                </CardContent>
              </Card>

              <ActivityFeed
                title="Live Audit Activity"
                items={activityItems}
                emptyText="No recent activity recorded in database."
              />
            </div>
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
