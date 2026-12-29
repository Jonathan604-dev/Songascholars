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
import { Textarea } from "@/components/ui/textarea";
import { operationsService } from "@/lib/services";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { Program } from "@/types";

export default function SuperAdminProgramsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { programs, activities } = useDepartmentDb();

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Program | null>(null);
  const [name, setName] = React.useState("");
  const [audience, setAudience] = React.useState("Young Africans aged 15–35");
  const [mission, setMission] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // A program needs at least one course type before it can have classes and courses.
  const [typeFor, setTypeFor] = React.useState<Program | null>(null);
  const [typeName, setTypeName] = React.useState("");
  const [typeAbout, setTypeAbout] = React.useState("");

  const saveCourseType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !typeFor) return;
    setSaving(true);
    try {
      await operationsService.createActivity(
        {
          programId: typeFor.id,
          name: typeName.trim(),
          description: typeAbout.trim(),
          type: "course",
          status: "active",
        },
        actor.id
      );
      toast.success("Added. You can now make a class for it under Courses.");
      setTypeFor(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const openNew = () => {
    setEditing(null);
    setName("");
    setAudience("Young Africans aged 15–35");
    setMission("");
    setDescription("");
    setOpen(true);
  };

  const openEdit = (p: Program) => {
    setEditing(p);
    setName(p.name);
    setAudience(p.audience);
    setMission(p.mission);
    setDescription(p.description);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !name.trim() || !mission.trim()) {
      toast.error("Please write the name and the mission of the program.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveProgram(
        {
          id: editing?.id,
          name: name.trim(),
          audience: audience.trim(),
          mission: mission.trim(),
          description: description.trim(),
        },
        actor.id
      );
      toast.success(editing ? "Saved." : "The program is added.");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Programs Portfolio">
        <div className="space-y-6">
          <div className="flex justify-end">
            <PrimaryButton type="button" onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add a program
            </PrimaryButton>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {programs.map((prog) => {
              const acts = activities.filter((a) => a.programId === prog.id);
              return (
                <Card key={prog.id} className="border-t-4 border-t-[#14265B]">
                  <CardHeader className="flex flex-row items-start justify-between">
                    <div>
                      <CardTitle>{prog.name}</CardTitle>
                      <p className="text-xs text-[#64748B]">{prog.audience}</p>
                    </div>
                    <StatusBadge status={prog.status} />
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="font-medium text-[#14265B]">{prog.mission}</p>
                    <p className="text-xs text-[#64748B]">{prog.description}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#14265B]">
                        Course types:
                      </span>
                      {acts.length === 0 && (
                        <span className="text-xs text-[#64748B]">
                          None yet. Add one before you make a class.
                        </span>
                      )}
                      {acts.map((act) => (
                        <Badge
                          key={act.id}
                          variant={
                            act.status === "planned" ? "orange" : "neutral"
                          }
                        >
                          {act.name}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openEdit(prog)}
                      >
                        Change
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTypeName("");
                          setTypeAbout("");
                          setTypeFor(prog);
                        }}
                      >
                        Add a course type
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Change this program" : "Add a program"}
                </DialogTitle>
                <DialogDescription>
                  Visitors and the team see the changes at once.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField id="sa-prg-name" label="Name" required>
                  <Input
                    id="sa-prg-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="sa-prg-aud" label="Who is it for?" required>
                  <Input
                    id="sa-prg-aud"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="sa-prg-mis" label="Mission in one sentence" required>
                  <Input
                    id="sa-prg-mis"
                    value={mission}
                    onChange={(e) => setMission(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="sa-prg-desc" label="Description" required>
                  <Textarea
                    id="sa-prg-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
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
                    {saving ? "Saving..." : "Save"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog
            open={typeFor !== null}
            onOpenChange={(next) => !next && setTypeFor(null)}
          >
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add a course type</DialogTitle>
                <DialogDescription>
                  For {typeFor?.name}. After this you can make classes and courses for it.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={saveCourseType} className="space-y-4">
                <FormField id="sa-type-name" label="Name" required hint="For example: Computer course">
                  <Input
                    id="sa-type-name"
                    value={typeName}
                    onChange={(e) => setTypeName(e.target.value)}
                    minLength={3}
                    required
                  />
                </FormField>
                <FormField id="sa-type-about" label="What do students learn?" required>
                  <Textarea
                    id="sa-type-about"
                    rows={3}
                    value={typeAbout}
                    onChange={(e) => setTypeAbout(e.target.value)}
                    minLength={10}
                    required
                  />
                </FormField>
                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton type="button" onClick={() => setTypeFor(null)}>
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Add"}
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
