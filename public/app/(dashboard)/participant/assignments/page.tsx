"use client";

import * as React from "react";
import { AlertCircle, Upload } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FileUploadSimulated } from "@/components/forms/FileUploadSimulated";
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
import { Textarea } from "@/components/ui/textarea";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Assignment, UploadedDocument } from "@/types";

export default function ParticipantAssignmentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [activeAssignment, setActiveAssignment] =
    React.useState<Assignment | null>(null);
  const [textResponse, setTextResponse] = React.useState("");
  const [docs, setDocs] = React.useState<UploadedDocument[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  const openSubmitDialog = (assignment: Assignment) => {
    const existing = state.db.submissions.find(
      (s) => s.assignmentId === assignment.id && s.participantId === user?.id
    );
    setActiveAssignment(assignment);
    setTextResponse(existing?.textResponse ?? "");
    setDocs(existing?.attachment ? [existing.attachment] : []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment || !user) return;
    if (!textResponse.trim() && docs.length === 0) {
      toast.error("Provide a written response or attach a simulated file.");
      return;
    }
    setSubmitting(true);
    try {
      const saved = await learningService.submitAssignment({
        assignmentId: activeAssignment.id,
        participantId: user.id,
        textResponse,
        attachment: docs[0],
      });
      toast.success(
        `Assignment saved (${saved.status}) and visible in mentor review queue.`
      );
      setActiveAssignment(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Assignments">
        {scope.assignments.length === 0 ? (
          <EmptyState
            title="No assignments yet"
            description="Assignments for your enrolled cohorts will appear here."
          />
        ) : (
          <div className="space-y-4">
            {scope.assignments.map((asg) => {
              const sub = state.db.submissions.find(
                (s) => s.assignmentId === asg.id && s.participantId === user?.id
              );
              const status = sub?.status ?? "not_started";
              const isPastDue =
                new Date().getTime() > new Date(asg.dueDate).getTime();
              const showLateFlag =
                status === "late" || (isPastDue && status === "not_started");
              const cohort = scope.cohorts.find((c) => c.id === asg.cohortId);

              return (
                <Card key={asg.id}>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={status} />
                        {showLateFlag && (
                          <Badge variant="danger">
                            <AlertCircle className="h-3 w-3" />
                            <span>Past due</span>
                          </Badge>
                        )}
                        <span className="text-xs font-bold text-[#64748B]">
                          {cohort?.name}
                        </span>
                      </div>
                      <CardTitle className="text-lg">{asg.title}</CardTitle>
                    </div>
                    <div className="text-right text-xs text-[#64748B]">
                      <p>
                        Due: <strong className="text-[#14265B]">{formatDate(asg.dueDate)}</strong>
                      </p>
                      <p>Max score: {asg.maxScore ?? 100}</p>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 text-sm">
                    <p className="text-[#1E293B]">{asg.description}</p>

                    {sub?.status === "graded" && (
                      <div className="rounded-[10px] border border-[#15803D]/30 bg-[#DCFCE7]/50 p-3.5 text-xs">
                        <p className="font-bold text-[#15803D]">
                          Score: {sub.score ?? 0} / {asg.maxScore ?? 100}
                        </p>
                        {sub.feedback && (
                          <p className="mt-1 text-[#1E293B]">
                            <strong>Mentor feedback:</strong> {sub.feedback}
                          </p>
                        )}
                      </div>
                    )}

                    {sub?.textResponse && sub.status !== "graded" && (
                      <div className="rounded-[8px] bg-[#F5F6FA] p-3 text-xs text-[#64748B]">
                        <strong className="text-[#14265B]">Your submission:</strong>{" "}
                        {sub.textResponse}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#64748B]">
                        {sub?.submittedAt
                          ? `Submitted ${formatDate(sub.submittedAt)}`
                          : "Not yet submitted"}
                      </span>
                      {sub?.status !== "graded" && (
                        <PrimaryButton
                          size="sm"
                          onClick={() => openSubmitDialog(asg)}
                        >
                          <Upload className="h-4 w-4" />
                          <span>
                            {sub && sub.status !== "not_started"
                              ? "Update Submission"
                              : "Submit Assignment"}
                          </span>
                        </PrimaryButton>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog
          open={Boolean(activeAssignment)}
          onOpenChange={(open) => !open && setActiveAssignment(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit: {activeAssignment?.title}</DialogTitle>
              <DialogDescription>
                Due {activeAssignment ? formatDate(activeAssignment.dueDate) : ""}.
                Your submission updates the mentor&apos;s review queue immediately.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField id="asg-text" label="Written reflection / response" required>
                <Textarea
                  id="asg-text"
                  rows={4}
                  value={textResponse}
                  onChange={(e) => setTextResponse(e.target.value)}
                  placeholder="Write your assignment summary..."
                />
              </FormField>

              <FileUploadSimulated
                ownerId={user?.id ?? "usr_demo_participant"}
                category="Other"
                documents={docs}
                onChange={setDocs}
                maxFiles={1}
                label="Attach optional assignment file (PDF, JPG, PNG · max 5 MB)"
              />

              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setActiveAssignment(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={submitting}>
                  Submit Assignment (Demo)
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
