"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  UserCheck,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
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
import { Textarea } from "@/components/ui/textarea";
import {
  liveCoordinatorApi,
  liveLearningApi,
  type CoordinatorDashboardPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

type LiveSession = NonNullable<
  CoordinatorDashboardPayload["allSessions"]
>[number];

export default function CoordinatorSessionsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [cohortFilter, setCohortFilter] = React.useState<string>("all");

  // Create / Edit dialog state
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LiveSession | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [cohortId, setCohortId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("09:00");
  const [endTime, setEndTime] = React.useState("11:00");
  const [location, setLocation] = React.useState("Songa Hub, Kigali");
  const [meetingLink, setMeetingLink] = React.useState("");
  const [trainerId, setTrainerId] = React.useState<string>("self");
  const [status, setStatus] = React.useState<
    "scheduled" | "completed" | "cancelled" | "rescheduled"
  >("scheduled");
  const [rescheduleReason, setRescheduleReason] = React.useState("");

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = React.useState<LiveSession | null>(
    null
  );
  const [deleting, setDeleting] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const data = await liveCoordinatorApi.getDashboard(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setDashboard(data);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load training sessions from Neon PostgreSQL."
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
      if (ev.entity === "learning" || ev.entity === "programs") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const cohorts = dashboard?.cohorts ?? [];
  const mentors = dashboard?.mentors ?? [];
  const sessions: LiveSession[] =
    dashboard?.allSessions ?? dashboard?.upcomingSessions ?? [];

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (cohortFilter !== "all" && s.cohortId !== cohortFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.cohortName.toLowerCase().includes(q) ||
        (s.location ?? "").toLowerCase().includes(q) ||
        (s.trainerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [sessions, search, statusFilter, cohortFilter]);

  const openNew = () => {
    setEditing(null);
    setCohortId(cohorts[0]?.id ?? "");
    setTitle("");
    setDate(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    setStartTime("09:00");
    setEndTime("11:00");
    setLocation(cohorts[0]?.location || "Songa Hub, Kigali");
    setMeetingLink("");
    setTrainerId("self");
    setStatus("scheduled");
    setRescheduleReason("");
    setOpen(true);
  };

  const openEdit = (session: LiveSession) => {
    setEditing(session);
    setCohortId(session.cohortId);
    setTitle(session.title);
    setDate(String(session.date).slice(0, 10));
    setStartTime(session.startTime);
    setEndTime(session.endTime);
    setLocation(session.location ?? "");
    setMeetingLink(session.meetingLink ?? "");
    setTrainerId(session.trainerId ?? "self");
    setStatus(
      (session.status as
        | "scheduled"
        | "completed"
        | "cancelled"
        | "rescheduled") || "scheduled"
    );
    setRescheduleReason(session.rescheduleReason ?? "");
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) {
      toast.error("Session title and date are required.");
      return;
    }
    if (!editing && !cohortId) {
      toast.error("Please create or select a cohort first.");
      return;
    }
    if (status === "rescheduled" && !rescheduleReason.trim()) {
      toast.error("Please provide a reschedule reason.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await liveLearningApi.updateSession(editing.id, {
          title: title.trim(),
          date,
          startTime,
          endTime,
          ...(location.trim() ? { location: location.trim() } : {}),
          ...(meetingLink.trim() ? { meetingLink: meetingLink.trim() } : {}),
          status,
          ...(rescheduleReason.trim()
            ? { rescheduleReason: rescheduleReason.trim() }
            : {}),
        });
        toast.success("Training session updated in Neon PostgreSQL.");
      } else {
        await liveLearningApi.createSession({
          cohortId,
          title: title.trim(),
          date,
          startTime,
          endTime,
          ...(location.trim() ? { location: location.trim() } : {}),
          ...(meetingLink.trim() ? { meetingLink: meetingLink.trim() } : {}),
          ...(trainerId && trainerId !== "self" ? { trainerId } : {}),
        });
        toast.success("Training session scheduled in Neon PostgreSQL!");
      }
      setOpen(false);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save training session."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    session: LiveSession,
    nextStatus: "completed" | "cancelled" | "scheduled"
  ) => {
    setBusyId(session.id);
    try {
      await liveLearningApi.updateSession(session.id, { status: nextStatus });
      toast.success(`Session marked as ${nextStatus}.`);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update session status."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await liveLearningApi.deleteSession(deleteTarget.id);
      toast.success(`Deleted session "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete session."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Training Sessions">
        <div className="space-y-6">
          {/* Header Banner */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Cohort Training Sessions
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
                  Schedule, reschedule, complete, or cancel live training
                  sessions directly in Neon PostgreSQL across your program
                  cohorts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                <PrimaryButton
                  type="button"
                  size="sm"
                  disabled={cohorts.length === 0}
                  onClick={openNew}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Schedule Session
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Notice if no cohorts exist yet */}
          {!loading && cohorts.length === 0 && (
            <Card className="border-[#EF863E]/40 bg-[#FFF7F0]">
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-[#14265B]">
                  Create at least one cohort under <strong>Assigned Programs</strong>{" "}
                  before scheduling cohort training sessions.
                </p>
                <PrimaryButton size="sm" asChild>
                  <Link href="/coordinator/programs">Create First Cohort</Link>
                </PrimaryButton>
              </CardContent>
            </Card>
          )}

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Sessions
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {sessions.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Scheduled / Upcoming
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {sessions.filter((s) => s.status === "scheduled").length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Completed
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {sessions.filter((s) => s.status === "completed").length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Rescheduled / Cancelled
              </p>
              <p className="mt-1 text-2xl font-bold text-[#64748B]">
                {
                  sessions.filter(
                    (s) =>
                      s.status === "rescheduled" || s.status === "cancelled"
                  ).length
                }
              </p>
            </Card>
          </div>

          {/* Search, Cohort & Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search sessions by title, cohort, trainer, or location..."
                className="max-w-sm bg-white"
              />
              {cohorts.length > 0 && (
                <Select value={cohortFilter} onValueChange={setCohortFilter}>
                  <SelectTrigger className="h-9 w-[200px] bg-white text-xs">
                    <SelectValue placeholder="All Cohorts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Cohorts</SelectItem>
                    {cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All" },
                { key: "scheduled", label: "Scheduled" },
                { key: "completed", label: "Completed" },
                { key: "rescheduled", label: "Rescheduled" },
                { key: "cancelled", label: "Cancelled" },
              ].map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={statusFilter === tab.key ? "default" : "outline"}
                  className={
                    statusFilter === tab.key
                      ? "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                      : ""
                  }
                  onClick={() => setStatusFilter(tab.key)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Sessions List / Skeleton */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="p-5 space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-60" />
                    <Skeleton className="h-6 w-24 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-80" />
                  <Skeleton className="h-8 w-56" />
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <Calendar className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No training sessions scheduled
                </h3>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  Schedule your first cohort workshop or mentoring session so
                  participants and trainers see it in real time.
                </p>
                {cohorts.length > 0 && (
                  <PrimaryButton type="button" size="sm" onClick={openNew}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Schedule First Session
                  </PrimaryButton>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((s) => (
                <Card key={s.id} className="border border-[#E2E8F0] bg-white">
                  <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#14265B]">
                          {s.title}
                        </h3>
                        <StatusBadge status={s.status} />
                      </div>
                      <p className="text-xs font-semibold text-[#D9702A]">
                        Cohort: {s.cohortName}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          {formatDate(s.date)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                          {s.startTime} – {s.endTime}
                        </span>
                        {s.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                            {s.location}
                          </span>
                        )}
                        {s.trainerName && (
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5 text-[#EF863E]" />
                            Trainer: {s.trainerName}
                          </span>
                        )}
                      </div>
                      {s.rescheduleReason && (
                        <p className="text-[11px] font-medium text-[#B45309]">
                          Reschedule note: {s.rescheduleReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {s.meetingLink && (
                        <Button type="button" variant="outline" size="sm" asChild>
                          <a
                            href={s.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Video className="mr-1 h-3.5 w-3.5 text-[#EF863E]" />
                            Join Link
                            <ExternalLink className="ml-1 h-3 w-3" />
                          </a>
                        </Button>
                      )}
                      <Button type="button" variant="outline" size="sm" asChild>
                        <Link href="/coordinator/attendance">
                          <CheckSquare className="mr-1 h-3.5 w-3.5" />
                          Attendance
                        </Link>
                      </Button>
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => openEdit(s)}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </SecondaryButton>
                      {s.status === "scheduled" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyId === s.id}
                            className="bg-[#15803D] text-white hover:bg-[#166534]"
                            onClick={() =>
                              void handleQuickStatus(s, "completed")
                            }
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Complete
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyId === s.id}
                            onClick={() =>
                              void handleQuickStatus(s, "cancelled")
                            }
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5 text-[#D9702A]" />
                            Cancel
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                        onClick={() => setDeleteTarget(s)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Create / Edit Session Dialog */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Training Session" : "Schedule New Session"}
                </DialogTitle>
                <DialogDescription>
                  Saved directly to Neon PostgreSQL and pushed live to cohort
                  members.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                {!editing && (
                  <FormField id="sess-cohort" label="Cohort" required>
                    <Select value={cohortId} onValueChange={setCohortId}>
                      <SelectTrigger id="sess-cohort">
                        <SelectValue placeholder="Select cohort" />
                      </SelectTrigger>
                      <SelectContent>
                        {cohorts.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name} ({c.activityName})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}

                <FormField id="sess-title" label="Session Title" required>
                  <Input
                    id="sess-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Week 2: Public Speaking & Confidence Workshop"
                    required
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="sess-date" label="Date" required>
                    <Input
                      id="sess-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sess-start" label="Start Time" required>
                    <Input
                      id="sess-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="sess-end" label="End Time" required>
                    <Input
                      id="sess-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="sess-loc" label="Location / Room">
                    <Input
                      id="sess-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Songa Hub, Kigali"
                    />
                  </FormField>
                  <FormField id="sess-link" label="Meeting Link (optional)">
                    <Input
                      id="sess-link"
                      type="url"
                      value={meetingLink}
                      onChange={(e) => setMeetingLink(e.target.value)}
                      placeholder="https://meet.google.com/..."
                    />
                  </FormField>
                </div>

                {!editing && mentors.length > 0 && (
                  <FormField id="sess-trainer" label="Assigned Trainer / Mentor">
                    <Select value={trainerId} onValueChange={setTrainerId}>
                      <SelectTrigger id="sess-trainer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="self">
                          Assign to myself ({user?.firstName} {user?.lastName})
                        </SelectItem>
                        {mentors.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.firstName} {m.lastName} ({m.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}

                {editing && (
                  <>
                    <FormField id="sess-status" label="Status">
                      <Select
                        value={status}
                        onValueChange={(v) =>
                          setStatus(
                            v as
                              | "scheduled"
                              | "completed"
                              | "cancelled"
                              | "rescheduled"
                          )
                        }
                      >
                        <SelectTrigger id="sess-status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="scheduled">Scheduled</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="rescheduled">
                            Rescheduled
                          </SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormField>

                    {status === "rescheduled" && (
                      <FormField
                        id="sess-reason"
                        label="Reschedule Reason"
                        required
                      >
                        <Textarea
                          id="sess-reason"
                          rows={2}
                          value={rescheduleReason}
                          onChange={(e) => setRescheduleReason(e.target.value)}
                          placeholder="Explain why the session was moved..."
                          required
                        />
                      </FormField>
                    )}
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton type="submit" loading={saving}>
                    {editing ? "Save Changes" : "Schedule Session"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          {/* Delete Confirmation Dialog */}
          <Dialog
            open={Boolean(deleteTarget)}
            onOpenChange={(v) => {
              if (!v) setDeleteTarget(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-[#B91C1C]">
                  Delete Training Session?
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to permanently delete{" "}
                  <strong>{deleteTarget?.title}</strong> from Neon PostgreSQL?
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={deleting}
                  className="bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? "Deleting..." : "Delete Permanently"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
