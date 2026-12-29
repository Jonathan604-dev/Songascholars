"use client";

import * as React from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  List,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { CalendarView } from "@/components/shared/CalendarView";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import {
  BookingFields,
  NO_BOOKING,
  parseSeats,
} from "@/features/live-classes/BookingFields";
import { ClassFeedbackButton, useClassFeedbackTotals } from "@/features/community/StaffClassFeedback";
import { LiveClassButton } from "@/features/live-classes/LiveClassButton";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { TrainingSession } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";

/** A class can only be marked as completed once it has started (Kigali time). */
function hasStarted(s: { date: string; startTime: string }): boolean {
  return Date.now() >= new Date(`${s.date.slice(0, 10)}T${s.startTime.slice(0, 5)}:00+02:00`).getTime();
}

function SessionsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 pt-5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 pt-5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-5 w-72" />
              <Skeleton className="h-4 w-56" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function CoordinatorSessionsPage() {
  const state = useDemoStore();
  const feedbackTotals = useClassFeedbackTotals();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);

  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [cohortFilter, setCohortFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Create session modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [trainerId, setTrainerId] = React.useState(scope.mentors[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:30");
  const [location, setLocation] = React.useState("Kigali Learning Center");
  const [meetingLink, setMeetingLink] = React.useState("");
  const [booking, setBooking] = React.useState(NO_BOOKING);
  const [saving, setSaving] = React.useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<TrainingSession | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [rescheduleStart, setRescheduleStart] = React.useState("14:00");
  const [rescheduleEnd, setRescheduleEnd] = React.useState("16:30");
  const [rescheduleLocation, setRescheduleLocation] = React.useState("");
  const [rescheduleLink, setRescheduleLink] = React.useState("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");
  const [rescheduling, setRescheduling] = React.useState(false);

  // Cancel confirmation & inline status updates
  const [cancelTarget, setCancelTarget] =
    React.useState<TrainingSession | null>(null);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  const userId = user?.id;
  const syncWorkspace = React.useCallback(
    async (skipCache = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      if (skipCache) {
        setRefreshing(true);
      }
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
            cohorts: Array.isArray(ws.cohorts)
              ? (ws.cohorts as typeof prev.cohorts)
              : prev.cohorts,
            trainingSessions: Array.isArray(ws.trainingSessions)
              ? (ws.trainingSessions as typeof prev.trainingSessions)
              : prev.trainingSessions,
            users: Array.isArray(ws.users)
              ? (ws.users as typeof prev.users)
              : prev.users,
          }));
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error ? err.message : "Failed to refresh training sessions."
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
    const unsubscribe = subscribeCacheInvalidation((payload) => {
      if (
        payload.entity === "learning" ||
        payload.entity === "programs" ||
        payload.entity === "cohorts"
      ) {
        void syncWorkspace(true);
      }
    });
    return unsubscribe;
  }, [syncWorkspace]);

  React.useEffect(() => runSoon(() => {
    if (!cohortId && scope.cohorts[0]?.id) {
      setCohortId(scope.cohorts[0].id);
    }
    if (!trainerId && (scope.mentors[0]?.id || user?.id)) {
      setTrainerId(scope.mentors[0]?.id ?? user?.id ?? "");
    }
  }), [cohortId, trainerId, scope.cohorts, scope.mentors, user?.id]);

  const userNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const u of state.db.users) {
      map.set(u.id, `${u.firstName} ${u.lastName}`.trim());
    }
    return map;
  }, [state.db.users]);

  const stats = React.useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    let cancelled = 0;
    for (const s of scope.sessions) {
      if (s.status === "completed") completed += 1;
      else if (s.status === "cancelled") cancelled += 1;
      else scheduled += 1;
    }
    return {
      total: scope.sessions.length,
      scheduled,
      completed,
      cancelled,
    };
  }, [scope.sessions]);

  const filteredSessions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...scope.sessions]
      .filter((s) => (cohortFilter === "all" ? true : s.cohortId === cohortFilter))
      .filter((s) => (statusFilter === "all" ? true : s.status === statusFilter))
      .filter((s) => {
        if (!q) return true;
        const cohortName =
          scope.cohorts.find((c) => c.id === s.cohortId)?.name.toLowerCase() ?? "";
        const trainerName = (userNameMap.get(s.trainerId) ?? "").toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          (s.location ?? "").toLowerCase().includes(q) ||
          cohortName.includes(q) ||
          trainerName.includes(q)
        );
      })
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  }, [scope.sessions, scope.cohorts, cohortFilter, statusFilter, searchQuery, userNameMap]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortId || !title.trim()) {
      toast.error("Cohort and session title are required.");
      return;
    }
    if (title.trim().length < 3) {
      toast.error("Session title must be at least 3 characters.");
      return;
    }
    const trimmedLink = meetingLink.trim();
    if (trimmedLink) {
      try {
        new URL(trimmedLink);
      } catch {
        toast.error("Meeting link must be a valid URL (e.g. https://...).");
        return;
      }
    }

    const seats = parseSeats(booking.seats);
    if (booking.bookingOpen && seats === undefined) {
      toast.error("Places must be a whole number from 1.");
      return;
    }

    setSaving(true);
    try {
      await liveCoordinatorApi.createSession({
        cohortId,
        title: title.trim(),
        date,
        startTime,
        endTime,
        location: location.trim() || "Kigali Learning Center",
        ...(trimmedLink ? { meetingLink: trimmedLink } : {}),
        ...(trainerId ? { trainerId } : {}),
        ...(booking.bookingOpen ? { booking: { seats } } : {}),
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);

      setTitle("");
      setMeetingLink("");
      setBooking(NO_BOOKING);
      setFormOpen(false);
      toast.success("Training session scheduled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not schedule session.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    session: TrainingSession,
    status: "completed" | "cancelled" | "scheduled"
  ) => {
    setUpdatingId(session.id);
    try {
      await liveCoordinatorApi.updateSession(session.id, { status });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);
      if (status === "completed") {
        toast.success(`"${session.title}" marked as completed.`);
      } else if (status === "cancelled") {
        toast.success(`"${session.title}" cancelled.`);
      } else {
        toast.success(`"${session.title}" reopened as scheduled.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update session.");
    } finally {
      setUpdatingId(null);
    }
  };

  const openRescheduleModal = (session: TrainingSession) => {
    setRescheduleTarget(session);
    setRescheduleDate(session.date.slice(0, 10));
    setRescheduleStart(session.startTime);
    setRescheduleEnd(session.endTime);
    setRescheduleLocation(session.location ?? "");
    setRescheduleLink(session.meetingLink ?? "");
    setRescheduleReason(session.rescheduleReason ?? "");
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const trimmedLink = rescheduleLink.trim();
    if (trimmedLink) {
      try {
        new URL(trimmedLink);
      } catch {
        toast.error("Meeting link must be a valid URL (e.g. https://...).");
        return;
      }
    }
    setRescheduling(true);
    try {
      await liveCoordinatorApi.updateSession(rescheduleTarget.id, {
        date: rescheduleDate,
        startTime: rescheduleStart,
        endTime: rescheduleEnd,
        ...(rescheduleLocation.trim()
          ? { location: rescheduleLocation.trim() }
          : {}),
        ...(trimmedLink ? { meetingLink: trimmedLink } : {}),
        status: "rescheduled",
        ...(rescheduleReason.trim()
          ? { rescheduleReason: rescheduleReason.trim() }
          : {}),
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);

      toast.success(`"${rescheduleTarget.title}" rescheduled.`);
      setRescheduleTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reschedule session.");
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Training Sessions">
        {loading && scope.sessions.length === 0 ? (
          <SessionsSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Header Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <PrimaryButton
                size="sm"
                onClick={() => setFormOpen(true)}
                disabled={scope.cohorts.length === 0}
              >
                <Plus className="h-4 w-4" />
                <span>Schedule Session</span>
              </PrimaryButton>
            </div>

            {/* KPI Counting-Number Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Total Sessions
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Across {scope.cohorts.length} cohort
                      {scope.cohorts.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EFF6FF] text-[#14265B]">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Scheduled
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats.scheduled}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Upcoming &amp; rescheduled
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <CalendarClock className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Completed
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.completed}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Delivered training sessions
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Cancelled
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#B91C1C]">
                      {stats.cancelled}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Cancelled sessions
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FEF2F2] text-[#B91C1C]">
                    <XCircle className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Filters & View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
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

                <Select value={cohortFilter} onValueChange={setCohortFilter}>
                  <SelectTrigger className="w-[210px] bg-white">
                    <SelectValue placeholder="All cohorts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All cohorts</SelectItem>
                    {scope.cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[165px] bg-white">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="rescheduled">Rescheduled</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search sessions..."
                  className="bg-white pl-9"
                />
              </div>
            </div>

            {/* Sessions List / Calendar */}
            {filteredSessions.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EFF6FF] text-[#14265B]">
                    <CalendarDays className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    No training sessions found
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B]">
                    {scope.sessions.length === 0
                      ? "Schedule your first training session for a cohort to notify participants and trainers."
                      : "Try clearing or adjusting your cohort, status, or search filter."}
                  </p>
                  {scope.cohorts.length > 0 && (
                    <div className="mt-4">
                      <PrimaryButton size="sm" onClick={() => setFormOpen(true)}>
                        <Plus className="h-4 w-4" />
                        <span>Schedule Session</span>
                      </PrimaryButton>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : view === "calendar" ? (
              <CalendarView
                items={filteredSessions.map((s) => ({
                  id: s.id,
                  title: s.title,
                  date: s.date,
                  timeLabel: s.startTime,
                }))}
              />
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((s) => {
                  const cohort = scope.cohorts.find((c) => c.id === s.cohortId);
                  const trainerName = userNameMap.get(s.trainerId);
                  const isBusy = updatingId === s.id;
                  return (
                    <Card key={s.id}>
                      <CardContent className="flex flex-col justify-between gap-4 pt-5 lg:flex-row lg:items-center">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={s.status} />
                            {cohort && (
                              <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#14265B]">
                                {cohort.name}
                              </span>
                            )}
                          </div>
                          <p className="font-serif text-base font-bold text-[#14265B]">
                            {s.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {formatDate(s.date)} · {s.startTime}–{s.endTime}
                            </span>
                            {s.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {s.location}
                              </span>
                            )}
                            {trainerName && (
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="h-3.5 w-3.5" />
                                Trainer: {trainerName}
                              </span>
                            )}
                            {s.meetingLink && (
                              <a
                                href={s.meetingLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#C26227] hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Join link
                              </a>
                            )}
                          </div>
                          {s.rescheduleReason && (
                            <p className="text-xs text-[#92400E]">
                              Reschedule note: {s.rescheduleReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {s.status !== "cancelled" && <LiveClassButton session={s} />}
                          <ClassFeedbackButton session={s} total={feedbackTotals.get(s.id)} />
                          {(s.status === "scheduled" ||
                            s.status === "rescheduled") && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy || !hasStarted(s)}
                                title={hasStarted(s) ? undefined : "You can do this once the class has started"}
                                onClick={() =>
                                  void handleStatusChange(s, "completed")
                                }
                              >
                                <CheckCircle2 className="h-4 w-4 text-[#047857]" />
                                <span>Mark Completed</span>
                              </Button>
                              <SecondaryButton
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => openRescheduleModal(s)}
                              >
                                <CalendarClock className="h-4 w-4" />
                                <span>Reschedule</span>
                              </SecondaryButton>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => setCancelTarget(s)}
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                          {s.status === "cancelled" && (
                            <SecondaryButton
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStatusChange(s, "scheduled")
                              }
                            >
                              Reopen Session
                            </SecondaryButton>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Schedule Session Dialog */}
        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Cohort Session</DialogTitle>
              <DialogDescription>
                Participants and trainers receive this schedule update immediately.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <FormField id="cs-cohort" label="Cohort" required>
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger id="cs-cohort">
                    <SelectValue placeholder="Select cohort" />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="cs-trainer" label="Trainer / Mentor">
                <Select value={trainerId} onValueChange={setTrainerId}>
                  <SelectTrigger id="cs-trainer">
                    <SelectValue placeholder="Assign trainer" />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.mentors.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.firstName} {m.lastName}
                      </SelectItem>
                    ))}
                    {user && !scope.mentors.some((m) => m.id === user.id) && (
                      <SelectItem value={user.id}>
                        {user.firstName} {user.lastName} (Coordinator)
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="cs-title" label="Session title" required>
                <Input
                  id="cs-title"
                  placeholder="e.g. Executive Communication Workshop"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="cs-date" label="Date" required>
                  <Input
                    id="cs-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="cs-start" label="Start" required>
                  <Input
                    id="cs-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="cs-end" label="End" required>
                  <Input
                    id="cs-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="cs-loc" label="Location">
                <Input
                  id="cs-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </FormField>
              <FormField id="cs-link" label="Meeting link (optional)">
                <Input
                  id="cs-link"
                  type="url"
                  placeholder="https://meet.google.com/..."
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                />
              </FormField>
              <BookingFields idPrefix="cs" value={booking} onChange={setBooking} />
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Session
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Reschedule Session Dialog */}
        <Dialog
          open={Boolean(rescheduleTarget)}
          onOpenChange={(open) => !open && setRescheduleTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reschedule Session</DialogTitle>
              <DialogDescription>
                Update the schedule for &ldquo;{rescheduleTarget?.title}&rdquo;.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleReschedule} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="rs-date" label="New date" required>
                  <Input
                    id="rs-date"
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                  />
                </FormField>
                <FormField id="rs-start" label="Start" required>
                  <Input
                    id="rs-start"
                    type="time"
                    value={rescheduleStart}
                    onChange={(e) => setRescheduleStart(e.target.value)}
                  />
                </FormField>
                <FormField id="rs-end" label="End" required>
                  <Input
                    id="rs-end"
                    type="time"
                    value={rescheduleEnd}
                    onChange={(e) => setRescheduleEnd(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="rs-loc" label="Location">
                <Input
                  id="rs-loc"
                  value={rescheduleLocation}
                  onChange={(e) => setRescheduleLocation(e.target.value)}
                />
              </FormField>
              <FormField id="rs-link" label="Meeting link (optional)">
                <Input
                  id="rs-link"
                  type="url"
                  placeholder="https://meet.google.com/..."
                  value={rescheduleLink}
                  onChange={(e) => setRescheduleLink(e.target.value)}
                />
              </FormField>
              <FormField id="rs-reason" label="Reason for rescheduling">
                <Input
                  id="rs-reason"
                  placeholder="e.g. Room change or trainer availability"
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setRescheduleTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={rescheduling}>
                  Save New Schedule
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Cancel Session Confirmation Dialog */}
        <ConfirmationDialog
          open={Boolean(cancelTarget)}
          onOpenChange={(open) => !open && setCancelTarget(null)}
          variant="destructive"
          title={`Cancel "${cancelTarget?.title}"?`}
          description="Cohort participants and assigned trainers will see this session as cancelled."
          confirmLabel="Cancel session"
          cancelLabel="Keep session"
          onConfirm={async () => {
            if (!cancelTarget) return;
            await handleStatusChange(cancelTarget, "cancelled");
            setCancelTarget(null);
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
