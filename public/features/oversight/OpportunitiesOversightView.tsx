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
import { formatDate } from "@/lib/utils/formatters";
import type { Opportunity, RoleKey } from "@/types";

export function OpportunitiesOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { opportunities, programs, activities } = state.db;

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Opportunity | null>(null);

  const [title, setTitle] = React.useState("");
  const [programId, setProgramId] = React.useState(programs[0]?.id ?? "");
  const [category, setCategory] =
    React.useState<Opportunity["category"]>("Training");
  const [status, setStatus] = React.useState<Opportunity["status"]>("open");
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
    setStatus("open");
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
    if (!actor || !title.trim() || !summary.trim()) {
      toast.error("Title and summary are required.");
      return;
    }
    const matchingAct =
      activities.find((a) => a.programId === programId)?.id ?? "act_bootcamp";
    setSaving(true);
    try {
      await cmsService.saveOpportunity(
        {
          id: editing?.id,
          slug: editing?.slug,
          title: title.trim(),
          programId,
          activityId: editing?.activityId ?? matchingAct,
          category,
          status,
          mode,
          location: location.trim(),
          deadline: `${deadline}T23:59:59Z`,
          summary: summary.trim(),
          description: description.trim() || summary.trim(),
          eligibility: editing?.eligibility ?? [
            "Young Africans aged 15–35 committed to active preparation.",
          ],
          benefits: editing?.benefits ?? [
            "Structured preparation and mentorship",
          ],
          requirements: editing?.requirements ?? ["Completed online application"],
          ageMin: editing?.ageMin ?? 15,
          ageMax: editing?.ageMax ?? 35,
          genderFocus:
            editing?.genderFocus ??
            (programId === "prg_girls_initiative" ? "female" : "all"),
          opensAt: editing?.opensAt ?? new Date().toISOString(),
        },
        actor.id
      );
      toast.success(editing ? "Opportunity updated." : "Opportunity created.");
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Opportunity>[] = [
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
    {
      id: "actions",
      header: "Action",
      cell: ({ row }) => (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => openEdit(row.original)}
        >
          Edit
        </Button>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Opportunities Management">
        <div className="space-y-6">
          <div className="flex justify-end">
            <PrimaryButton type="button" size="sm" onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Opportunity
            </PrimaryButton>
          </div>

          <DataTable
            data={opportunities}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search opportunities..."
          />

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Opportunity" : "Create Opportunity"}
                </DialogTitle>
                <DialogDescription>
                  Updates public /opportunities and Applicant portals.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-3">
                <FormField id="ov-opp-title" label="Title" required>
                  <Input
                    id="ov-opp-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </FormField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="ov-opp-prog" label="Program">
                    <Select value={programId} onValueChange={setProgramId}>
                      <SelectTrigger id="ov-opp-prog">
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
                  <FormField id="ov-opp-stat" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        setStatus(v as Opportunity["status"])
                      }
                    >
                      <SelectTrigger id="ov-opp-stat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="closing_soon">
                          Closing Soon
                        </SelectItem>
                        <SelectItem value="coming_soon">Coming Soon</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="ov-opp-loc" label="Location">
                    <Input
                      id="ov-opp-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ov-opp-dl" label="Deadline">
                    <Input
                      id="ov-opp-dl"
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                    />
                  </FormField>
                </div>
                <FormField id="ov-opp-sum" label="Summary" required>
                  <Input
                    id="ov-opp-sum"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="ov-opp-desc" label="Description">
                  <Textarea
                    id="ov-opp-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Opportunity"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
