"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Calendar,
  ExternalLink,
  FileCheck,
  Layers,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Users,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Program } from "@/types";

function ProgramsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading assigned programs">
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="border-t-4 border-t-[#EF863E]">
        <CardHeader className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-[10px]" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CoordinatorProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);

  const [isLoading, setIsLoading] = React.useState(scope.programs.length === 0);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [socketConnected, setSocketConnected] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  // Post Course / Opportunity modal state
  const [courseModalOpen, setCourseModalOpen] = React.useState(false);
  const [targetProgram, setTargetProgram] = React.useState<Program | null>(null);
  const [savingCourse, setSavingCourse] = React.useState(false);
  const [activityId, setActivityId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("Course / Training");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<"in_person" | "online" | "hybrid">("in_person");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [status, setStatus] = React.useState<"open" | "coming_soon" | "draft">("open");

  // Create Cohort modal state
  const [cohortModalOpen, setCohortModalOpen] = React.useState(false);
  const [savingCohort, setSavingCohort] = React.useState(false);
  const [cohortActivityId, setCohortActivityId] = React.useState("");
  const [cohortName, setCohortName] = React.useState("");
  const [cohortStart, setCohortStart] = React.useState("");
  const [cohortEnd, setCohortEnd] = React.useState("");
  const [cohortLocation, setCohortLocation] = React.useState("Kigali, Rwanda");
  const [cohortCapacity, setCohortCapacity] = React.useState("30");

  const syncWorkspace = React.useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean }) => {
      if (!user?.id) {
        setIsLoading(false);
        return;
      }
      if (!opts?.silent) setIsRefreshing(true);
      setError(null);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          user.id,
          Boolean(opts?.forceFresh)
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
          }));
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load program data from Neon PostgreSQL."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void syncWorkspace({ forceFresh: false, silent: true });
  }, [syncWorkspace]);

  React.useEffect(() => {
    if (!user?.id) return;
    const socket = connectRealtimeSocket();
    setSocketConnected(socket.connected);

    const onConnect = () => {
      setSocketConnected(true);
      void syncWorkspace({ forceFresh: true, silent: true });
    };
    const onDisconnect = () => setSocketConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((event) => {
      if (
        event.entity === "programs" ||
        event.entity === "opportunities" ||
        event.entity === "applications" ||
        event.entity === "learning"
      ) {
        void syncWorkspace({ forceFresh: true, silent: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, syncWorkspace]);

  const openPostCourseModal = (program: Program) => {
    const acts = scope.activities.filter((a) => a.programId === program.id);
    setTargetProgram(program);
    setActivityId(acts[0]?.id ?? "");
    setTitle("");
    setCategory(
      program.slug === "girls-initiative"
        ? "Girls Initiative Course"
        : "Leadership Course"
    );
    setSummary("");
    setDescription("");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setAgeMin("15");
    setAgeMax("35");
    setStatus("open");
    setCourseModalOpen(true);
  };

  const openCohortModal = (program: Program) => {
    const acts = scope.activities.filter((a) => a.programId === program.id);
    setTargetProgram(program);
    setCohortActivityId(acts[0]?.id ?? "");
    setCohortName("");
    setCohortStart("");
    setCohortEnd("");
    setCohortLocation("Kigali, Rwanda");
    setCohortCapacity("30");
    setCohortModalOpen(true);
  };

  const handlePostCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !targetProgram ||
      !activityId ||
      !title.trim() ||
      !summary.trim() ||
      !description.trim()
    ) {
      toast.error("Please fill in activity, title, summary, and full description.");
      return;
    }
    setSavingCourse(true);
    try {
      const slug = `${slugify(title)}-${Date.now().toString().slice(-5)}`;
      const nowIso = new Date().toISOString();
      const deadlineIso = new Date(`${deadline}T23:59:59.000Z`).toISOString();

      await liveCoordinatorApi.createOpportunity({
        slug,
        title: title.trim(),
        programId: targetProgram.id,
        activityId,
        category: category.trim() || "Course",
        summary: summary.trim(),
        description: description.trim(),
        eligibility: [
          `Open to applicants aged ${ageMin}–${ageMax}`,
          targetProgram.slug === "girls-initiative"
            ? "Young women and girls across Africa"
            : "Young African scholars committed to leadership",
        ],
        benefits: ["Hands-on mentorship", "Certificate of completion"],
        requirements: ["Completed Songa applicant profile"],
        ageMin: Math.max(15, Math.min(35, Number(ageMin) || 15)),
        ageMax: Math.max(15, Math.min(35, Number(ageMax) || 35)),
        genderFocus: targetProgram.slug === "girls-initiative" ? "female" : "all",
        location: location.trim() || "Kigali, Rwanda",
        mode,
        opensAt: nowIso,
        deadline: deadlineIso,
        status,
      });

      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await syncWorkspace({ forceFresh: true, silent: true });

      toast.success(`Course posted under ${targetProgram.name}!`);
      setCourseModalOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not post course to database."
      );
    } finally {
      setSavingCourse(false);
    }
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortActivityId || !cohortName.trim() || !cohortStart || !cohortEnd) {
      toast.error("Please fill in activity, cohort name, start date, and end date.");
      return;
    }
    setSavingCohort(true);
    try {
      await liveCoordinatorApi.createCohort({
        activityId: cohortActivityId,
        name: cohortName.trim(),
        startDate: new Date(cohortStart).toISOString(),
        endDate: new Date(cohortEnd).toISOString(),
        location: cohortLocation.trim() || "Kigali, Rwanda",
        capacity: Math.max(1, Number(cohortCapacity) || 30),
        status: "upcoming",
      });
      await invalidateEntityCache("programs");
      await syncWorkspace({ forceFresh: true, silent: true });
      toast.success(`Cohort "${cohortName.trim()}" saved to database.`);
      setCohortModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create cohort.");
    } finally {
      setSavingCohort(false);
    }
  };

  const handleToggleOpportunityStatus = async (
    oppId: string,
    currentStatus: string
  ) => {
    const nextStatus = currentStatus === "open" ? "closed" : "open";
    setUpdatingId(oppId);
    try {
      await liveCoordinatorApi.updateOpportunity(oppId, { status: nextStatus });
      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await syncWorkspace({ forceFresh: true, silent: true });
      toast.success(`Course status updated to ${nextStatus}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update course status."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleChangeActivityStatus = async (
    actId: string,
    nextStatus: "active" | "planned" | "completed"
  ) => {
    setUpdatingId(actId);
    try {
      await liveCoordinatorApi.updateActivityStatus(actId, { status: nextStatus });
      await invalidateEntityCache("programs");
      await syncWorkspace({ forceFresh: true, silent: true });
      toast.success(`Activity status updated to ${nextStatus}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update activity status."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const targetActivities = targetProgram
    ? scope.activities.filter((a) => a.programId === targetProgram.id)
    : [];

  const totalEnrolled = scope.cohorts.reduce(
    (sum, c) => sum + c.participantIds.length,
    0
  );
  const totalCapacity = scope.cohorts.reduce((sum, c) => sum + c.capacity, 0);
  const openOppsCount = scope.opportunities.filter(
    (o) => o.status === "open"
  ).length;
  const activeActivitiesCount = scope.activities.filter(
    (a) => a.status === "active"
  ).length;

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Assigned Programs">
        {isLoading && scope.programs.length === 0 ? (
          <ProgramsSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void syncWorkspace({ forceFresh: true })}
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Live Status & Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B]">
                Live courses, activities, and cohorts from Neon PostgreSQL.
              </p>
              <div className="flex flex-wrap items-center gap-2">
              </div>
            </div>

            {/* Real Counting-Number KPI Strip */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Courses &amp; Opportunities
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {scope.opportunities.length}
                    </p>
                    <p className="text-xs text-[#64748B]">{openOppsCount} open now</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Briefcase className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Program Activities
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {scope.activities.length}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {activeActivitiesCount} active
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <Layers className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Cohorts &amp; Seats
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {scope.cohorts.length}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {totalEnrolled} / {totalCapacity} enrolled
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <Users className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Applications
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {scope.applications.length}
                    </p>
                    <p className="text-xs text-[#64748B]">Program intake total</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <FileCheck className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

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
                  const progOpps = scope.opportunities.filter(
                    (o) => o.programId === program.id
                  );

                  return (
                    <Card
                      key={program.id}
                      className="border-t-4 border-t-[#EF863E]"
                    >
                      <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <CardTitle className="text-2xl">
                              {program.name}
                            </CardTitle>
                            <StatusBadge status={program.status} />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <SecondaryButton
                              size="sm"
                              onClick={() => openCohortModal(program)}
                              disabled={progActs.length === 0}
                              className="gap-1.5"
                            >
                              <Plus className="h-4 w-4" />
                              <span>New Cohort</span>
                            </SecondaryButton>
                            <PrimaryButton
                              size="sm"
                              onClick={() => openPostCourseModal(program)}
                              disabled={progActs.length === 0}
                              className="gap-1.5"
                            >
                              <Plus className="h-4 w-4" />
                              <span>Post Course / Opportunity</span>
                            </PrimaryButton>
                          </div>
                        </div>
                        <p className="text-sm text-[#64748B]">
                          {program.mission}
                        </p>
                      </CardHeader>

                      <CardContent className="space-y-6">
                        {/* Posted Courses & Opportunities */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                            Posted Courses &amp; Opportunities ({progOpps.length})
                          </h3>
                          {progOpps.length === 0 ? (
                            <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                              No courses posted yet. Click{" "}
                              <strong>Post Course / Opportunity</strong> to
                              publish one under <strong>{program.name}</strong>.
                            </div>
                          ) : (
                            <div className="grid gap-3 md:grid-cols-2">
                              {progOpps.map((opp) => {
                                const appCount = scope.applications.filter(
                                  (a) => a.opportunityId === opp.id
                                ).length;
                                return (
                                  <div
                                    key={opp.id}
                                    className="rounded-[10px] border border-[#E5E7EB] bg-white p-4 space-y-2 text-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="font-serif text-sm font-bold text-[#14265B]">
                                        {opp.title}
                                      </span>
                                      <StatusBadge status={opp.status} />
                                    </div>
                                    <p className="text-[#64748B] line-clamp-2">
                                      {opp.summary}
                                    </p>
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[#475569]">
                                      <div className="flex flex-wrap items-center gap-3">
                                        <span className="inline-flex items-center gap-1">
                                          <Briefcase className="h-3.5 w-3.5 text-[#EF863E]" />
                                          {opp.category}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                          <FileCheck className="h-3.5 w-3.5 text-[#14265B]" />
                                          {appCount} applications
                                        </span>
                                        {opp.deadline && (
                                          <span className="inline-flex items-center gap-1">
                                            <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                                            Due {formatDate(opp.deadline)}
                                          </span>
                                        )}
                                      </div>

                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={updatingId === opp.id}
                                        onClick={() =>
                                          void handleToggleOpportunityStatus(
                                            opp.id,
                                            opp.status
                                          )
                                        }
                                        className="h-7 text-[11px]"
                                      >
                                        {opp.status === "open"
                                          ? "Close Intake"
                                          : "Reopen Intake"}
                                      </Button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Program Activities */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                            Program Activities ({progActs.length})
                          </h3>
                          <div className="grid gap-3 md:grid-cols-2">
                            {progActs.map((act) => (
                              <div
                                key={act.id}
                                className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3.5 text-sm"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-bold text-[#14265B] flex items-center gap-1.5">
                                      <BookOpen className="h-3.5 w-3.5 text-[#EF863E]" />
                                      <span>{act.name}</span>
                                    </p>
                                    <p className="mt-1 text-xs text-[#64748B]">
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
                                <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2">
                                  <span className="text-[11px] text-[#64748B]">
                                    {act.plannedYear
                                      ? `Planned: ${act.plannedYear}`
                                      : "Live program track"}
                                  </span>
                                  <Select
                                    disabled={updatingId === act.id}
                                    value={act.status}
                                    onValueChange={(val) =>
                                      void handleChangeActivityStatus(
                                        act.id,
                                        val as "active" | "planned" | "completed"
                                      )
                                    }
                                  >
                                    <SelectTrigger className="h-7 w-[122px] bg-white text-[11px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="active">Active</SelectItem>
                                      <SelectItem value="planned">Planned</SelectItem>
                                      <SelectItem value="completed">Completed</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Cohorts */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                            Cohorts &amp; Key Dates ({progCohorts.length})
                          </h3>
                          {progCohorts.length === 0 ? (
                            <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                              No cohorts created yet. Click{" "}
                              <strong>New Cohort</strong> to schedule one.
                            </div>
                          ) : (
                            <div className="grid gap-3 md:grid-cols-2">
                              {progCohorts.map((c) => {
                                const pct = Math.min(
                                  100,
                                  Math.round(
                                    (c.participantIds.length /
                                      Math.max(1, c.capacity)) *
                                      100
                                  )
                                );
                                return (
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
                                      {formatDate(c.startDate)} –{" "}
                                      {formatDate(c.endDate)}
                                    </p>
                                    <p className="flex items-center gap-1.5 text-[#64748B]">
                                      <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                                      {c.location}
                                    </p>
                                    <div className="space-y-1">
                                      <p className="flex items-center justify-between text-[#475569]">
                                        <span className="inline-flex items-center gap-1.5">
                                          <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                                          {c.participantIds.length} / {c.capacity}{" "}
                                          enrolled ({pct}%)
                                        </span>
                                        <span>{c.mentorIds.length} mentors</span>
                                      </p>
                                      <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#EF863E]"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <SecondaryButton size="sm" asChild>
                            <Link href={`${portalBase}/applications`}>
                              Applications
                            </Link>
                          </SecondaryButton>
                          <SecondaryButton size="sm" asChild>
                            <Link href={`${portalBase}/participants`}>
                              Participants
                            </Link>
                          </SecondaryButton>
                          <SecondaryButton size="sm" asChild>
                            <Link href={`${portalBase}/reports`}>
                              Program Reports
                            </Link>
                          </SecondaryButton>
                          <SecondaryButton size="sm" asChild>
                            <Link
                              href={
                                program.slug === "girls-initiative"
                                  ? "/programs/girls-initiative"
                                  : "/programs/leadership-academy"
                              }
                              className="inline-flex items-center gap-1.5"
                            >
                              <span>View Public Program Page</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </SecondaryButton>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Post Course / Opportunity Modal */}
        <Dialog open={courseModalOpen} onOpenChange={setCourseModalOpen}>
          <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                Post Course / Opportunity
              </DialogTitle>
              <DialogDescription>
                Publishes directly to Neon PostgreSQL under{" "}
                <strong>{targetProgram?.name}</strong> and appears on its public
                program page and Opportunities feed.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handlePostCourse} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="opp-act" label="Program Activity" required>
                  <Select value={activityId} onValueChange={setActivityId}>
                    <SelectTrigger id="opp-act">
                      <SelectValue placeholder="Select activity" />
                    </SelectTrigger>
                    <SelectContent>
                      {targetActivities.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="opp-cat" label="Category" required>
                  <Input
                    id="opp-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <FormField
                id="opp-title"
                label="Course / Opportunity Title"
                required
              >
                <Input
                  id="opp-title"
                  placeholder="e.g. Executive Leadership & Public Speaking Cohort"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </FormField>

              <FormField id="opp-summary" label="Short Summary" required>
                <Input
                  id="opp-summary"
                  placeholder="One-sentence summary shown on cards"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  required
                />
              </FormField>

              <FormField id="opp-desc" label="Full Description" required>
                <Textarea
                  id="opp-desc"
                  rows={3}
                  placeholder="Describe curriculum, schedule, and expected outcomes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="opp-loc" label="Location" required>
                  <Input
                    id="opp-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </FormField>

                <FormField id="opp-mode" label="Delivery Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) =>
                      setMode(v as "in_person" | "online" | "hybrid")
                    }
                  >
                    <SelectTrigger id="opp-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_person">In-Person</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="opp-status" label="Status">
                  <Select
                    value={status}
                    onValueChange={(v) =>
                      setStatus(v as "open" | "coming_soon" | "draft")
                    }
                  >
                    <SelectTrigger id="opp-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="coming_soon">Coming Soon</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="opp-deadline" label="Deadline" required>
                  <Input
                    id="opp-deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="opp-min" label="Min Age">
                  <Input
                    id="opp-min"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMin}
                    onChange={(e) => setAgeMin(e.target.value)}
                  />
                </FormField>
                <FormField id="opp-max" label="Max Age">
                  <Input
                    id="opp-max"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMax}
                    onChange={(e) => setAgeMax(e.target.value)}
                  />
                </FormField>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCourseModalOpen(false)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingCourse}>
                  Publish Course
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Create Cohort Modal */}
        <Dialog open={cohortModalOpen} onOpenChange={setCohortModalOpen}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                Create New Cohort
              </DialogTitle>
              <DialogDescription>
                Saves directly to Neon PostgreSQL under{" "}
                <strong>{targetProgram?.name}</strong>.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateCohort} className="space-y-4">
              <FormField id="coh-act" label="Program Activity" required>
                <Select
                  value={cohortActivityId}
                  onValueChange={setCohortActivityId}
                >
                  <SelectTrigger id="coh-act">
                    <SelectValue placeholder="Select activity" />
                  </SelectTrigger>
                  <SelectContent>
                    {targetActivities.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="coh-name" label="Cohort Name" required>
                <Input
                  id="coh-name"
                  placeholder="e.g. Leadership Cohort 2026B"
                  value={cohortName}
                  onChange={(e) => setCohortName(e.target.value)}
                  required
                />
              </FormField>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="coh-start" label="Start Date" required>
                  <Input
                    id="coh-start"
                    type="date"
                    value={cohortStart}
                    onChange={(e) => setCohortStart(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="coh-end" label="End Date" required>
                  <Input
                    id="coh-end"
                    type="date"
                    value={cohortEnd}
                    onChange={(e) => setCohortEnd(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField id="coh-loc" label="Location" required>
                  <Input
                    id="coh-loc"
                    value={cohortLocation}
                    onChange={(e) => setCohortLocation(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="coh-cap" label="Capacity" required>
                  <Input
                    id="coh-cap"
                    type="number"
                    min={1}
                    max={500}
                    value={cohortCapacity}
                    onChange={(e) => setCohortCapacity(e.target.value)}
                    required
                  />
                </FormField>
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
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
