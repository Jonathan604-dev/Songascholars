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
import { cmsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { endOfDayIso, formatDate } from "@/lib/utils/formatters";
import type { Opportunity } from "@/types";

export default function ContentOpportunitiesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { opportunities, programs, activities } = state.db;

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Opportunity | null>(null);

  const [title, setTitle] = React.useState("");
  const [programId, setProgramId] = React.useState(programs[0]?.id ?? "");
  const [category, setCategory] =
    React.useState<Opportunity["category"]>("Training");
  const [status, setStatus] = React.useState<Opportunity["status"]>("draft");
  const [mode, setMode] = React.useState<Opportunity["mode"]>("in_person");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)
  );
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setProgramId(programs[0]?.id ?? "");
    setCategory("Training");
    setStatus("draft");
    setMode("in_person");
    setLocation("Kigali, Rwanda");
    setSummary("");
    setDescription("");
    setOpen(true);
  };

  const openEdit = (opp: Opportunity) => {
    setEditing(opp);
    setTitle(opp.title);
    setProgramId(opp.programId);
    setCategory(opp.category);
    setStatus(opp.status);
    setMode(opp.mode);
    setLocation(opp.location);
    setDeadline(opp.deadline.slice(0, 10));
    setSummary(opp.summary);
    setDescription(opp.description);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !summary.trim()) {
      toast.error("Title and summary are required.");
      return;
    }
    const matchingAct =
      activities.find((a) => a.programId === programId)?.id ?? "act_bootcamp";
    setSaving(true);
    try {
      const saved = await cmsService.saveOpportunity(
        {
          id: editing?.id,
          slug: editing?.slug,
          title: title.trim(),
          programId,
          activityId: editing?.activityId ?? matchingAct,
          category,
          summary: summary.trim(),
          description: description.trim() || summary.trim(),
          eligibility: editing?.eligibility ?? ["Young Africans aged 15–35"],
          benefits: editing?.benefits ?? ["Structured preparation and mentorship"],
          requirements: editing?.requirements ?? ["Completed online application"],
          ageMin: 15,
          ageMax: 35,
          genderFocus:
            programId === "prg_girls_initiative" ? "female" : "all",
          location,
          mode,
          opensAt: editing?.opensAt ?? new Date().toISOString(),
          deadline: endOfDayIso(deadline),
          status,
        },
        user.id
      );
      toast.success(
        saved.status === "draft" && status !== "draft"
          ? editing
            ? "Saved and sent for review. It appears on the website once a manager or administrator approves it."
            : "Saved as a draft. A coordinator adds its class and lessons before it can open."
          : "Opportunity saved."
      );
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Opportunity, unknown>[] = [
    { accessorKey: "title", header: "Title" },
    {
      id: "program",
      header: "Program",
      accessorFn: (o) =>
        programs.find((p) => p.id === o.programId)?.shortName ?? "Songa",
    },
    { accessorKey: "category", header: "Category" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "deadline",
      header: "Deadline",
      cell: ({ row }) => formatDate(row.original.deadline),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Opportunities CMS">
        <div className="space-y-4">
          <div className="flex justify-end">
            <PrimaryButton size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              <span>Create Opportunity</span>
            </PrimaryButton>
          </div>

          <DataTable
            data={opportunities}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search opportunities..."
            rowActions={(opp) => (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => openEdit(opp)}
              >
                Edit
              </Button>
            )}
          />
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Opportunity" : "Create Opportunity"}
              </DialogTitle>
              <DialogDescription>
                Published opportunities appear on /opportunities and Applicant
                portals.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="op-title" label="Title" required>
                <Input
                  id="op-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="op-prog" label="Program">
                  <Select value={programId} onValueChange={setProgramId}>
                    <SelectTrigger id="op-prog">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {programs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="op-cat" label="Category">
                  <Select
                    value={category}
                    onValueChange={(v) =>
                      setCategory(v as Opportunity["category"])
                    }
                  >
                    <SelectTrigger id="op-cat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        "Training",
                        "Bootcamp",
                        "Mentorship",
                        "School Session",
                        "Volunteer",
                        "Course",
                      ].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="op-stat" label="Status">
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as Opportunity["status"])}
                  >
                    <SelectTrigger id="op-stat">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      {editing && (
                        <>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="closing_soon">Closing soon</SelectItem>
                          <SelectItem value="coming_soon">Coming soon</SelectItem>
                          <SelectItem value="closed">Closed</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="op-mode" label="Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) => setMode(v as Opportunity["mode"])}
                  >
                    <SelectTrigger id="op-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_person">In person</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="op-dl" label="Deadline">
                  <Input
                    id="op-dl"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="op-loc" label="Location">
                <Input
                  id="op-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </FormField>
              <FormField id="op-sum" label="Summary" required>
                <Textarea
                  id="op-sum"
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                />
              </FormField>
              <FormField id="op-desc" label="Description">
                <Textarea
                  id="op-desc"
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
                  Save Opportunity
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
