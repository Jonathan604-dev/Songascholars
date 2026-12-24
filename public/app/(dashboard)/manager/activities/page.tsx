"use client";

import * as React from "react";
import { Plus, Rocket } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { ProgramActivity } from "@/types";

export default function ManagerActivitiesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [launchTarget, setLaunchTarget] =
    React.useState<ProgramActivity | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [pickedProgramId, setProgramId] = React.useState("");
  // Programs load after the page opens, so the default is worked out here
  const programId = pickedProgramId || scope.programs[0]?.id || "";
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [type, setType] = React.useState<ProgramActivity["type"]>("training");
  const [status, setStatus] = React.useState<"active" | "planned">("planned");
  const [saving, setSaving] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !programId || !name.trim() || !description.trim()) {
      toast.error("Program, name, and description are required.");
      return;
    }
    if (name.trim().length < 3 || description.trim().length < 5) {
      toast.error("Use at least 3 characters for the name and 5 for the description.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.createActivity(
        {
          programId,
          name: name.trim(),
          description: description.trim(),
          type,
          status,
          plannedYear: status === "planned" ? 2027 : undefined,
        },
        user.id
      );
      setName("");
      setDescription("");
      setCreateOpen(false);
      toast.success("Activity created.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Activities">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Manage active initiatives and 2027 planned activities. Planned
              activities remain marked &ldquo;Planned for 2027&rdquo; until you
              confirm launch.
            </p>
            <PrimaryButton size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>New Activity</span>
            </PrimaryButton>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {scope.activities.map((act) => {
              const prog = scope.programs.find((p) => p.id === act.programId);
              const cohortsCount = scope.cohorts.filter(
                (c) => c.activityId === act.id
              ).length;
              return (
                <Card key={act.id} className="flex flex-col justify-between">
                  <CardHeader className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">{prog?.shortName}</Badge>
                      <StatusBadge
                        status={act.status === "planned" ? "planned" : act.status}
                      />
                    </div>
                    <CardTitle className="text-lg">{act.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    <p className="text-sm text-[#64748B]">{act.description}</p>
                    <p className="text-[#14265B] font-bold">
                      Type: {act.type.replace(/_/g, " ")} · Cohorts: {cohortsCount}
                      {act.plannedYear ? ` · Planned: ${act.plannedYear}` : ""}
                    </p>
                    {act.status === "planned" && (
                      <PrimaryButton
                        size="sm"
                        className="w-full"
                        onClick={() => setLaunchTarget(act)}
                      >
                        <Rocket className="h-4 w-4" />
                        <span>Confirm Launch (Planned → Active)</span>
                      </PrimaryButton>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Activity</DialogTitle>
              <DialogDescription>
                Add an active or planned 2027 activity under a managed program.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <FormField id="ma-prog" label="Program" required>
                <Select value={programId} onValueChange={setProgramId}>
                  <SelectTrigger id="ma-prog">
                    <SelectValue placeholder="Choose a program" />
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
              <FormField id="ma-name" label="Activity name" required>
                <Input
                  id="ma-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </FormField>
              <FormField id="ma-desc" label="Description" required>
                <Textarea
                  id="ma-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="ma-type" label="Type">
                  <Select
                    value={type}
                    onValueChange={(v) => setType(v as ProgramActivity["type"])}
                  >
                    <SelectTrigger id="ma-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bootcamp">Bootcamp</SelectItem>
                      <SelectItem value="school_sessions">
                        School sessions
                      </SelectItem>
                      <SelectItem value="course">Course</SelectItem>
                      <SelectItem value="training">Training</SelectItem>
                      <SelectItem value="social_enterprise">
                        Social enterprise
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="ma-status" label="Initial status">
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as "active" | "planned")}
                  >
                    <SelectTrigger id="ma-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="planned">Planned for 2027</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Create Activity
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(launchTarget)}
          onOpenChange={(open) => !open && setLaunchTarget(null)}
          title={`Confirm launch of "${launchTarget?.name}"?`}
          description="This transitions the activity from Planned (2027) to Active across the platform."
          confirmLabel="Confirm Launch"
          onConfirm={async () => {
            if (!user || !launchTarget) return;
            await operationsService.launchPlannedActivity(
              launchTarget.id,
              user.id
            );
            toast.success(`${launchTarget.name} marked Active.`);
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
