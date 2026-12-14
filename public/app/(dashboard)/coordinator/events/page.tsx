"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { DEFAULT_COVER_FLYER } from "@/components/shared/CoverFlyerBanner";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Event } from "@/types";

export default function CoordinatorEventsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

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
  const [programId, setProgramId] = React.useState(scope.programs[0]?.id ?? "");
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Workshop");
    setDescription("");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setProgramId(scope.programs[0]?.id ?? "");
    setCoverImage(DEFAULT_COVER_FLYER);
    setOpen(true);
  };

  const openEdit = (evt: Event) => {
    setEditing(evt);
    setTitle(evt.title);
    setCategory(evt.category);
    setDescription(evt.description);
    setDate(evt.date);
    setStartTime(evt.startTime);
    setEndTime(evt.endTime);
    setLocation(evt.location);
    setMode(evt.mode);
    setProgramId(evt.programId ?? scope.programs[0]?.id ?? "");
    setCoverImage(evt.coverImage ?? DEFAULT_COVER_FLYER);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !description.trim()) {
      toast.error("Title and description are required.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        slug: editing?.slug ?? `${slugify(title)}-${Date.now().toString().slice(-5)}`,
        title: title.trim(),
        category,
        description: description.trim(),
        date,
        startTime,
        endTime,
        location: location.trim() || "Kigali, Rwanda",
        mode: mode === "online" ? "online" : "in_person",
        capacity: 60,
        status: editing?.status ?? "upcoming",
        ...(programId ? { programId } : {}),
      };

      if (editing?.id) {
        await liveCoordinatorApi.updateEvent(editing.id, payload);
      } else {
        await liveCoordinatorApi.createEvent(payload);
      }
      await invalidateEntityCache("events");
      await invalidateEntityCache("programs");

      const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(user.id, true);
      if (ws && Array.isArray(ws.events)) {
        useDemoStore.getState().updateDb((prev) => ({
          ...prev,
          events: ws.events as typeof prev.events,
        }));
      }

      toast.success(editing ? "Event updated in database." : "Event published to database.");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Event, unknown>[] = [
    { accessorKey: "title", header: "Event" },
    { accessorKey: "category", header: "Category" },
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    { accessorKey: "mode", header: "Mode" },
    {
      accessorKey: "registrations",
      header: "Registrations",
      cell: ({ row }) =>
        `${row.original.registrations}${row.original.capacity ? ` / ${row.original.capacity}` : ""}`,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Events">
        <div className="space-y-4">
          <div className="flex justify-end">
            <PrimaryButton size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              <span>Create Event</span>
            </PrimaryButton>
          </div>

          <DataTable
            data={scope.events}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search events..."
            rowActions={(evt) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openEdit(evt)}
              >
                Edit
              </Button>
            )}
          />
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Program Event" : "Create Program Event"}
              </DialogTitle>
              <DialogDescription>
                Published upcoming events appear on the public /events page.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="ce-title" label="Event title" required>
                <Input
                  id="ce-title"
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
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="ce-cat" label="Category">
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as Event["category"])}
                  >
                    <SelectTrigger id="ce-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        "Bootcamp",
                        "Career Compass",
                        "Tech Sisters",
                        "Workshop",
                        "Community",
                        "Info Session",
                      ].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="ce-mode" label="Mode">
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
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="ce-date" label="Date">
                  <Input
                    id="ce-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="ce-st" label="Start">
                  <Input
                    id="ce-st"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="ce-en" label="End">
                  <Input
                    id="ce-en"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="ce-loc" label="Location">
                <Input
                  id="ce-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </FormField>
              <FormField id="ce-desc" label="Description" required>
                <Textarea
                  id="ce-desc"
                  rows={3}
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
                  Save Event
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
