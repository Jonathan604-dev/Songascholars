"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApplicationDocuments } from "@/features/applications/ApplicationDocuments";
import { useApplicationRecord } from "@/features/applications/useApplicationRecord";
import { getManagerScope } from "@/features/managers/manager-selectors";
import {
  applicationsService,
  auditService,
  operationsService,
} from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatDateTime } from "@/lib/utils/formatters";

/** The applicant joins the class of the course they applied for. */
const COURSE_CLASS = "course";

export default function ManagerApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const application = scope.applications.find((a) => a.id === params.id);
  const record = useApplicationRecord(application?.id, user?.id, application?.updatedAt);
  const [revealedMinor, setRevealedMinor] = React.useState(false);
  const [decisionNote, setDecisionNote] = React.useState("");
  const [pendingDecision, setPendingDecision] = React.useState<
    "accepted" | "waitlisted" | "rejected" | null
  >(null);
  const [cohortId, setCohortId] = React.useState(COURSE_CLASS);
  const [enrollConfirmOpen, setEnrollConfirmOpen] = React.useState(false);

  const programCohorts = scope.cohorts.filter((c) =>
    scope.activities.some(
      (a) => a.id === c.activityId && a.programId === application?.programId
    )
  );
  if (!application) {
    return (
      <DashboardRouteGuard allowedRole="manager">
        <DashboardShell role="manager" pageTitle="Application Decision">
          <EmptyState
            title="Application not found"
            description="Return to the applications decision list."
            action={
              <SecondaryButton asChild>
                <Link href="/manager/applications">Back to Applications</Link>
              </SecondaryButton>
            }
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  const opp = scope.opportunities.find((o) => o.id === application.opportunityId);
  const prog = scope.programs.find((p) => p.id === application.programId);
  const age = calculateAge(application.personal.dateOfBirth);
  const isMinor = age !== null && age < 18;
  const canDecide = ["submitted", "under_review", "waitlisted"].includes(
    application.status
  );

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell
        role="manager"
        pageTitle={`Decision · ${application.reference}`}
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={application.status} />
                  {isMinor && <Badge variant="warning">Minor</Badge>}
                  {application.recommendation && (
                    <Badge variant="orange" className="capitalize">
                      Coordinator recommended: {application.recommendation}
                    </Badge>
                  )}
                </div>
                <CardTitle className="mt-2">
                  {application.personal.firstName} {application.personal.lastName}
                </CardTitle>
                <p className="text-xs text-[#64748B]">
                  {prog?.name} · {opp?.title}
                </p>
              </CardHeader>
              <CardContent className="space-y-4 text-xs text-[#1E293B]">
                <div className="grid gap-2 sm:grid-cols-2 rounded-[10px] bg-[#F5F6FA] p-4">
                  <p>
                    <strong>Email:</strong> {application.personal.email}
                  </p>
                  <p>
                    <strong>City/Country:</strong> {application.personal.city},{" "}
                    {application.personal.country}
                  </p>
                  <p>
                    <strong>Phone:</strong>{" "}
                    {isMinor && !revealedMinor
                      ? "Hidden (Minor)"
                      : application.personal.phone}
                  </p>
                  <p>
                    <strong>DOB:</strong>{" "}
                    {isMinor && !revealedMinor
                      ? "Hidden (Minor)"
                      : application.personal.dateOfBirth}
                  </p>
                </div>

                {isMinor && !revealedMinor && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!user) return;
                      setRevealedMinor(true);
                      auditService.log({
                        userId: user.id,
                        action: "reveal_minor_data",
                        module: "applications",
                        description: `Manager revealed minor DOB/phone on ${application.reference}`,
                        status: "success",
                      });
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Reveal minor details (audited)</span>
                  </Button>
                )}

                <p>
                  <strong>Why opportunity:</strong>{" "}
                  {application.motivation.whyOpportunity}
                </p>
                <p>
                  <strong>What to gain:</strong>{" "}
                  {application.motivation.whatToGain}
                </p>
                <p>
                  <strong>How to serve:</strong>{" "}
                  {application.motivation.howToServe}
                </p>
                <ApplicationDocuments documents={record.documents} status={record.status} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Coordinator Review Notes ({record.reviewNotes.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {record.reviewNotes.length === 0 ? (
                  <p className="text-[#64748B]">No review notes recorded yet.</p>
                ) : (
                  record.reviewNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] p-3"
                    >
                      <p className="font-bold text-[#14265B]">
                        {n.authorRole.replace(/_/g, " ")} · {formatDateTime(n.createdAt)}
                      </p>
                      <p className="mt-1">{n.note}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Decision Panel */}
          <div className="space-y-6">
            {canDecide && (
              <Card className="border-t-4 border-t-[#EF863E]">
                <CardHeader>
                  <CardTitle className="text-lg">Final Decision</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField id="mgr-note" label="Decision note (optional)">
                    <Textarea
                      id="mgr-note"
                      rows={3}
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder="Message recorded in timeline and applicant notification..."
                    />
                  </FormField>
                  <div className="grid gap-2">
                    <PrimaryButton
                      size="sm"
                      onClick={() => setPendingDecision("accepted")}
                    >
                      Accept Application
                    </PrimaryButton>
                    <SecondaryButton
                      size="sm"
                      onClick={() => setPendingDecision("waitlisted")}
                    >
                      Waitlist Application
                    </SecondaryButton>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setPendingDecision("rejected")}
                    >
                      Reject Application
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {application.status === "accepted" && (
              <Card className="border-2 border-[#15803D]">
                <CardHeader>
                  <CardTitle className="text-lg text-[#15803D]">
                    Add to Class
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Select value={cohortId} onValueChange={setCohortId}>
                    <SelectTrigger aria-label="Class">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={COURSE_CLASS}>This course&apos;s class</SelectItem>
                      {programCohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <PrimaryButton
                    size="sm"
                    className="w-full"
                    onClick={() => setEnrollConfirmOpen(true)}
                  >
                    Add to Class
                  </PrimaryButton>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <ConfirmationDialog
          open={Boolean(pendingDecision)}
          onOpenChange={(open) => !open && setPendingDecision(null)}
          variant={pendingDecision === "rejected" ? "destructive" : "default"}
          title={`Confirm "${pendingDecision}" for ${application.reference}?`}
          description="This records the decision in the history timeline and notifies the applicant."
          confirmLabel="Confirm Decision"
          onConfirm={async () => {
            if (!pendingDecision) return;
            await applicationsService.changeStatus(
              application.id,
              pendingDecision,
              decisionNote.trim() || undefined
            );
            toast.success(`Application marked ${pendingDecision}.`);
          }}
        />

        <ConfirmationDialog
          open={enrollConfirmOpen}
          onOpenChange={setEnrollConfirmOpen}
          title="Add this student to the class?"
          description="The student can open the lessons at once."
          confirmLabel="Add to Class"
          onConfirm={async () => {
            if (!user) return;
            await operationsService.enrollApplicantIntoCohort({
              applicationId: application.id,
              cohortId: cohortId === COURSE_CLASS ? undefined : cohortId,
              actorId: user.id,
            });
            toast.success("Added to the class. The student can start learning.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
