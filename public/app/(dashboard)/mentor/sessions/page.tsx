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
import { EmptyState } from "@/components/shared/States";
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
import { Textarea } from "@/components/ui/textarea";
import { ClassFeedbackButton, useClassFeedbackTotals } from "@/features/community/StaffClassFeedback";
import { LiveClassButton } from "@/features/live-classes/LiveClassButton";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { TrainingSession } from "@/types";

export default function MentorSessionsPage() {
  const state = useDemoStore();
  const feedbackTotals = useClassFeedbackTotals();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [view, setView] = React.useState<"list" | "calendar">("list");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TrainingSession | null>(null);
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<TrainingSession | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<TrainingSession | null>(null);

  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = React.useState("14:00");
  const [endTime, setEndTime] = React.useState("16:30");
  const [location, setLocation] = React.useState("Kigali Learning Center");
  const [rescheduleReason, setRescheduleReason] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openCreate = () => {
    setEditing(null);
    setCohortId(scope.cohorts[0]?.id ?? "");
    setTitle("");
    setDate(new Date().toISOString().slice(0, 10));
    setStartTime("14:00");
    setEndTime("16:30");
    setLocation("Kigali Learning Center");
    setFormOpen(true);
  };

  const openEdit = (session: TrainingSession) => {
    setEditing(session);
    setCohortId(session.cohortId);
    setTitle(session.title);
    setDate(session.date);
    setStartTime(session.startTime);
    setEndTime(session.endTime);
    setLocation(session.location ?? "");
    setFormOpen(true);
  };

  const openReschedule = (session: TrainingSession) => {
    setRescheduleTarget(session);
    setDate(session.date);
    setStartTime(session.startTime);
    setEndTime(session.endTime);
    setRescheduleReason("");
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cohortId || !title.trim()) {
      toast.error("Cohort and session title are required.");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await learningService.updateSession(
          editing.id,
          { cohortId, title: title.trim(), date, startTime, endTime, location },
          user.id
        );
        toast.success("Session updated.");
      } else {
        await learningService.createSession({
          cohortId,
          title: title.trim(),
          date,
          startTime,
          endTime,
          location,
          trainerId: user.id,
          status: "scheduled",
        });
        toast.success("Session created and participants notified.");
      }
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !rescheduleTarget || !rescheduleReason.trim()) {
      toast.error("A reason is required to reschedule a session.");
      return;
    }
    setSaving(true);
    try {
      await learningService.updateSession(
        rescheduleTarget.id,
        {
          date,
          startTime,
          endTime,
          status: "rescheduled",
          rescheduleReason: rescheduleReason.trim(),
        },
        user.id
      );
      toast.success("Session rescheduled and cohort participants notified.");
      setRescheduleTarget(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Training Sessions">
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

            <PrimaryButton size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              <span>Create Session</span>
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
              onSelectItem={(item) => {
                const s = scope.sessions.find((x) => x.id === item.id);
                if (s) openEdit(s);
              }}
            />
          ) : (
            <div className="space-y-3">
              {scope.sessions.length === 0 && (
                <EmptyState
                  title="No sessions yet"
                  description="Create one and your learners will be told about it."
                />
              )}
              {scope.sessions.map((s) => {
                const cohort = scope.cohorts.find((c) => c.id === s.cohortId);
                return (
                  <Card key={s.id}>
                    <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={s.status} />
                          <span className="text-xs font-bold text-[#64748B]">
                            {cohort?.name}
                          </span>
                        </div>
                        <h3 className="font-serif text-base font-bold text-[#14265B]">
                          {s.title}
                        </h3>
                        <p className="text-xs text-[#64748B]">
                          {formatDate(s.date)} · {s.startTime}–{s.endTime} ·{" "}
                          {s.location ?? "Online"}
                        </p>
                        {s.rescheduleReason && (
                          <p className="text-xs text-[#B45309]">
                            Reschedule reason: {s.rescheduleReason}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {s.status !== "cancelled" && <LiveClassButton session={s} />}
                          <ClassFeedbackButton session={s} total={feedbackTotals.get(s.id)} />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(s)}
                        >
                          Edit
                        </Button>
                        {s.status !== "cancelled" && (
                          <>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openReschedule(s)}
                            >
                              Reschedule
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setCancelTarget(s)}
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Create / Edit Dialog */}
        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Training Session" : "Create Training Session"}
              </DialogTitle>
              <DialogDescription>
                Sessions synchronize with your cohort&apos;s Participant
                Schedule.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveForm} className="space-y-3">
              <FormField id="ses-cohort" label="Cohort" required>
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger id="ses-cohort">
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
              <FormField id="ses-title" label="Session title" required>
                <Input
                  id="ses-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="ses-date" label="Date" required>
                  <Input
                    id="ses-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="ses-start" label="Start" required>
                  <Input
                    id="ses-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="ses-end" label="End" required>
                  <Input
                    id="ses-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="ses-loc" label="Location or online note">
                <Input
                  id="ses-loc"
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

        {/* Reschedule Dialog */}
        <Dialog
          open={Boolean(rescheduleTarget)}
          onOpenChange={(open) => !open && setRescheduleTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reschedule Session</DialogTitle>
              <DialogDescription>
                A reason is required and cohort participants will be notified in
                the platform.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleRescheduleSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="rs-date" label="New date" required>
                  <Input
                    id="rs-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField id="rs-start" label="Start" required>
                  <Input
                    id="rs-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </FormField>
                <FormField id="rs-end" label="End" required>
                  <Input
                    id="rs-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="rs-reason" label="Reason for rescheduling" required>
                <Textarea
                  id="rs-reason"
                  rows={3}
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="Explain the schedule adjustment..."
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setRescheduleTarget(null)}
                >
                  Close
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Confirm Reschedule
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
          description="Cohort participants will receive a cancellation notification in the platform."
          confirmLabel="Cancel session"
          cancelLabel="Keep session"
          onConfirm={async () => {
            if (!user || !cancelTarget) return;
            await learningService.updateSession(
              cancelTarget.id,
              { status: "cancelled" },
              user.id
            );
            toast.success("Session cancelled and participants notified.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
