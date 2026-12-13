"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  FileCheck,
  GraduationCap,
  Layers,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  liveCoordinatorApi,
  type CoordinatorDashboardPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function ProgramsPageSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading assigned programs">
      <Card className="border-t-4 border-t-[#EF863E]">
        <CardHeader className="space-y-2">
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-[10px]" />
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-[10px]" />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CoordinatorProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);

  // Create Cohort dialog state
  const [cohortOpen, setCohortOpen] = React.useState(false);
  const [savingCohort, setSavingCohort] = React.useState(false);
  const [cohortActivityId, setCohortActivityId] = React.useState("");
  const [cohortName, setCohortName] = React.useState("");
  const [cohortLocation, setCohortLocation] = React.useState("Kigali, Rwanda");
  const [cohortStartDate, setCohortStartDate] = React.useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [cohortEndDate, setCohortEndDate] = React.useState(() =>
    new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );
  const [cohortCapacity, setCohortCapacity] = React.useState("40");
  const [cohortStatus, setCohortStatus] = React.useState<
    "upcoming" | "in_progress" | "completed"
  >("upcoming");

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      setError(null);
      try {
        const data = await liveCoordinatorApi.getDashboard(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setDashboard(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load assigned programs from database."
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

    const unsub = subscribeCacheInvalidation((event) => {
      if (
        event.entity === "programs" ||
        event.entity === "opportunities" ||
        event.entity === "learning" ||
        event.entity === "applications"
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

  const openNewCohort = (programId: string) => {
    const firstAct = (dashboard?.activities ?? []).find(
      (a) => a.programId === programId
    );
    setCohortActivityId(firstAct?.id ?? "");
    setCohortName("");
    setCohortLocation("Kigali, Rwanda");
    setCohortStartDate(
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    );
    setCohortEndDate(
      new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
    );
    setCohortCapacity("40");
    setCohortStatus("upcoming");
    setCohortOpen(true);
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortActivityId || !cohortName.trim()) {
      toast.error("Activity track and cohort name are required.");
      return;
    }
    setSavingCohort(true);
    try {
      await liveCoordinatorApi.createCohort({
        activityId: cohortActivityId,
        name: cohortName.trim(),
        startDate: `${cohortStartDate}T09:00:00.000Z`,
        endDate: `${cohortEndDate}T17:00:00.000Z`,
        location: cohortLocation.trim() || "Kigali, Rwanda",
        capacity: Math.max(1, Number(cohortCapacity) || 30),
        status: cohortStatus,
      });
      toast.success("Cohort created in Neon PostgreSQL.");
      setCohortOpen(false);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create cohort."
      );
    } finally {
      setSavingCohort(false);
    }
  };

  const programs = dashboard?.programs ?? [];
  const activities = dashboard?.activities ?? [];
  const cohorts = dashboard?.cohorts ?? [];
  const opportunities = dashboard?.opportunities ?? [];
  const applications = dashboard?.applications ?? [];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Assigned Programs">
        {loading && !dashboard ? (
          <ProgramsPageSkeleton />
        ) : error && !dashboard ? (
          <Card className="border-[#B91C1C]/30 bg-[#FEF2F2]">
            <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#B91C1C]">
                  Unable to load assigned programs
                </h2>
                <p className="text-sm text-[#7F1D1D]">{error}</p>
              </div>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => void loadData({ forceRefresh: true })}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" />
                Retry
              </PrimaryButton>
            </CardContent>
          </Card>
        ) : programs.length === 0 ? (
          <EmptyState
            title="No assigned programs"
            description="Programs assigned to your coordinator account in Neon PostgreSQL will appear here."
          />
        ) : (
          <div className="space-y-6">
            {/* Live Sync Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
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
                <span className="text-xs text-[#64748B]">
                  {programs.length} assigned program
                  {programs.length === 1 ? "" : "s"} synced from Neon PostgreSQL
                </span>
              </div>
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
                {refreshing ? "Syncing..." : "Refresh Data"}
              </Button>
            </div>

            {programs.map((program) => {
              const progActs = activities.filter(
                (a) => a.programId === program.id
              );
              const progCohorts = cohorts.filter(
                (c) => c.programId === program.id
              );
              const progCourses = opportunities.filter(
                (o) => o.programId === program.id
              );
              const progApps = applications.filter(
                (a) => a.programId === program.id
              );
              const totalEnrolled = progCohorts.reduce(
                (sum, c) => sum + Number(c.enrolledCount ?? 0),
                0
              );

              return (
                <Card
                  key={program.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-2xl">
                            {program.name}
                          </CardTitle>
                          <StatusBadge status={program.status} />
                        </div>
                        <p className="text-xs font-semibold text-[#D9702A]">
                          Target Audience: {program.audience}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => openNewCohort(program.id)}
                        >
                          <Plus className="mr-1.5 h-4 w-4" />
                          New Cohort
                        </SecondaryButton>
                        <PrimaryButton size="sm" asChild>
                          <Link href="/coordinator/courses">
                            <Plus className="mr-1.5 h-4 w-4" />
                            Post Course
                          </Link>
                        </PrimaryButton>
                      </div>
                    </div>

                    <p className="text-sm text-[#475569]">{program.mission}</p>
                    {program.description &&
                      program.description !== program.mission && (
                        <p className="text-xs text-[#64748B]">
                          {program.description}
                        </p>
                      )}
                  </CardHeader>

                  <CardContent className="space-y-6">
                    {/* Live Program Stats Strip */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                          Tracks
                        </p>
                        <p className="mt-1 text-xl font-bold text-[#14265B]">
                          {progActs.length}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-[#EF863E]" />
                          Courses
                        </p>
                        <p className="mt-1 text-xl font-bold text-[#14265B]">
                          {progCourses.length}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          Cohorts
                        </p>
                        <p className="mt-1 text-xl font-bold text-[#14265B]">
                          {progCohorts.length}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase flex items-center gap-1.5">
                          <GraduationCap className="h-3.5 w-3.5 text-[#EF863E]" />
                          Enrolled
                        </p>
                        <p className="mt-1 text-xl font-bold text-[#14265B]">
                          {totalEnrolled}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase flex items-center gap-1.5">
                          <FileCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                          Applications
                        </p>
                        <p className="mt-1 text-xl font-bold text-[#14265B]">
                          {progApps.length}
                        </p>
                      </div>
                    </div>

                    {/* Program Activities */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Program Activities ({progActs.length})
                      </h3>
                      {progActs.length === 0 ? (
                        <p className="text-xs text-[#64748B]">
                          No activities configured for this program yet.
                        </p>
                      ) : (
                        <div className="grid gap-3 md:grid-cols-2">
                          {progActs.map((act) => (
                            <div
                              key={act.id}
                              className="flex items-start justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-sm"
                            >
                              <div className="space-y-1">
                                <p className="font-bold text-[#14265B]">
                                  {act.name}
                                </p>
                                <p className="text-xs text-[#64748B]">
                                  {act.description}
                                </p>
                                <p className="text-[11px] font-medium text-[#475569] capitalize">
                                  Type: {act.type.replace("_", " ")}
                                  {act.plannedYear
                                    ? ` · Planned ${act.plannedYear}`
                                    : ""}
                                </p>
                              </div>
                              <StatusBadge status={act.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Cohorts & Key Dates */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                          Cohorts &amp; Key Dates ({progCohorts.length})
                        </h3>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openNewCohort(program.id)}
                        >
                          <Plus className="mr-1 h-3.5 w-3.5" />
                          Create Cohort
                        </Button>
                      </div>
                      {progCohorts.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                          No cohorts created yet. Click &ldquo;Create
                          Cohort&rdquo; to schedule your first intake.
                        </div>
                      ) : (
                        <div className="grid gap-3 md:grid-cols-2">
                          {progCohorts.map((c) => {
                            const fillPct = Math.min(
                              100,
                              Math.round(
                                (Number(c.enrolledCount) /
                                  Math.max(1, Number(c.capacity))) *
                                  100
                              )
                            );
                            return (
                              <div
                                key={c.id}
                                className="rounded-[10px] border border-[#E5E7EB] bg-white p-4 space-y-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <span className="font-serif text-sm font-bold text-[#14265B]">
                                      {c.name}
                                    </span>
                                    <p className="text-[11px] text-[#64748B]">
                                      Track: {c.activityName}
                                    </p>
                                  </div>
                                  <StatusBadge status={c.status} />
                                </div>
                                <p className="flex items-center gap-1.5 text-[#64748B]">
                                  <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                                  {formatDate(c.startDate)} –{" "}
                                  {formatDate(c.endDate)}
                                </p>
                                <p className="flex items-center gap-1.5 text-[#64748B]">
                                  <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                                  {c.location}
                                </p>
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[#14265B] font-semibold">
                                    <span className="flex items-center gap-1.5">
                                      <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                                      {c.enrolledCount} / {c.capacity} enrolled
                                    </span>
                                    <span>{c.mentorCount} mentors</span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                                    <div
                                      className="h-full bg-[#EF863E]"
                                      style={{ width: `${fillPct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Posted Courses for this Program */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                          Posted Courses ({progCourses.length})
                        </h3>
                        <Link
                          href="/coordinator/courses"
                          className="text-xs font-bold text-[#14265B] hover:text-[#D9702A]"
                        >
                          Manage Courses
                        </Link>
                      </div>
                      {progCourses.length === 0 ? (
                        <p className="text-xs text-[#64748B]">
                          No courses published yet for {program.shortName}.
                        </p>
                      ) : (
                        <div className="grid gap-2.5 md:grid-cols-2">
                          {progCourses.slice(0, 4).map((opp) => (
                            <div
                              key={opp.id}
                              className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#14265B]">
                                  {opp.title}
                                </p>
                                <p className="text-[#64748B]">
                                  {opp.category} · Deadline{" "}
                                  {formatDate(opp.deadline)} ·{" "}
                                  {opp.applicationCount} applicants
                                </p>
                              </div>
                              <StatusBadge status={opp.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Working Navigation Action Links */}
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E7EB]">
                      <PrimaryButton size="sm" asChild>
                        <Link href="/coordinator/courses">Manage Courses</Link>
                      </PrimaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/applications">
                          Review Applications
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/participants">
                          Manage Participants
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/sessions">
                          Training Sessions
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href="/coordinator/mentors">
                          Mentors &amp; Trainers
                        </Link>
                      </SecondaryButton>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Create Cohort Dialog (writes directly to Neon PostgreSQL) */}
        <Dialog open={cohortOpen} onOpenChange={setCohortOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create New Cohort</DialogTitle>
              <DialogDescription>
                Schedule a new cohort in Neon PostgreSQL for one of your program
                activities.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateCohort} className="space-y-4">
              <FormField
                id="cohort-activity"
                label="Program Activity / Track"
                required
              >
                <Select
                  value={cohortActivityId}
                  onValueChange={setCohortActivityId}
                >
                  <SelectTrigger id="cohort-activity">
                    <SelectValue placeholder="Select activity" />
                  </SelectTrigger>
                  <SelectContent>
                    {activities.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="cohort-name" label="Cohort Name" required>
                <Input
                  id="cohort-name"
                  value={cohortName}
                  onChange={(e) => setCohortName(e.target.value)}
                  placeholder="e.g. Cohort 1 — 2026 Intake"
                  required
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="cohort-start" label="Start Date" required>
                  <Input
                    id="cohort-start"
                    type="date"
                    value={cohortStartDate}
                    onChange={(e) => setCohortStartDate(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="cohort-end" label="End Date" required>
                  <Input
                    id="cohort-end"
                    type="date"
                    value={cohortEndDate}
                    onChange={(e) => setCohortEndDate(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="cohort-location" label="Location" required>
                  <Input
                    id="cohort-location"
                    value={cohortLocation}
                    onChange={(e) => setCohortLocation(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="cohort-capacity" label="Capacity" required>
                  <Input
                    id="cohort-capacity"
                    type="number"
                    min={1}
                    max={500}
                    value={cohortCapacity}
                    onChange={(e) => setCohortCapacity(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="cohort-status" label="Status">
                  <Select
                    value={cohortStatus}
                    onValueChange={(v) =>
                      setCohortStatus(
                        v as "upcoming" | "in_progress" | "completed"
                      )
                    }
                  >
                    <SelectTrigger id="cohort-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upcoming">Upcoming</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCohortOpen(false)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingCohort}>
                  Create Cohort
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
