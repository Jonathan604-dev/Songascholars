"use client";

import * as React from "react";
import { Download, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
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
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Event, RoleKey } from "@/types";

export function EventsOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { events, eventRegistrations } = useDepartmentDb();

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Event | null>(null);
  const [regTarget, setRegTarget] = React.useState<Event | null>(null);

  const [title, setTitle] = React.useState("");
  const [category, setCategory] =
    React.useState<Event["category"]>("Community");
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:00");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<Event["mode"]>("in_person");
  const [capacity, setCapacity] = React.useState(60);
  const [status, setStatus] = React.useState<Event["status"]>("upcoming");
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
    setStatus("upcoming");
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
    setStatus(evt.status);
    setCoverImage(evt.coverImage ?? DEFAULT_COVER_FLYER);
    setDescription(evt.description);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !title.trim() || !description.trim()) {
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
          location: location.trim(),
          mode,
          capacity: Number(capacity) || 50,
          status,
          programId: editing?.programId,
          coverImage: coverImage || DEFAULT_COVER_FLYER,
        },
        actor.id
      );
      toast.success(editing ? "Event updated." : "Event published.");
      setEditOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Event>[] = [
    {
      accessorKey: "title",
      header: "Event",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">{row.original.title}</p>
          <p className="text-xs text-[#64748B]">
            {row.original.category} · {row.original.location}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "date",
      header: "Schedule",
      cell: ({ row }) =>
        `${formatDate(row.original.date)} (${row.original.startTime})`,
    },
    {
      accessorKey: "registrations",
      header: "Registrations",
      cell: ({ row }) =>
        `${row.original.registrations} / ${row.original.capacity ?? "—"}`,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openEdit(row.original)}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setRegTarget(row.original)}
          >
            <Users className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            RSVPs
          </Button>
        </div>
      ),
    },
  ];

  const regs = regTarget
    ? eventRegistrations.filter((r) => r.eventId === regTarget.id)
    : [];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Events Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Create, edit, or inspect public Songa events and RSVPs.
            </p>
            <PrimaryButton type="button" onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create Event
            </PrimaryButton>
          </div>

          <DataTable
            data={events}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No events found"
            emptyDescription="Create an event to publish it to /events."
          />

          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Event" : "Create Event"}
                </DialogTitle>
                <DialogDescription>
                  Updates immediately appear on the public /events directory.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField id="ov-evt-title" label="Title" required>
                  <Input
                    id="ov-evt-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </FormField>

                <CoverFlyerPicker
                  id="ov-evt-cover"
                  label="Event Flyer / Cover Image"
                  value={coverImage}
                  onChange={setCoverImage}
                  previewTitle={title || "Event flyer preview"}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="ov-evt-cat" label="Category">
                    <Select
                      value={category}
                      onValueChange={(v) =>
                        setCategory(v as Event["category"])
                      }
                    >
                      <SelectTrigger id="ov-evt-cat">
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
                  <FormField id="ov-evt-stat" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as Event["status"])}
                    >
                      <SelectTrigger id="ov-evt-stat">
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
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="ov-evt-date" label="Date" required>
                    <Input
                      id="ov-evt-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="ov-evt-loc" label="Location" required>
                    <Input
                      id="ov-evt-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="ov-evt-cap" label="Capacity">
                    <Input
                      id="ov-evt-cap"
                      type="number"
                      min={1}
                      value={capacity}
                      onChange={(e) => setCapacity(Number(e.target.value))}
                    />
                  </FormField>
                </div>
                <FormField id="ov-evt-desc" label="Description" required>
                  <Textarea
                    id="ov-evt-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setEditOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Event"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog
            open={Boolean(regTarget)}
            onOpenChange={(next) => !next && setRegTarget(null)}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>RSVPs — {regTarget?.title}</DialogTitle>
                <DialogDescription>
                  {regs.length} people registered.
                </DialogDescription>
              </DialogHeader>
              {regs.length === 0 ? (
                <p className="py-4 text-sm text-[#64748B]">
                  No individual RSVP records logged yet.
                </p>
              ) : (
                <div className="space-y-3">
                  <ul className="max-h-60 divide-y divide-[#E5E7EB] overflow-y-auto text-sm">
                    {regs.map((r) => (
                      <li key={r.id} className="py-2">
                        <p className="font-semibold text-[#14265B]">{r.name}</p>
                        <p className="text-xs text-[#64748B]">{r.email}</p>
                      </li>
                    ))}
                  </ul>
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      exportToCsv("event-rsvps", regs, [
                        { header: "Name", accessor: (x) => x.name },
                        { header: "Email", accessor: (x) => x.email },
                        { header: "Phone", accessor: (x) => x.phone ?? "" },
                      ]);
                      toast.success("Event RSVPs CSV downloaded.");
                    }}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export CSV
                  </SecondaryButton>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
