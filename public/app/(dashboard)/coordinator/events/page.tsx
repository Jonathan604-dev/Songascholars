"use client";

import * as React from "react";
import {
  CalendarCheck,
  CalendarDays,
  CalendarX,
  Clock,
  Edit3,
  Globe,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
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
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Event } from "@/types";

interface LiveEventRegistration {
  id: string;
  event_id: string;
  name: string;
  email: string;
  phone?: string | null;
  created_at: string;
}

const EVENT_CATEGORIES: Event["category"][] = [
  "Bootcamp",
  "Career Compass",
  "Tech Sisters",
  "Workshop",
  "Community",
  "Info Session",
];

function EventsSkeleton() {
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
      <div className="grid gap-5 md:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="h-44 w-full rounded-none" />
            <CardContent className="space-y-3 pt-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function CoordinatorEventsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);

  const [statusFilter, setStatusFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Create / Edit modal state
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Event | null>(null);
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState<Event["category"]>("Workshop");
  const [description, setDescription] = React.useState("");
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:00");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<Event["mode"]>("in_person");
  const [capacity, setCapacity] = React.useState("60");
  const [status, setStatus] = React.useState<Event["status"]>("upcoming");
  const [programId, setProgramId] = React.useState(scope.programs[0]?.id ?? "");
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [saving, setSaving] = React.useState(false);

  // RSVPs modal
  const [rsvpEvent, setRsvpEvent] = React.useState<Event | null>(null);
  const [rsvps, setRsvps] = React.useState<LiveEventRegistration[]>([]);
  const [loadingRsvps, setLoadingRsvps] = React.useState(false);

  // Delete confirmation & quick-status state
  const [deleteTarget, setDeleteTarget] = React.useState<Event | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const syncWorkspace = React.useCallback(
    async (skipCache = false) => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      if (skipCache) setRefreshing(true);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          user.id,
          skipCache
        );
        if (ws) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            programs: Array.isArray(ws.programs)
              ? (ws.programs as typeof prev.programs)
              : prev.programs,
            events: Array.isArray(ws.events)
              ? (ws.events as typeof prev.events)
              : prev.events,
            eventRegistrations: Array.isArray(ws.eventRegistrations)
              ? (ws.eventRegistrations as typeof prev.eventRegistrations)
              : prev.eventRegistrations,
          }));
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error ? err.message : "Failed to refresh events."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void syncWorkspace(false);
  }, [syncWorkspace]);

  React.useEffect(() => {
    const unsubscribe = subscribeCacheInvalidation((payload) => {
      if (payload.entity === "events" || payload.entity === "programs") {
        void syncWorkspace(true);
      }
    });
    return unsubscribe;
  }, [syncWorkspace]);

  React.useEffect(() => {
    if (!programId && scope.programs[0]?.id) {
      setProgramId(scope.programs[0].id);
    }
  }, [programId, scope.programs]);

  const stats = React.useMemo(() => {
    let upcoming = 0;
    let pastOrCancelled = 0;
    let totalRegistrations = 0;
    for (const ev of scope.events) {
      if (ev.status === "upcoming") upcoming += 1;
      else pastOrCancelled += 1;
      totalRegistrations += Number(ev.registrations ?? 0);
    }
    return {
      total: scope.events.length,
      upcoming,
      totalRegistrations,
      pastOrCancelled,
    };
  }, [scope.events]);

  const filteredEvents = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...scope.events]
      .filter((ev) => (statusFilter === "all" ? true : ev.status === statusFilter))
      .filter((ev) => (modeFilter === "all" ? true : ev.mode === modeFilter))
      .filter((ev) => {
        if (!q) return true;
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.category.toLowerCase().includes(q) ||
          ev.location.toLowerCase().includes(q) ||
          ev.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [scope.events, statusFilter, modeFilter, searchQuery]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Workshop");
    setDescription("");
    setDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    setStartTime("14:00");
    setEndTime("16:00");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setCapacity("60");
    setStatus("upcoming");
    setProgramId(scope.programs[0]?.id ?? "");
    setCoverImage(DEFAULT_COVER_FLYER);
    setOpen(true);
  };

  const openEdit = (evt: Event) => {
    setEditing(evt);
    setTitle(evt.title);
    setCategory(evt.category);
    setDescription(evt.description);
    setDate(evt.date.slice(0, 10));
    setStartTime(evt.startTime);
    setEndTime(evt.endTime);
    setLocation(evt.location);
    setMode(evt.mode === "online" ? "online" : "in_person");
    setCapacity(evt.capacity ? String(evt.capacity) : "");
    setStatus(evt.status);
    setProgramId(evt.programId ?? scope.programs[0]?.id ?? "");
    setCoverImage(evt.coverImage ?? DEFAULT_COVER_FLYER);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !description.trim()) {
      toast.error("Event title and description are required.");
      return;
    }
    if (title.trim().length < 3) {
      toast.error("Event title must be at least 3 characters.");
      return;
    }
    if (description.trim().length < 5) {
      toast.error("Description must be at least 5 characters.");
      return;
    }
    if (!location.trim() || location.trim().length < 2) {
      toast.error("Location or online meeting venue is required.");
      return;
    }

    const parsedCapacity =
      capacity.trim() === "" ? null : Number.parseInt(capacity.trim(), 10);
    if (
      parsedCapacity !== null &&
      (!Number.isFinite(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 10000)
    ) {
      toast.error("Capacity must be a number between 1 and 10,000 (or leave blank).");
      return;
    }

    setSaving(true);
    try {
      const resolvedProgramId = programId || scope.programs[0]?.id;
      const basePayload: Record<string, unknown> = {
        title: title.trim(),
        category,
        description: description.trim(),
        date,
        startTime,
        endTime,
        location: location.trim(),
        mode: mode === "online" ? "online" : "in_person",
        capacity: parsedCapacity,
        status,
        ...(resolvedProgramId ? { programId: resolvedProgramId } : {}),
        ...(coverImage.trim() ? { coverImageUrl: coverImage.trim() } : {}),
      };

      if (editing?.id) {
        await liveCoordinatorApi.updateEvent(editing.id, basePayload);
      } else {
        const cleanSlug = slugify(title) || "songa-event";
        await liveCoordinatorApi.createEvent({
          ...basePayload,
          slug: `${cleanSlug}-${Date.now().toString().slice(-5)}`,
        });
      }

      await invalidateEntityCache("events");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);

      toast.success(
        editing
          ? "Event updated in database."
          : "Event created and published to database."
      );
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    evt: Event,
    nextStatus: "upcoming" | "past" | "cancelled"
  ) => {
    setBusyId(evt.id);
    try {
      await liveCoordinatorApi.updateEvent(evt.id, { status: nextStatus });
      await invalidateEntityCache("events");
      await syncWorkspace(true);
      toast.success(`"${evt.title}" marked as ${nextStatus}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await liveCoordinatorApi.deleteEvent(deleteTarget.id);
      await invalidateEntityCache("events");
      await syncWorkspace(true);
      toast.success(`"${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete event.");
    } finally {
      setBusyId(null);
    }
  };

  const openRsvps = async (evt: Event) => {
    setRsvpEvent(evt);
    setRsvps([]);
    setLoadingRsvps(true);
    try {
      const res = await liveCoordinatorApi.getEventRegistrations<{
        items: LiveEventRegistration[];
      }>(evt.id);
      setRsvps(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load event registrations."
      );
    } finally {
      setLoadingRsvps(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Events">
        {loading && scope.events.length === 0 ? (
          <EventsSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Header Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <PrimaryButton size="sm" onClick={openNew}>
                <Plus className="h-4 w-4" />
                <span>Create Event</span>
              </PrimaryButton>
            </div>

            {/* KPI Counting-Number Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Total Events
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Published for your program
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
                      Upcoming
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.upcoming}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Visible on public /events
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#ECFDF5] text-[#047857]">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Total RSVPs
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {stats.totalRegistrations}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Registered attendees
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#FFF7ED] text-[#C26227]">
                    <Users className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between pt-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                      Past &amp; Cancelled
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#64748B]">
                      {stats.pastOrCancelled}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Archived or cancelled
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#F1F5F9] text-[#64748B]">
                    <CalendarX className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[160px] bg-white">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="past">Past</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={modeFilter} onValueChange={setModeFilter}>
                  <SelectTrigger className="w-[155px] bg-white">
                    <SelectValue placeholder="All modes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All modes</SelectItem>
                    <SelectItem value="in_person">In person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events..."
                  className="bg-white pl-9"
                />
              </div>
            </div>

            {/* Event Cards Grid */}
            {filteredEvents.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EFF6FF] text-[#14265B]">
                    <CalendarDays className="h-6 w-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#14265B]">
                    No events found
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#64748B]">
                    {scope.events.length === 0
                      ? "Create your first program event with a flyer image, schedule, capacity, and venue."
                      : "Try adjusting your status, mode, or search filter."}
                  </p>
                  <div className="mt-4">
                    <PrimaryButton size="sm" onClick={openNew}>
                      <Plus className="h-4 w-4" />
                      <span>Create Event</span>
                    </PrimaryButton>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {filteredEvents.map((evt) => {
                  const isBusy = busyId === evt.id;
                  const regCount = Number(evt.registrations ?? 0);
                  return (
                    <Card
                      key={evt.id}
                      className="flex flex-col overflow-hidden border-[#E5E7EB]"
                    >
                      <CoverFlyerBanner
                        src={evt.coverImage || DEFAULT_COVER_FLYER}
                        alt={evt.title}
                        size="card"
                        className="h-44 rounded-none"
                      />
                      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge status={evt.status} />
                              <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#14265B]">
                                {evt.category}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded bg-[#FFF7ED] px-2 py-0.5 text-xs font-medium text-[#C26227]">
                                {evt.mode === "online" ? (
                                  <Globe className="h-3 w-3" />
                                ) : (
                                  <MapPin className="h-3 w-3" />
                                )}
                                {evt.mode === "online" ? "Online" : "In person"}
                              </span>
                            </div>
                          </div>

                          <h3 className="font-serif text-lg font-bold text-[#14265B]">
                            {evt.title}
                          </h3>
                          <p className="line-clamp-2 text-sm text-[#475569]">
                            {evt.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {formatDate(evt.date)} · {evt.startTime}–{evt.endTime}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {evt.location}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#14265B]">
                              <Users className="h-3.5 w-3.5" />
                              {regCount}
                              {evt.capacity ? ` / ${evt.capacity}` : ""} RSVPs
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void openRsvps(evt)}
                            >
                              <Users className="h-3.5 w-3.5" />
                              <span>RSVPs ({regCount})</span>
                            </Button>
                            <SecondaryButton
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => openEdit(evt)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </SecondaryButton>
                          </div>

                          <div className="flex items-center gap-2">
                            {evt.status === "upcoming" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleQuickStatus(evt, "cancelled")
                                }
                              >
                                Cancel
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleQuickStatus(evt, "upcoming")
                                }
                              >
                                Reopen
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(evt)}
                              aria-label={`Delete ${evt.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Create / Edit Event Dialog */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Program Event" : "Create New Program Event"}
              </DialogTitle>
              <DialogDescription>
                Fill in all event details below. Upcoming events are saved to the database
                and displayed immediately on the public /events page.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4">
              <FormField id="ce-title" label="Event Title" required>
                <Input
                  id="ce-title"
                  placeholder="e.g. Kigali Youth Leadership Summit 2026"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>

              <CoverFlyerPicker
                id="ce-cover"
                label="Event Flyer / Cover Image"
                value={coverImage}
                onChange={setCoverImage}
                previewTitle={title || "Event flyer preview"}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="ce-cat" label="Category" required>
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as Event["category"])}
                  >
                    <SelectTrigger id="ce-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EVENT_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="ce-mode" label="Event Mode" required>
                  <Select
                    value={mode}
                    onValueChange={(v) => setMode(v as Event["mode"])}
                  >
                    <SelectTrigger id="ce-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_person">In person</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="ce-status" label="Status" required>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as Event["status"])}
                  >
                    <SelectTrigger id="ce-status">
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

              {scope.programs.length > 0 && (
                <FormField id="ce-program" label="Program" required>
                  <Select value={programId} onValueChange={setProgramId}>
                    <SelectTrigger id="ce-program">
                      <SelectValue placeholder="Select program" />
                    </SelectTrigger>
                    <SelectContent>
                      {scope.programs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="ce-date" label="Event Date" required>
                  <Input
                    id="ce-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="ce-st" label="Start Time" required>
                  <Input
                    id="ce-st"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="ce-en" label="End Time" required>
                  <Input
                    id="ce-en"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField
                    id="ce-loc"
                    label={
                      mode === "online"
                        ? "Online Platform / Venue"
                        : "Location / Venue"
                    }
                    required
                  >
                    <Input
                      id="ce-loc"
                      placeholder={
                        mode === "online"
                          ? "e.g. Zoom / Google Meet"
                          : "e.g. Kigali Innovation Hub, Rwanda"
                      }
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </FormField>
                </div>
                <FormField
                  id="ce-cap"
                  label="Seat Capacity"
                  hint="Leave blank for unlimited"
                >
                  <Input
                    id="ce-cap"
                    type="number"
                    min={1}
                    max={10000}
                    placeholder="e.g. 100"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                </FormField>
              </div>

              <FormField id="ce-desc" label="Event Description" required>
                <Textarea
                  id="ce-desc"
                  rows={4}
                  placeholder="Describe the agenda, speakers, target audience, and what participants will gain..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  {editing ? "Save Changes" : "Publish Event"}
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Event Registrations / RSVPs Dialog */}
        <Dialog
          open={Boolean(rsvpEvent)}
          onOpenChange={(isOpen) => !isOpen && setRsvpEvent(null)}
        >
          <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Event Registrations</DialogTitle>
              <DialogDescription>
                {rsvpEvent?.title} —{" "}
                {rsvpEvent ? formatDate(rsvpEvent.date) : ""}
              </DialogDescription>
            </DialogHeader>
            {loadingRsvps ? (
              <div className="space-y-2 py-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : rsvps.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#64748B]">
                No registrations recorded for this event yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB]">
                {rsvps.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between gap-1 px-3 py-2.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#14265B]">
                        {r.name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {r.email}
                        {r.phone ? ` · ${r.phone}` : ""}
                      </p>
                    </div>
                    <span className="text-xs text-[#64748B]">
                      {formatDate(r.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Delete Event Confirmation */}
        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(isOpen) => !isOpen && setDeleteTarget(null)}
          variant="destructive"
          title={`Delete "${deleteTarget?.title}"?`}
          description="This permanently removes the event and its registrations from the database."
          confirmLabel="Delete event"
          onConfirm={handleDelete}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
