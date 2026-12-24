"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, kigaliEndOfDayIso } from "@/lib/utils/formatters";
import type { Submission } from "@/types";

export default function MentorAssignmentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [createOpen, setCreateOpen] = React.useState(false);
  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [dueDate, setDueDate] = React.useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [maxScore, setMaxScore] = React.useState(100);
  const [saving, setSaving] = React.useState(false);

  const [gradingSub, setGradingSub] = React.useState<Submission | null>(null);
  const [scoreInput, setScoreInput] = React.useState(85);
  const [feedbackInput, setFeedbackInput] = React.useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cohortId || !title.trim() || !description.trim()) {
      toast.error("Cohort, title, and description are required.");
      return;
    }
    setSaving(true);
    try {
      await learningService.createAssignment({
        cohortId,
        title: title.trim(),
        description: description.trim(),
        dueDate: kigaliEndOfDayIso(dueDate),
        maxScore,
        createdBy: user.id,
      });
      toast.success("Assignment created and participants notified.");
      setTitle("");
      setDescription("");
      setCreateOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !gradingSub) return;
    setSaving(true);
    try {
      await learningService.gradeSubmission(
        gradingSub.id,
        scoreInput,
        feedbackInput.trim(),
        user.id
      );
      toast.success("Score and feedback saved.");
      setGradingSub(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const reviewQueue = scope.submissions.filter(
    (s) => s.status !== "not_started"
  );

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Assignments & Submissions">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Create cohort tasks and grade participant submissions.
            </p>
            <PrimaryButton size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Create Assignment</span>
            </PrimaryButton>
          </div>

          <Tabs defaultValue="submissions">
            <TabsList>
              <TabsTrigger value="submissions">
                Submissions Queue ({reviewQueue.length})
              </TabsTrigger>
              <TabsTrigger value="assignments">
                Assignments ({scope.assignments.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="submissions" className="space-y-3">
              {reviewQueue.map((sub) => {
                const asg = scope.assignments.find(
                  (a) => a.id === sub.assignmentId
                );
                const participant = state.db.users.find(
                  (u) => u.id === sub.participantId
                );
                return (
                  <Card key={sub.id}>
                    <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={sub.status} />
                          <span className="font-bold text-[#14265B]">
                            {participant
                              ? `${participant.firstName} ${participant.lastName}`
                              : sub.participantId}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#1E293B]">
                          {asg?.title ?? "Assignment"}
                        </p>
                        {sub.textResponse && (
                          <p className="text-xs text-[#64748B]">
                            &ldquo;{sub.textResponse}&rdquo;
                          </p>
                        )}
                        <p className="text-xs text-[#64748B]">
                          Submitted: {formatDate(sub.submittedAt)}
                          {sub.score !== undefined
                            ? ` · Score: ${sub.score}/${asg?.maxScore ?? 100}`
                            : ""}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setGradingSub(sub);
                          setScoreInput(sub.score ?? 85);
                          setFeedbackInput(sub.feedback ?? "");
                        }}
                      >
                        {sub.status === "graded" ? "Edit Grade" : "Grade"}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </TabsContent>

            <TabsContent value="assignments" className="space-y-3">
              {scope.assignments.map((asg) => {
                const cohort = scope.cohorts.find((c) => c.id === asg.cohortId);
                return (
                  <Card key={asg.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{asg.title}</CardTitle>
                        <span className="text-xs text-[#64748B]">
                          Due {formatDate(asg.dueDate)} · Max{" "}
                          {asg.maxScore ?? 100} pts
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#D9702A]">
                        {cohort?.name}
                      </p>
                    </CardHeader>
                    <CardContent className="text-xs text-[#64748B]">
                      {asg.description}
                    </CardContent>
                  </Card>
                );
              })}
            </TabsContent>
          </Tabs>
        </div>

        {/* Create Assignment Dialog */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Cohort Assignment</DialogTitle>
              <DialogDescription>
                Assigned participants will see this task in their Assignments
                tab.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <FormField id="asg-cohort" label="Cohort" required>
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger id="asg-cohort">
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
              <FormField id="asg-title" label="Title" required>
                <Input
                  id="asg-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <FormField id="asg-desc" label="Instructions" required>
                <Textarea
                  id="asg-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="asg-due" label="Due date" required>
                  <Input
                    id="asg-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </FormField>
                <FormField id="asg-max" label="Max score" required>
                  <Input
                    id="asg-max"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxScore}
                    onChange={(e) => setMaxScore(Number(e.target.value) || 100)}
                  />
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
                  Create Assignment
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Grade Submission Dialog */}
        <Dialog
          open={Boolean(gradingSub)}
          onOpenChange={(open) => !open && setGradingSub(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Grade Submission</DialogTitle>
              <DialogDescription>
                Score and feedback are shared immediately with the participant.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleGrade} className="space-y-3">
              <FormField id="gr-score" label="Score" required>
                <Input
                  id="gr-score"
                  type="number"
                  min={0}
                  max={100}
                  value={scoreInput}
                  onChange={(e) => setScoreInput(Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField id="gr-fb" label="Mentor feedback">
                <Textarea
                  id="gr-fb"
                  rows={3}
                  value={feedbackInput}
                  onChange={(e) => setFeedbackInput(e.target.value)}
                  placeholder="Constructive guidance..."
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setGradingSub(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Grade
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
