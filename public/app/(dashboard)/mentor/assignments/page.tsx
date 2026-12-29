"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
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
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { endOfDayIso, formatDate } from "@/lib/utils/formatters";
import type { Submission } from "@/types";

export default function MentorAssignmentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [createOpen, setCreateOpen] = React.useState(false);
  const [cohortId, setCohortId] = React.useState("");
  // The cohorts arrive after the page opens, so the first one is chosen here
  const chosenCohortId = cohortId || scope.cohorts[0]?.id || "";
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [dueDate, setDueDate] = React.useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [maxScore, setMaxScore] = React.useState(100);
  const [saving, setSaving] = React.useState(false);

  const [gradingSub, setGradingSub] = React.useState<Submission | null>(null);
  const [scoreInput, setScoreInput] = React.useState("");
  const [feedbackInput, setFeedbackInput] = React.useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !chosenCohortId || !title.trim() || !description.trim()) {
      toast.error("Cohort, title, and description are required.");
      return;
    }
    setSaving(true);
    try {
      await learningService.createAssignment({
        cohortId: chosenCohortId,
        title: title.trim(),
        description: description.trim(),
        dueDate: endOfDayIso(dueDate),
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

  const gradingAssignment = scope.assignments.find(
    (a) => a.id === gradingSub?.assignmentId
  );
  const gradingMax = gradingAssignment?.maxScore ?? 100;
  const gradingLearner = state.db.users.find(
    (u) => u.id === gradingSub?.participantId
  );

  const openFile = async (documentId: string) => {
    try {
      const res = await getPrivateDocumentDownloadUrl(documentId);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not open this file. Please try again.");
    }
  };

  const saveGrade = async (status: "graded" | "returned_for_revision") => {
    if (!user || !gradingSub) return;
    const score = Number(scoreInput);
    if (status === "graded" && (scoreInput.trim() === "" || !(score >= 0 && score <= gradingMax))) {
      toast.error(`Enter a score from 0 to ${gradingMax}.`);
      return;
    }
    if (status === "returned_for_revision" && !feedbackInput.trim()) {
      toast.error("Write what the learner should change before sending the work back.");
      return;
    }
    setSaving(true);
    try {
      await learningService.gradeSubmission(
        gradingSub.id,
        status === "graded" ? score : 0,
        feedbackInput.trim(),
        user.id,
        status
      );
      toast.success(
        status === "graded"
          ? "Score and feedback saved. The learner was notified."
          : "Work sent back. The learner was asked to change it."
      );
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
              {reviewQueue.length === 0 && (
                <EmptyState
                  title="No work handed in yet"
                  description="Learners' work shows here as soon as they hand it in."
                />
              )}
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
                          {sub.status === "graded" && sub.score !== undefined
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
                          setScoreInput(sub.status === "graded" ? String(sub.score ?? "") : "");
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
              {scope.assignments.length === 0 && (
                <EmptyState
                  title="No assignments yet"
                  description="Create one and your learners will be told about it."
                />
              )}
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
                <Select value={chosenCohortId} onValueChange={setCohortId}>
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
              <DialogTitle>
                {gradingLearner
                  ? `Mark the work of ${gradingLearner.firstName} ${gradingLearner.lastName}`
                  : "Mark this work"}
              </DialogTitle>
              <DialogDescription>
                {gradingAssignment?.title}. The learner sees the score and feedback straight away.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveGrade("graded");
              }}
              className="space-y-3"
            >
              {gradingSub?.textResponse && (
                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-[8px] bg-[#F5F6FA] p-3 text-sm text-[#1E293B] dark:bg-slate-800 dark:text-slate-100">
                  {gradingSub.textResponse}
                </p>
              )}
              {(gradingSub?.files ?? []).map((file) => (
                <Button
                  key={file.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void openFile(file.id)}
                >
                  Open {file.name}
                </Button>
              ))}
              <FormField id="gr-score" label={`Score (0 to ${gradingMax})`} required>
                <Input
                  id="gr-score"
                  type="number"
                  min={0}
                  max={gradingMax}
                  value={scoreInput}
                  onChange={(e) => setScoreInput(e.target.value)}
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
                {gradingSub?.status !== "graded" && (
                  <SecondaryButton
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void saveGrade("returned_for_revision")}
                  >
                    Send back for changes
                  </SecondaryButton>
                )}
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
