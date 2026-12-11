"use client";

import * as React from "react";
import { Plus, Users } from "lucide-react";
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
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { Program } from "@/types";

export default function AdminProgramsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { programs, activities, cohorts, enrollments, users } = state.db;

  const programIdByCohortId = React.useMemo(() => {
    const actMap = new Map(activities.map((a) => [a.id, a.programId]));
    return new Map(
      cohorts.map((c) => [c.id, actMap.get(c.activityId) ?? ""])
    );
  }, [activities, cohorts]);

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Program | null>(null);
  const [name, setName] = React.useState("");
  const [shortName, setShortName] = React.useState("");
  const [audience, setAudience] = React.useState("Young Africans aged 15–35");
  const [mission, setMission] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<Program["status"]>("active");
  const [saving, setSaving] = React.useState(false);

  const [participantsModalProg, setParticipantsModalProg] =
    React.useState<Program | null>(null);

  const openNew = () => {
    setEditing(null);
    setName("");
    setShortName("");
    setAudience("Young Africans aged 15–35");
    setMission("");
    setDescription("");
    setStatus("active");
    setEditOpen(true);
  };

  const openEdit = (p: Program) => {
    setEditing(p);
    setName(p.name);
    setShortName(p.shortName);
    setAudience(p.audience);
    setMission(p.mission);
    setDescription(p.description);
    setStatus(p.status);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !name.trim() || !mission.trim()) {
      toast.error("Program name and mission are required.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveProgram(
        {
          id: editing?.id,
          name: name.trim(),
          shortName: shortName.trim() || name.trim(),
          audience: audience.trim(),
          mission: mission.trim(),
          description: description.trim(),
          status,
        },
        actor.id
      );
      toast.success(
        editing
          ? "Program updated across public and staff portals."
          : "New program created across platform."
      );
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const modalParticipants = React.useMemo(() => {
    if (!participantsModalProg) return [];
    const ids = new Set(
      enrollments
        .filter((e) => programIdByCohortId.get(e.cohortId) === participantsModalProg.id)
        .map((e) => e.participantId)
    );
    return users.filter((u) => ids.has(u.id));
  }, [enrollments, participantsModalProg, programIdByCohortId, users]);

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Program Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Create and manage Songa Scholars Foundation programs, descriptions,
              status, and enrolled participant rosters.
            </p>
            <PrimaryButton type="button" onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create Program
            </PrimaryButton>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {programs.map((prog) => {
              const progActivities = activities.filter(
                (a) => a.programId === prog.id
              );
              const enrolledCount = enrollments.filter(
                (e) => programIdByCohortId.get(e.cohortId) === prog.id
              ).length;
              return (
                <Card key={prog.id} className="border-t-4 border-t-[#14265B]">
                  <CardHeader className="flex flex-row items-start justify-between gap-2">
                    <div>
                      <CardTitle>{prog.name}</CardTitle>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Audience: {prog.audience}
                      </p>
                    </div>
                    <StatusBadge status={prog.status} />
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="font-medium text-[#14265B]">{prog.mission}</p>
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      {prog.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {progActivities.map((act) => (
                        <Badge
                          key={act.id}
                          variant={
                            act.status === "planned" ? "orange" : "neutral"
                          }
                        >
                          {act.name}
                          {act.status === "planned" ? " (2027)" : ""}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <span className="text-xs font-semibold text-[#64748B]">
                        {enrolledCount} enrolled participant(s)
                      </span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setParticipantsModalProg(prog)}
                        >
                          <Users className="mr-1.5 h-3.5 w-3.5" />
                          Participants
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEdit(prog)}
                        >
                          Edit Program
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Program" : "Create New Program"}
                </DialogTitle>
                <DialogDescription>
                  Updates immediately propagate to public pages, opportunity
                  filters, and coordinator views.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-prg-name" label="Program Name" required>
                    <Input
                      id="adm-prg-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-prg-short" label="Short Name">
                    <Input
                      id="adm-prg-short"
                      value={shortName}
                      onChange={(e) => setShortName(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-prg-aud" label="Target Audience" required>
                    <Input
                      id="adm-prg-aud"
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-prg-stat" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as Program["status"])}
                    >
                      <SelectTrigger id="adm-prg-stat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="planned">
                          Planned (2027)
                        </SelectItem>
                        <SelectItem value="archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="adm-prg-mis" label="Mission Statement" required>
                  <Input
                    id="adm-prg-mis"
                    value={mission}
                    onChange={(e) => setMission(e.target.value)}
                    required
                  />
                </FormField>

                <FormField id="adm-prg-desc" label="Description" required>
                  <Textarea
                    id="adm-prg-desc"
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
                    {saving ? "Saving..." : "Save Program"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog
            open={Boolean(participantsModalProg)}
            onOpenChange={(next) => !next && setParticipantsModalProg(null)}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  Enrolled Participants — {participantsModalProg?.name}
                </DialogTitle>
                <DialogDescription>
                  Participants enrolled across cohorts of this program.
                </DialogDescription>
              </DialogHeader>
              {modalParticipants.length === 0 ? (
                <p className="py-4 text-sm text-[#64748B]">
                  No participants enrolled yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5E7EB] text-sm">
                  {modalParticipants.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="font-medium text-[#14265B]">
                        {p.firstName} {p.lastName}
                      </span>
                      <span className="text-xs text-[#64748B]">{p.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
