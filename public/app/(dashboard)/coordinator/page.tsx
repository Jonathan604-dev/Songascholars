"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck,
  GraduationCap,
  Layers,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  Users,
  WifiOff,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  QuickActions,
  StatCardRow,
} from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCoordinatorOverview } from "@/features/coordinators/useCoordinatorOverview";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { usePermission } from "@/lib/permissions/use-permission";

function CoordinatorDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading coordinator dashboard">
      {/* Header banner skeleton */}
      <Card className="border-t-4 border-t-[#EF863E]">
        <CardContent className="p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-7 w-72" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-28 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-[8px]" />
            </div>
          </div>
          <Skeleton className="h-4 w-full max-w-2xl" />
        </CardContent>
      </Card>

      {/* Primary KPI cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-9 w-9 rounded-[10px]" />
              </div>
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3.5 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Secondary metrics strip skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-[10px]" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts + queue skeleton */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-44" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full rounded-[10px]" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-44" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-[10px]" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CoordinatorDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { can } = usePermission();
  const {
    data,
    isLoading,
    isRefreshing,
    error,
    socketConnected,
    lastSyncedAt,
    refresh,
    decideApplication,
    createCohort,
  } = useCoordinatorOverview(user?.id);

  const [decidingId, setDecidingId] = React.useState<string | null>(null);
  const [cohortModalOpen, setCohortModalOpen] = React.useState(false);
  const [savingCohort, setSavingCohort] = React.useState(false);
  const [cohortForm, setCohortForm] = React.useState({
    activityId: "",
    name: "",
    startDate: "",
    endDate: "",
    location: "Kigali, Rwanda",
    capacity: "30",
    status: "upcoming",
  });

  // Pre-select first real activity when activities load
  React.useEffect(() => {
    if (!cohortForm.activityId && data?.activities && data.activities.length > 0) {
      setCohortForm((prev) => ({
        ...prev,
        activityId: data.activities[0].id,
      }));
    }
  }, [data?.activities, cohortForm.activityId]);

  const handleQuickDecision = async (
    applicationId: string,
    status: "under_review" | "accepted" | "waitlisted"
  ) => {
    setDecidingId(applicationId);
    try {
      await decideApplication(applicationId, status);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update application status."
      );
    } finally {
      setDecidingId(null);
    }
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !cohortForm.activityId ||
      !cohortForm.name.trim() ||
      !cohortForm.startDate ||
      !cohortForm.endDate
    ) {
      toast.error("Please fill in activity, cohort name, start date, and end date.");
      return;
    }
    setSavingCohort(true);
    try {
      await createCohort({
        activityId: cohortForm.activityId,
        name: cohortForm.name.trim(),
        startDate: new Date(cohortForm.startDate).toISOString(),
        endDate: new Date(cohortForm.endDate).toISOString(),
        location: cohortForm.location.trim() || "Kigali, Rwanda",
        capacity: Math.max(1, Number(cohortForm.capacity) || 30),
        status: cohortForm.status,
      });
      setCohortModalOpen(false);
      setCohortForm((prev) => ({
        ...prev,
        name: "",
        startDate: "",
        endDate: "",
      }));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create cohort."
      );
    } finally {
      setSavingCohort(false);
    }
  };

  const stats = data?.stats;
  const programNames =
    data?.programs.map((p) => p.name).join(", ") || "Assigned Program";
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Coordinator Dashboard">
        {isLoading && !data ? (
          <CoordinatorDashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Live Database Error Banner (if backend unreachable) */}
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void refresh()}
                  className="border-[#B91C1C]/40 text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Welcome Hero Banner — Deep Navy + Burnt Orange Accent */}
            <div className="rounded-[14px] bg-[#14265B] text-white border-b-4 border-b-[#EF863E] p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2">
                  <span className="inline-flex items-center rounded-full bg-[#EF863E] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                    {programNames}
                  </span>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-white">
                    Welcome,{" "}
                    {user ? `${user.firstName} ${user.lastName}` : "Coordinator"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200">
                    Manage courses, sessions, assessments, learner progress, and certificates for{" "}
                    <strong className="text-white">{programNames}</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Link
                    href={`${portalBase}/programs`}
                    className="inline-flex items-center gap-2 rounded-[10px] bg-[#EF863E] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#D9702A] transition-colors"
                  >
                    <Layers className="h-4 w-4" />
                    <span>Manage Courses</span>
                  </Link>
                  <Link
                    href={`${portalBase}/assessments`}
                    className="inline-flex items-center gap-2 rounded-[10px] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#14265B] hover:bg-slate-100 transition-colors"
                  >
                    <FileCheck className="h-4 w-4 text-[#EF863E]" />
                    <span>Assessments &amp; Grading</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Primary Real-Data KPIs — Rich Mixed Brand Color Cards */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Card className="border border-[#14265B]/20 border-t-4 border-t-[#14265B] bg-[#EEF2FA] dark:bg-slate-900 dark:border-slate-800 shadow-sm">
                <CardContent className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#14265B]/80 dark:text-slate-300">
                      Total Applications
                    </p>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] dark:text-white tabular-nums">
                      {stats?.totalApplications ?? 0}
                    </p>
                    <p className="text-xs font-medium text-[#334155] dark:text-slate-400">
                      {stats?.pendingReviews ?? 0} pending · {stats?.acceptedCount ?? 0} accepted
                    </p>
                  </div>
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#14265B] text-white">
                    <FileCheck className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border border-[#EF863E]/30 border-t-4 border-t-[#EF863E] bg-[#FFF4EB] dark:bg-slate-900 dark:border-slate-800 shadow-sm">
                <CardContent className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A3412] dark:text-orange-300">
                      Enrolled Participants
                    </p>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] dark:text-white tabular-nums">
                      {stats?.totalParticipants ?? 0}
                    </p>
                    <p className="text-xs font-medium text-[#7C2D12]/80 dark:text-slate-400">
                      {stats?.activeParticipants ?? 0} active · {stats?.averageProgressPercent ?? 0}% avg progress
                    </p>
                  </div>
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#EF863E] text-white">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border border-[#047857]/25 border-t-4 border-t-[#047857] bg-[#ECFDF5] dark:bg-slate-900 dark:border-slate-800 shadow-sm">
                <CardContent className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#065F46] dark:text-emerald-300">
                      Cohorts &amp; Mentors
                    </p>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] dark:text-white tabular-nums">
                      {stats?.totalCohorts ?? 0}
                    </p>
                    <p className="text-xs font-medium text-[#065F46]/80 dark:text-slate-400">
                      {stats?.activeCohorts ?? 0} active · {stats?.assignedMentorsCount ?? 0} {stats?.assignedMentorsCount === 1 ? "mentor" : "mentors"}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#047857] text-white">
                    <Users className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border border-[#1D4ED8]/25 border-t-4 border-t-[#1D4ED8] bg-[#EFF6FF] dark:bg-slate-900 dark:border-slate-800 shadow-sm">
                <CardContent className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] dark:text-blue-300">
                      Training Sessions
                    </p>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-[#14265B] dark:text-white tabular-nums">
                      {stats?.upcomingSessionsCount ?? 0}
                    </p>
                    <p className="text-xs font-medium text-[#1E40AF]/80 dark:text-slate-400">
                      {stats?.completedSessionsCount ?? 0} completed · {stats?.attendanceRatePercent ?? 0}% attendance
                    </p>
                  </div>
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#1D4ED8] text-white">
                    <Calendar className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Full Operational Statistics Strip — Bold Left Brand Stripes */}
            <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="border-l-4 border-l-[#14265B] bg-white dark:bg-slate-900 shadow-sm">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#14265B] text-white">
                    <Layers className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      Programs &amp; Activities
                    </p>
                    <p className="text-lg font-bold text-[#14265B] dark:text-white">
                      {stats?.assignedProgramsCount ?? 0} ·{" "}
                      {stats?.activeActivitiesCount ?? 0}/
                      {stats?.activitiesCount ?? 0} active
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-[#EF863E] bg-white dark:bg-slate-900 shadow-sm">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#EF863E] text-white">
                    <Briefcase className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      Opportunities &amp; Courses
                    </p>
                    <p className="text-lg font-bold text-[#14265B] dark:text-white">
                      {stats?.openOpportunities ?? 0} open{" "}
                      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                        / {stats?.totalOpportunities ?? 0} total
                      </span>
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-[#047857] bg-white dark:bg-slate-900 shadow-sm">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#047857] text-white">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      Events &amp; RSVPs
                    </p>
                    <p className="text-lg font-bold text-[#14265B] dark:text-white">
                      {stats?.upcomingEventsCount ?? 0} upcoming{" "}
                      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                        · {stats?.totalEventRsvps ?? 0} RSVPs
                      </span>
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-[#C26227] bg-white dark:bg-slate-900 shadow-sm">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#C26227] text-white">
                    <Megaphone className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      Announcements &amp; Alerts
                    </p>
                    <p className="text-lg font-bold text-[#14265B] dark:text-white">
                      {stats?.announcementsCount ?? 0}{" "}
                      <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                        · {stats?.unreadNotificationsCount ?? 0} unread
                      </span>
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Complete Real-Data Breakdown Strip — Soft Color-Coded Cards */}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                {
                  label: "Pending Review",
                  value: stats?.pendingReviews ?? 0,
                  accent: "text-[#C26227] dark:text-orange-300",
                  surface: "bg-[#FFF4EB] border-[#EF863E]/30 dark:bg-slate-900 dark:border-slate-800",
                },
                {
                  label: "Accepted",
                  value: stats?.acceptedCount ?? 0,
                  accent: "text-[#047857] dark:text-emerald-300",
                  surface: "bg-[#ECFDF5] border-[#047857]/25 dark:bg-slate-900 dark:border-slate-800",
                },
                {
                  label: "Enrolled",
                  value: stats?.enrolledApplicationsCount ?? 0,
                  accent: "text-[#14265B] dark:text-blue-200",
                  surface: "bg-[#EEF2FA] border-[#14265B]/25 dark:bg-slate-900 dark:border-slate-800",
                },
                {
                  label: "Waitlisted",
                  value: stats?.waitlistedCount ?? 0,
                  accent: "text-[#B45309] dark:text-amber-300",
                  surface: "bg-[#FEF3C7] border-[#D97706]/30 dark:bg-slate-900 dark:border-slate-800",
                },
                {
                  label: "Rejected",
                  value: stats?.rejectedCount ?? 0,
                  accent: "text-[#B91C1C] dark:text-red-300",
                  surface: "bg-[#FEF2F2] border-[#DC2626]/25 dark:bg-slate-900 dark:border-slate-800",
                },
                {
                  label: "Attendance",
                  value: `${stats?.attendancePresentCount ?? 0}/${stats?.attendanceTotalRecords ?? 0}`,
                  accent: "text-[#1D4ED8] dark:text-sky-300",
                  surface: "bg-[#EFF6FF] border-[#1D4ED8]/25 dark:bg-slate-900 dark:border-slate-800",
                },
              ].map((item) => (
                <Card key={item.label} className={`border ${item.surface}`}>
                  <CardContent className="p-3.5 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                      {item.label}
                    </p>
                    <p className={`mt-1 text-xl font-bold tabular-nums ${item.accent}`}>
                      {item.value}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Working Quick Actions */}
            <QuickActions
              actions={[
                { label: "Assigned Programs", href: `${portalBase}/programs` },
                { label: "Review Applications", href: `${portalBase}/applications` },
                { label: "Manage Participants", href: `${portalBase}/participants` },
                { label: "Training Sessions", href: `${portalBase}/sessions` },
                { label: "Mentors & Trainers", href: `${portalBase}/mentors` },
                { label: "Events", href: `${portalBase}/events` },
              ]}
            />

            {/* Applications Funnel Chart + Live Actionable Review Queue */}
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Applications by Status"
                description="Applications in your program, by status."
                isEmpty={(stats?.totalApplications ?? 0) === 0}
              >
                <BarChart data={data?.applicationsByStatus ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="status" stroke="#64748B" fontSize={11} />
                  <YAxis stroke="#64748B" fontSize={12} allowDecimals={false} />
                  <ChartTooltip />
                  <Bar dataKey="count" fill="#14265B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ChartCard>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base text-[#14265B]">
                      Pending Review Queue
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Live applications awaiting coordinator action
                    </p>
                  </div>
                  <SecondaryButton size="sm" asChild>
                    <Link href={`${portalBase}/applications`}>View all</Link>
                  </SecondaryButton>
                </CardHeader>
                <CardContent>
                  {!data?.pendingApplications.length ? (
                    <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B]">
                      No pending applications right now.
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {data.pendingApplications.map((app) => (
                        <li
                          key={app.id}
                          className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                href={`${portalBase}/applications/${app.id}`}
                                className="text-sm font-bold text-[#14265B] hover:text-[#C26227] transition-colors"
                              >
                                {app.reference} · {app.applicantName}
                              </Link>
                              <p className="text-xs text-[#64748B] truncate">
                                {app.opportunityTitle} · {app.applicantEmail}
                              </p>
                            </div>
                            <Badge variant="orange">
                              {(app.status || "submitted").replace(/_/g, " ")}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {app.status === "submitted" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={decidingId === app.id}
                                onClick={() =>
                                  void handleQuickDecision(app.id, "under_review")
                                }
                                className="h-7 text-xs"
                              >
                                Start Review
                              </Button>
                            )}
                            {can("applications:approve") && (
                              <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={decidingId === app.id}
                              onClick={() =>
                                void handleQuickDecision(app.id, "accepted")
                              }
                              className="h-7 bg-[#047857] text-white hover:bg-[#065F46] text-xs gap-1"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Accept
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={decidingId === app.id}
                              onClick={() =>
                                void handleQuickDecision(app.id, "waitlisted")
                              }
                              className="h-7 text-xs"
                            >
                              Waitlist
                            </Button>
                              </>
                            )}
                            <Link
                              href={`${portalBase}/applications/${app.id}`}
                              className="ml-auto text-xs font-bold text-[#14265B] hover:text-[#C26227]"
                            >
                              Review →
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Assigned Programs, Activities & Cohorts Live Table */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base text-[#14265B]">
                      Cohorts Capacity &amp; Mentors
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Real enrollment vs capacity across assigned program cohorts
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCohortModalOpen(true)}
                    disabled={!data?.activities?.length}
                    className="gap-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Cohort
                  </Button>
                </CardHeader>
                <CardContent>
                  {!data?.cohorts.length ? (
                    <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-6 text-center text-sm text-[#64748B]">
                      No cohorts created yet. Click <strong>Add Cohort</strong> to
                      create your first live cohort.
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {data.cohorts.map((c) => {
                        const pct = Math.min(
                          100,
                          Math.round((c.enrolledCount / Math.max(1, c.capacity)) * 100)
                        );
                        return (
                          <li
                            key={c.id}
                            className="rounded-[10px] border border-[#E2E8F0] p-3 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#14265B] truncate">
                                  {c.name}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  {c.activityName} · {c.location}
                                </p>
                              </div>
                              <Badge variant="default">{c.status}</Badge>
                            </div>
                            <div className="flex items-center justify-between text-xs text-[#475569]">
                              <span>
                                {c.enrolledCount} / {c.capacity} participants ({pct}%)
                              </span>
                              <span>{c.mentorCount} {c.mentorCount === 1 ? "mentor" : "mentors"}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#EF863E]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base text-[#14265B]">
                      Program Activities &amp; Opportunities
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">
                      Courses and open intakes in your program
                    </p>
                  </div>
                  <SecondaryButton size="sm" asChild>
                    <Link href={`${portalBase}/programs`}>Manage</Link>
                  </SecondaryButton>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Activities ({data?.activities.length ?? 0})
                    </p>
                    {!data?.activities.length ? (
                      <p className="text-xs text-[#64748B]">
                        No activities configured for this program.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {data.activities.map((act) => (
                          <span
                            key={act.id}
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#14265B]"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>{act.name}</span>
                            <span className="text-[10px] font-bold uppercase text-[#64748B]">
                              ({(act.status || "active").replace(/_/g, " ")})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Opportunities ({data?.opportunities.length ?? 0})
                    </p>
                    {!data?.opportunities.length ? (
                      <p className="text-xs text-[#64748B]">
                        No opportunities posted yet for this program.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {data.opportunities.slice(0, 4).map((opp) => (
                          <li
                            key={opp.id}
                            className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[#14265B] truncate">
                                {opp.title}
                              </p>
                              <p className="text-[#64748B]">
                                {opp.applicationCount} applications ·{" "}
                                {opp.category}
                              </p>
                            </div>
                            <Badge
                              variant={opp.status === "open" ? "orange" : "default"}
                            >
                              {opp.status}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Create Cohort Modal (Live POST /api/v1/programs/cohorts) */}
            <Dialog open={cohortModalOpen} onOpenChange={setCohortModalOpen}>
              <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-[#14265B]">
                    <Activity className="h-5 w-5 text-[#EF863E]" />
                    <span>Create New Cohort</span>
                  </DialogTitle>
                  <DialogDescription>
                    Saves right away and sends a
                    Socket.IO update.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleCreateCohort} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cohort-activity">Program Activity</Label>
                    <Select
                      value={cohortForm.activityId}
                      onValueChange={(val) =>
                        setCohortForm((prev) => ({ ...prev, activityId: val }))
                      }
                    >
                      <SelectTrigger id="cohort-activity">
                        <SelectValue placeholder="Select activity" />
                      </SelectTrigger>
                      <SelectContent>
                        {(data?.activities ?? []).map((act) => (
                          <SelectItem key={act.id} value={act.id}>
                            {act.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cohort-name">Cohort Name</Label>
                    <Input
                      id="cohort-name"
                      required
                      placeholder="e.g. Cohort 2026 — Kigali Intake"
                      value={cohortForm.name}
                      onChange={(e) =>
                        setCohortForm((prev) => ({ ...prev, name: e.target.value }))
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="cohort-start">Start Date</Label>
                      <Input
                        id="cohort-start"
                        type="date"
                        required
                        value={cohortForm.startDate}
                        onChange={(e) =>
                          setCohortForm((prev) => ({
                            ...prev,
                            startDate: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cohort-end">End Date</Label>
                      <Input
                        id="cohort-end"
                        type="date"
                        required
                        value={cohortForm.endDate}
                        onChange={(e) =>
                          setCohortForm((prev) => ({
                            ...prev,
                            endDate: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="cohort-location">Location</Label>
                      <Input
                        id="cohort-location"
                        required
                        value={cohortForm.location}
                        onChange={(e) =>
                          setCohortForm((prev) => ({
                            ...prev,
                            location: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cohort-capacity">Capacity</Label>
                      <Input
                        id="cohort-capacity"
                        type="number"
                        min={1}
                        max={500}
                        required
                        value={cohortForm.capacity}
                        onChange={(e) =>
                          setCohortForm((prev) => ({
                            ...prev,
                            capacity: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCohortModalOpen(false)}
                    >
                      Cancel
                    </Button>
                    <PrimaryButton type="submit" loading={savingCohort}>
                      Create Cohort
                    </PrimaryButton>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
