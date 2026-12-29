"use client";

import * as React from "react";
import { Download, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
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
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Event } from "@/types";

export default function ContentEventsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { events, eventRegistrations } = state.db;

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Event | null>(null);
  const [regTarget, setRegTarget] = React.useState<Event | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<Event | null>(null);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState<Event["category"]>("Community");
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:00");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<Event["mode"]>("in_person");
  const [capacity, setCapacity] = React.useState(60);
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Community");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setCapacity(60);
    setCoverImage(DEFAULT_COVER_FLYER);
    setDescription("");
    setEditOpen(true);
  };

  const openEdit = (evt: Event) => {
    setEditing(evt);
    setTitle(evt.title);
    setCategory(evt.category);
    setDate(evt.date);
    setStartTime(evt.startTime);
    setEndTime(evt.endTime);
    setLocation(evt.location);
    setMode(evt.mode);
    setCapacity(evt.capacity ?? 60);
    setCoverImage(evt.coverImage ?? DEFAULT_COVER_FLYER);
    setDescription(evt.description);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !description.trim()) {
      toast.error("Title and description are required.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveEvent(
        {
          id: editing?.id,
          slug: editing?.slug ?? `${slugify(title)}-${Date.now()}`,
          title: title.trim(),
          category,
          description: description.trim(),
          date,
          startTime,
          endTime,
          location,
          mode,
          capacity,
          status: editing?.status ?? "upcoming",
          coverImage: coverImage || DEFAULT_COVER_FLYER,
        },
        user.id
      );
      toast.success(editing ? "Event updated." : "Event published.");
      setEditOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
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

  const targetRegs = regTarget
    ? eventRegistrations.filter((r) => r.eventId === regTarget.id)
    : [];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Events CMS">
        <div className="space-y-4">
          <div className="flex justify-end">
            <PrimaryButton size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              <span>Create Event</span>
            </PrimaryButton>
          </div>

          <DataTable
            data={events}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search events..."
            rowActions={(evt) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRegTarget(evt)}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Registrations</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEdit(evt)}
                >
                  Edit
                </Button>
                {evt.status === "upcoming" && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setCancelTarget(evt)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            )}
          />
        </div>

        {/* Create/Edit Event */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Event" : "Create Event"}</DialogTitle>
              <DialogDescription>
                Changes appear on the public /events listing immediately.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="evc-title" label="Event title" required>
                <Input
                  id="evc-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <CoverFlyerPicker
                id="evc-cover"
                label="Event Flyer / Cover Image"
                value={coverImage}
                onChange={setCoverImage}
                previewTitle={title || "Event flyer preview"}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="evc-cat" label="Category">
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as Event["category"])}
                  >
                    <SelectTrigger id="evc-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        "Info Session",
                        "Bootcamp",
                        "Career Compass",
                        "Tech Sisters",
                        "Workshop",
                        "Community",
                      ].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="evc-mode" label="Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) => setMode(v as Event["mode"])}
                  >
                    <SelectTrigger id="evc-mode">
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
                <FormField id="evc-date" label="Date">
                  <Input
                    id="evc-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="evc-st" label="Start">
                  <Input
                    id="evc-st"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="evc-en" label="End">
                  <Input
                    id="evc-en"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="evc-loc" label="Location">
                  <Input
                    id="evc-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </FormField>
                <FormField id="evc-cap" label="Capacity">
                  <Input
                    id="evc-cap"
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value) || 50)}
                  />
                </FormField>
              </div>
              <FormField id="evc-desc" label="Description" required>
                <Textarea
                  id="evc-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setEditOpen(false)}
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

        {/* Registrations Dialog */}
        <Dialog
          open={Boolean(regTarget)}
          onOpenChange={(open) => !open && setRegTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Registrations · {regTarget?.title}</DialogTitle>
              <DialogDescription>
                Recorded signups ({targetRegs.length} detailed entries).
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {targetRegs.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No individual form submissions recorded yet for this event.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {targetRegs.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-[8px] bg-[#F5F6FA] px-3 py-2"
                    >
                      <strong className="text-[#14265B]">{r.name}</strong> ·{" "}
                      {r.email}
                    </li>
                  ))}
                </ul>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  exportToCsv("event-registrations", targetRegs, [
                    { header: "Name", accessor: (r) => r.name },
                    { header: "Email", accessor: (r) => r.email },
                    { header: "Phone", accessor: (r) => r.phone ?? "" },
                    { header: "Registered At", accessor: (r) => r.createdAt },
                  ])
                }
              >
                <Download className="h-4 w-4" />
                <span>Export Registrations CSV</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(cancelTarget)}
          onOpenChange={(open) => !open && setCancelTarget(null)}
          variant="destructive"
          title={`Cancel event "${cancelTarget?.title}"?`}
          description="Marks this event as cancelled on the public schedule."
          confirmLabel="Cancel event"
          cancelLabel="Keep event"
          onConfirm={async () => {
            if (!user || !cancelTarget) return;
            await operationsService.saveEvent(
              { ...cancelTarget, status: "cancelled" },
              user.id
            );
            toast.success("Event marked cancelled.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
