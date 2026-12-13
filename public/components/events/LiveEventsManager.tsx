"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  MapPin,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Users,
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
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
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
import { Textarea } from "@/components/ui/textarea";
import {
  liveCoordinatorApi,
  liveEventsApi,
  type CoordinatorDashboardPayload,
  type LiveCmsEvent,
  type LiveEventRegistration,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey } from "@/types";

function slugifyTitle(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return base || `event-${Date.now()}`;
}

export function LiveEventsManager({
  role,
}: {
  role: Extract<RoleKey, "coordinator" | "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [events, setEvents] = React.useState<LiveCmsEvent[]>([]);
  const [programs, setPrograms] = React.useState<
    CoordinatorDashboardPayload["programs"]
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  // Create / Edit modal state
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LiveCmsEvent | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("Workshop");
  const [programId, setProgramId] = React.useState<string>("org_wide");
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("10:00");
  const [endTime, setEndTime] = React.useState("12:30");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<"in_person" | "online">("in_person");
  const [capacity, setCapacity] = React.useState("100");
  const [status, setStatus] = React.useState<"upcoming" | "past" | "cancelled">(
    "upcoming"
  );
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [description, setDescription] = React.useState("");

  // Inspect & RSVPs modal state
  const [inspectEvent, setInspectEvent] = React.useState<LiveCmsEvent | null>(
    null
  );
  const [registrations, setRegistrations] = React.useState<
    LiveEventRegistration[]
  >([]);
  const [loadingRegs, setLoadingRegs] = React.useState(false);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = React.useState<LiveCmsEvent | null>(
    null
  );
  const [deleting, setDeleting] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const [evRes, dashRes] = await Promise.all([
          liveEventsApi.list(user.id, Boolean(opts?.forceRefresh)),
          liveCoordinatorApi.getDashboard(user.id, Boolean(opts?.forceRefresh)),
        ]);
        const assignedPrograms = dashRes?.programs ?? [];
        setPrograms(assignedPrograms);

        const allEvents = Array.isArray(evRes?.items) ? evRes.items : [];
        if (role === "coordinator" && assignedPrograms.length > 0) {
          const assignedIds = new Set(assignedPrograms.map((p) => p.id));
          setEvents(
            allEvents.filter(
              (ev) => !ev.program_id || assignedIds.has(ev.program_id)
            )
          );
        } else {
          setEvents(allEvents);
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load events from Neon PostgreSQL."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id, role]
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
      if (ev.entity === "events" || ev.entity === "programs") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        (ev.program_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Workshop");
    setProgramId(programs[0]?.id ?? "org_wide");
    setDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setStartTime("10:00");
    setEndTime("12:30");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setCapacity("100");
    setStatus("upcoming");
    setCoverImage(DEFAULT_COVER_FLYER);
    setDescription("");
    setOpen(true);
  };

  const openEdit = (ev: LiveCmsEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setCategory(ev.category);
    setProgramId(ev.program_id ?? "org_wide");
    setDate(String(ev.date).slice(0, 10));
    setStartTime(ev.start_time);
    setEndTime(ev.end_time);
    setLocation(ev.location);
    setMode(ev.mode);
    setCapacity(ev.capacity ? String(ev.capacity) : "");
    setStatus(ev.status);
    setCoverImage(
      ev.resolved_cover_image_url || ev.cover_image_url || DEFAULT_COVER_FLYER
    );
    setDescription(ev.description);
    setOpen(true);
  };

  const openDuplicate = (ev: LiveCmsEvent) => {
    setEditing(null);
    setTitle(`${ev.title} (Copy)`);
    setCategory(ev.category);
    setProgramId(ev.program_id ?? "org_wide");
    setDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setStartTime(ev.start_time);
    setEndTime(ev.end_time);
    setLocation(ev.location);
    setMode(ev.mode);
    setCapacity(ev.capacity ? String(ev.capacity) : "");
    setStatus("upcoming");
    setCoverImage(
      ev.resolved_cover_image_url || ev.cover_image_url || DEFAULT_COVER_FLYER
    );
    setDescription(ev.description);
    setOpen(true);
  };

  const openInspect = async (ev: LiveCmsEvent) => {
    setInspectEvent(ev);
    setRegistrations([]);
    if (!user?.id) return;
    setLoadingRegs(true);
    try {
      const res = await liveEventsApi.listRegistrations(user.id, ev.id);
      setRegistrations(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // Non-fatal
    } finally {
      setLoadingRegs(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || description.trim().length < 5) {
      toast.error("Event title and description (min 5 characters) are required.");
      return;
    }
    setSaving(true);
    try {
      const capNum = Number(capacity);
      const payload: Record<string, unknown> = {
        slug: editing?.slug ?? `${slugifyTitle(title)}-${Date.now().toString(36)}`,
        title: title.trim(),
        category,
        description: description.trim(),
        date,
        startTime,
        endTime,
        location: location.trim() || "Kigali, Rwanda",
        mode,
        status,
        coverImageUrl: coverImage || DEFAULT_COVER_FLYER,
        ...(capNum > 0 ? { capacity: capNum } : {}),
        ...(programId && programId !== "org_wide" ? { programId } : {}),
      };

      if (editing) {
        await liveEventsApi.update(editing.id, payload);
        toast.success("Event updated in Neon PostgreSQL.");
      } else {
        await liveEventsApi.create(payload);
        toast.success("Event published to Neon PostgreSQL and live on /events!");
      }
      setOpen(false);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save event."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    ev: LiveCmsEvent,
    nextStatus: "upcoming" | "past" | "cancelled"
  ) => {
    setBusyId(ev.id);
    try {
      await liveEventsApi.update(ev.id, { status: nextStatus });
      toast.success(`Event marked as ${nextStatus}.`);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update event status."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await liveEventsApi.remove(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}" from Neon PostgreSQL.`);
      setDeleteTarget(null);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete event."
      );
    } finally {
      setDeleting(false);
    }
  };

  const totalRsvps = events.reduce(
    (sum, ev) => sum + Number(ev.registrations_count ?? 0),
    0
  );

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Events Management">
        <div className="space-y-6">
          {/* Header Action Bar */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Program &amp; Community Events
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
                  Create, edit, publish, and manage events with cover flyers in
                  Neon PostgreSQL. Published events sync immediately to /events
                  and the landing page.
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
                <PrimaryButton type="button" size="sm" onClick={openNew}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create New Event
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Events
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {events.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Upcoming
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {events.filter((e) => e.status === "upcoming").length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total RSVPs
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {totalRsvps}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Past / Cancelled
              </p>
              <p className="mt-1 text-2xl font-bold text-[#64748B]">
                {
                  events.filter(
                    (e) => e.status === "past" || e.status === "cancelled"
                  ).length
                }
              </p>
            </Card>
          </div>

          {/* Search & Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events by title, category, or location..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All" },
                { key: "upcoming", label: "Upcoming" },
                { key: "past", label: "Past" },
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

          {/* Events Grid / Skeleton */}
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card key={idx} className="overflow-hidden">
                  <Skeleton className="h-36 w-full rounded-none" />
                  <CardContent className="p-5 space-y-3">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <Calendar className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No events found
                </h3>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  Click &ldquo;Create New Event&rdquo; to publish a workshop,
                  info session, or community gathering with a cover flyer.
                </p>
                <PrimaryButton type="button" size="sm" onClick={openNew}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create First Event
                </PrimaryButton>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((ev) => (
                <Card
                  key={ev.id}
                  className="flex flex-col justify-between overflow-hidden border border-[#E2E8F0] bg-white"
                >
                  <div>
                    <CoverFlyerBanner
                      src={ev.resolved_cover_image_url || ev.cover_image_url}
                      alt={ev.title}
                      size="card"
                      topLeftSlot={
                        <span className="rounded-full bg-[#14265B] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {ev.category}
                        </span>
                      }
                    />
                    <CardHeader className="pb-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#D9702A]">
                          {ev.program_short_name || "Songa Community"}
                        </span>
                        <StatusBadge status={ev.status} />
                      </div>
                      <CardTitle className="text-base leading-snug text-[#14265B]">
                        {ev.title}
                      </CardTitle>
                    </CardHeader>
                  </div>

                  <CardContent className="space-y-4 text-xs text-[#64748B]">
                    <p className="line-clamp-2 text-[#334155]">
                      {ev.description}
                    </p>
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                        {formatDate(ev.date)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                        {ev.start_time} – {ev.end_time}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                        {ev.location} ({ev.mode.replace("_", " ")})
                      </p>
                      <p className="flex items-center gap-1.5 font-bold text-[#14265B]">
                        <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                        {ev.registrations_count}
                        {ev.capacity ? ` / ${ev.capacity}` : ""} RSVPs
                      </p>
                    </div>

                    {/* Full CRUD Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#E5E7EB]">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openInspect(ev)}
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        RSVPs
                      </Button>
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => openEdit(ev)}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </SecondaryButton>
                      {ev.status === "upcoming" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === ev.id}
                          onClick={() => void handleQuickStatus(ev, "past")}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-[#15803D]" />
                          Mark Past
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === ev.id}
                          onClick={() => void handleQuickStatus(ev, "upcoming")}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5 text-[#D9702A]" />
                          Reopen
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDuplicate(ev)}
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Copy
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                        onClick={() => setDeleteTarget(ev)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                      <Button type="button" variant="ghost" size="sm" asChild>
                        <Link href={`/events/${ev.slug}`} target="_blank">
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Public
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Create / Edit Event Dialog */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Event" : "Create New Event"}
                </DialogTitle>
                <DialogDescription>
                  Complete event details and cover flyer — saved directly to
                  Neon PostgreSQL.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField id="ev-title" label="Event Title" required>
                  <Input
                    id="ev-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Songa Career Compass Info Session"
                    required
                  />
                </FormField>

                <CoverFlyerPicker
                  id="ev-cover"
                  label="Event Cover Flyer Image"
                  value={coverImage}
                  onChange={setCoverImage}
                  previewTitle={title || "Event cover flyer"}
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="ev-program" label="Program Scope">
                    <Select value={programId} onValueChange={setProgramId}>
                      <SelectTrigger id="ev-program">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="org_wide">
                          Songa Community (All)
                        </SelectItem>
                        {programs.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="ev-cat" label="Category">
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="ev-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "Workshop",
                          "Info Session",
                          "Bootcamp",
                          "Networking",
                          "Community",
                          "Graduation",
                        ].map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="ev-status" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        setStatus(v as "upcoming" | "past" | "cancelled")
                      }
                    >
                      <SelectTrigger id="ev-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upcoming">Upcoming</SelectItem>
                        <SelectItem value="past">Past</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="ev-date" label="Date" required>
                    <Input
                      id="ev-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="ev-start" label="Start Time" required>
                    <Input
                      id="ev-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="ev-end" label="End Time" required>
                    <Input
                      id="ev-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="ev-loc" label="Location" required>
                    <Input
                      id="ev-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="ev-mode" label="Mode">
                    <Select
                      value={mode}
                      onValueChange={(v) =>
                        setMode(v as "in_person" | "online")
                      }
                    >
                      <SelectTrigger id="ev-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in_person">In-Person</SelectItem>
                        <SelectItem value="online">Online</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="ev-cap" label="Capacity">
                    <Input
                      id="ev-cap"
                      type="number"
                      min={1}
                      max={10000}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                      placeholder="e.g. 100"
                    />
                  </FormField>
                </div>

                <FormField id="ev-desc" label="Event Description" required>
                  <Textarea
                    id="ev-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Agenda, speakers, who should attend, and how to prepare..."
                    required
                  />
                </FormField>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton type="submit" loading={saving}>
                    {editing ? "Save Changes" : "Publish Event"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          {/* Inspect Event & Live RSVPs Modal */}
          <Dialog
            open={Boolean(inspectEvent)}
            onOpenChange={(v) => {
              if (!v) setInspectEvent(null);
            }}
          >
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              {inspectEvent && (
                <>
                  <DialogHeader>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={inspectEvent.status} />
                      <span className="text-xs font-bold text-[#D9702A]">
                        {inspectEvent.category}
                      </span>
                    </div>
                    <DialogTitle className="text-xl text-[#14265B]">
                      {inspectEvent.title}
                    </DialogTitle>
                    <DialogDescription>
                      {formatDate(inspectEvent.date)} ·{" "}
                      {inspectEvent.start_time}–{inspectEvent.end_time} ·{" "}
                      {inspectEvent.location}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 text-xs text-[#334155]">
                    <p className="whitespace-pre-line leading-relaxed">
                      {inspectEvent.description}
                    </p>
                    <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                      <p className="font-bold text-[#14265B]">
                        Live RSVPs ({registrations.length})
                      </p>
                      {loadingRegs ? (
                        <Skeleton className="h-16 w-full" />
                      ) : registrations.length === 0 ? (
                        <p className="text-[#64748B]">
                          No attendee RSVPs recorded yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {registrations.map((reg) => (
                            <div
                              key={reg.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                            >
                              <div>
                                <p className="font-bold text-[#14265B]">
                                  {reg.name}
                                </p>
                                <p className="text-[#64748B]">
                                  {reg.email}
                                  {reg.phone ? ` · ${reg.phone}` : ""}
                                </p>
                              </div>
                              <span className="text-[11px] text-[#64748B]">
                                {formatDate(reg.created_at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Delete Event Confirmation Dialog */}
          <Dialog
            open={Boolean(deleteTarget)}
            onOpenChange={(v) => {
              if (!v) setDeleteTarget(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-[#B91C1C]">
                  Delete Event?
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
