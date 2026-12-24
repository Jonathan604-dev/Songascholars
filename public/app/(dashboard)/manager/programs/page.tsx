"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Program } from "@/types";

export default function ManagerProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [progDialogOpen, setProgDialogOpen] = React.useState(false);
  const [editingProg, setEditingProg] = React.useState<Program | null>(null);
  const [progName, setProgName] = React.useState("");
  const [progAudience, setProgAudience] = React.useState("");
  const [progMission, setProgMission] = React.useState("");
  const [progDesc, setProgDesc] = React.useState("");

  const [cohortDialogOpen, setCohortDialogOpen] = React.useState(false);
  const [pickedActivityId, setCohortActivityId] = React.useState("");
  // Activities load after the page opens, so the default is worked out here
  const cohortActivityId = pickedActivityId || scope.activities[0]?.id || "";
  const [cohortName, setCohortName] = React.useState("");
  const [cohortLocation, setCohortLocation] = React.useState("Kigali, Rwanda");
  const [cohortStart, setCohortStart] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [cohortEnd, setCohortEnd] = React.useState(() =>
    new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10)
  );
  const [cohortCapacity, setCohortCapacity] = React.useState(25);
  const [saving, setSaving] = React.useState(false);

  const openNewProg = () => {
    setEditingProg(null);
    setProgName("");
    setProgAudience("Young Africans aged 15–35");
    setProgMission("");
    setProgDesc("");
    setProgDialogOpen(true);
  };

  const openEditProg = (p: Program) => {
    setEditingProg(p);
    setProgName(p.name);
    setProgAudience(p.audience);
    setProgMission(p.mission);
    setProgDesc(p.description);
    setProgDialogOpen(true);
  };

  const handleSaveProg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !progName.trim() || !progMission.trim()) {
      toast.error("Program name and mission are required.");
      return;
    }
    if (progName.trim().length < 3 || progAudience.trim().length < 3) {
      toast.error("Use at least 3 characters for the program name and target audience.");
      return;
    }
    if (progMission.trim().length < 5 || progDesc.trim().length < 5) {
      toast.error("Write at least 5 characters for the mission and the description.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveProgram(
        {
          id: editingProg?.id,
          name: progName.trim(),
          audience: progAudience.trim(),
          mission: progMission.trim(),
          description: progDesc.trim(),
        },
        user.id
      );
      toast.success(editingProg ? "Program updated." : "Program created.");
      setProgDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cohortActivityId || !cohortName.trim()) {
      toast.error("Activity and cohort name are required.");
      return;
    }
    if (cohortName.trim().length < 3 || cohortLocation.trim().length < 2) {
      toast.error("Use at least 3 characters for the cohort name, and add a location.");
      return;
    }
    if (!cohortStart || !cohortEnd || cohortEnd < cohortStart) {
      toast.error("Choose an end date that is after the start date.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveCohort(
        {
          activityId: cohortActivityId,
          name: cohortName.trim(),
          startDate: new Date(cohortStart).toISOString(),
          endDate: new Date(cohortEnd).toISOString(),
          location: cohortLocation.trim(),
          capacity: cohortCapacity,
          mentorIds: [],
          status: "upcoming",
        },
        user.id
      );
      setCohortName("");
      setCohortDialogOpen(false);
      toast.success("Cohort created.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Supervision">
        <div className="space-y-6">
          <div className="flex flex-wrap justify-end gap-2">
            <SecondaryButton size="sm" onClick={() => setCohortDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>New Cohort</span>
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={openNewProg}>
              <Plus className="h-4 w-4" />
              <span>New Program</span>
            </PrimaryButton>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {scope.programs.map((program) => {
              const progActs = scope.activities.filter(
                (a) => a.programId === program.id
              );
              const progCohorts = scope.cohorts.filter((c) =>
                progActs.some((a) => a.id === c.activityId)
              );

              return (
                <Card
                  key={program.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader className="flex flex-row items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Badge variant="orange">{program.audience}</Badge>
                      <CardTitle className="text-xl">{program.name}</CardTitle>
                      <p className="text-xs font-bold text-[#1F3A7A]">
                        {program.mission}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditProg(program)}
                    >
                      Edit
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="text-[#64748B]">{program.description}</p>
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#14265B] uppercase">
                        Cohorts ({progCohorts.length})
                      </p>
                      {progCohorts.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-[8px] bg-[#F5F6FA] px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#14265B]">{c.name}</p>
                            <p className="text-[#64748B]">
                              {formatDate(c.startDate)} – {formatDate(c.endDate)}
                            </p>
                          </div>
                          <StatusBadge status={c.status} />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Program Dialog */}
        <Dialog open={progDialogOpen} onOpenChange={setProgDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingProg ? "Edit Program" : "Create Program"}
              </DialogTitle>
              <DialogDescription>
                Changes update every program list in the platform immediately.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveProg} className="space-y-3">
              <FormField id="mp-name" label="Program name" required>
                <Input
                  id="mp-name"
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                />
              </FormField>
              <FormField id="mp-aud" label="Target audience" required>
                <Input
                  id="mp-aud"
                  value={progAudience}
                  onChange={(e) => setProgAudience(e.target.value)}
                />
              </FormField>
              <FormField id="mp-mis" label="Mission statement" required>
                <Input
                  id="mp-mis"
                  value={progMission}
                  onChange={(e) => setProgMission(e.target.value)}
                />
              </FormField>
              <FormField id="mp-desc" label="Description" required>
                <Textarea
                  id="mp-desc"
                  rows={3}
                  value={progDesc}
                  onChange={(e) => setProgDesc(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setProgDialogOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Program
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Cohort Dialog */}
        <Dialog open={cohortDialogOpen} onOpenChange={setCohortDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Cohort</DialogTitle>
              <DialogDescription>
                Attach a cohort to an active program activity.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveCohort} className="space-y-3">
              <FormField id="mc-act" label="Activity" required>
                <Select
                  value={cohortActivityId}
                  onValueChange={setCohortActivityId}
                >
                  <SelectTrigger id="mc-act">
                    <SelectValue
                      placeholder={
                        scope.activities.length === 0
                          ? "Create an activity first"
                          : "Choose an activity"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.activities.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="mc-name" label="Cohort name" required>
                <Input
                  id="mc-name"
                  value={cohortName}
                  onChange={(e) => setCohortName(e.target.value)}
                />
              </FormField>
              <FormField id="mc-loc" label="Location" required>
                <Input
                  id="mc-loc"
                  value={cohortLocation}
                  onChange={(e) => setCohortLocation(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="mc-s" label="Start date">
                  <Input
                    id="mc-s"
                    type="date"
                    value={cohortStart}
                    onChange={(e) => setCohortStart(e.target.value)}
                  />
                </FormField>
                <FormField id="mc-e" label="End date">
                  <Input
                    id="mc-e"
                    type="date"
                    value={cohortEnd}
                    onChange={(e) => setCohortEnd(e.target.value)}
                  />
                </FormField>
                <FormField id="mc-cap" label="Capacity">
                  <Input
                    id="mc-cap"
                    type="number"
                    min={5}
                    max={500}
                    value={cohortCapacity}
                    onChange={(e) =>
                      setCohortCapacity(Number(e.target.value) || 25)
                    }
                  />
                </FormField>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setCohortDialogOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Create Cohort
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
