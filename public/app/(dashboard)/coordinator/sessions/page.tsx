"use client";

import * as React from "react";
import { CalendarDays, List, Plus } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { CalendarView } from "@/components/shared/CalendarView";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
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
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { TrainingSession } from "@/types";

export default function CoordinatorSessionsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [formOpen, setFormOpen] = React.useState(false);
  const [cancelTarget, setCancelTarget] =
    React.useState<TrainingSession | null>(null);

  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [trainerId, setTrainerId] = React.useState(scope.mentors[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:30");
  const [location, setLocation] = React.useState("Kigali Learning Center");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!cohortId && scope.cohorts[0]?.id) {
      setCohortId(scope.cohorts[0].id);
    }
    if (!trainerId && (scope.mentors[0]?.id || user?.id)) {
      setTrainerId(scope.mentors[0]?.id ?? user?.id ?? "");
    }
  }, [cohortId, trainerId, scope.cohorts, scope.mentors, user?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortId || !title.trim()) {
      toast.error("Cohort and title are required.");
      return;
    }
    setSaving(true);
    try {
      await liveCoordinatorApi.createSession({
        cohortId,
        title: title.trim(),
        date,
        startTime,
        endTime,
        location: location.trim() || "Kigali Learning Center",
        ...(trainerId ? { trainerId } : {}),
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");

      if (user?.id) {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(user.id, true);
        if (ws && Array.isArray(ws.trainingSessions)) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            trainingSessions: ws.trainingSessions as typeof prev.trainingSessions,
          }));
        }
      }

      setTitle("");
      setFormOpen(false);
      toast.success("Training session saved to database.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not schedule session.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Training Sessions">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
              <Button
                type="button"
                variant={view === "list" ? "primaryDark" : "ghost"}
                size="sm"
                onClick={() => setView("list")}
              >
                <List className="h-4 w-4" />
                <span>List</span>
              </Button>
              <Button
                type="button"
                variant={view === "calendar" ? "primaryDark" : "ghost"}
                size="sm"
                onClick={() => setView("calendar")}
              >
                <CalendarDays className="h-4 w-4" />
                <span>Calendar</span>
              </Button>
            </div>
            <PrimaryButton size="sm" onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Schedule Session</span>
            </PrimaryButton>
          </div>

          {view === "calendar" ? (
            <CalendarView
              items={scope.sessions.map((s) => ({
                id: s.id,
                title: s.title,
                date: s.date,
                timeLabel: s.startTime,
              }))}
            />
          ) : (
            <div className="space-y-3">
              {scope.sessions.map((s) => {
                const cohort = scope.cohorts.find((c) => c.id === s.cohortId);
                return (
                  <Card key={s.id}>
                    <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={s.status} />
                          <span className="text-xs font-bold text-[#64748B]">
                            {cohort?.name}
                          </span>
                        </div>
                        <p className="font-serif text-base font-bold text-[#14265B]">
                          {s.title}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {formatDate(s.date)} · {s.startTime}–{s.endTime} ·{" "}
                          {s.location}
                        </p>
                      </div>
                      {s.status !== "cancelled" && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setCancelTarget(s)}
                        >
                          Cancel
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Cohort Session</DialogTitle>
              <DialogDescription>
                Participants and trainers see this immediately in their schedule.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <FormField id="cs-cohort" label="Cohort" required>
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger id="cs-cohort">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="cs-trainer" label="Trainer">
                <Select value={trainerId} onValueChange={setTrainerId}>
                  <SelectTrigger id="cs-trainer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.mentors.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.firstName} {m.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="cs-title" label="Session title" required>
                <Input
                  id="cs-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="cs-date" label="Date" required>
                  <Input
                    id="cs-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="cs-start" label="Start" required>
                  <Input
                    id="cs-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="cs-end" label="End" required>
                  <Input
                    id="cs-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="cs-loc" label="Location">
                <Input
                  id="cs-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Session
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(cancelTarget)}
          onOpenChange={(open) => !open && setCancelTarget(null)}
          variant="destructive"
          title={`Cancel "${cancelTarget?.title}"?`}
          description="Cohort participants will be notified."
          confirmLabel="Cancel session"
          onConfirm={async () => {
            if (!user || !cancelTarget) return;
            await learningService.updateSession(
              cancelTarget.id,
              { status: "cancelled" },
              user.id
            );
            toast.success("Session cancelled.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
