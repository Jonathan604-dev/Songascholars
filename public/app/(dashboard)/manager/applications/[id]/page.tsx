"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Download, Eye, ShieldCheck } from "lucide-react";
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
import { getManagerScope } from "@/features/managers/manager-selectors";
import { useApplicationReviewDetails } from "@/features/managers/useApplicationReviewDetails";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { getRoleDefinition } from "@/lib/config/roles.config";
import {
  applicationsService,
  auditService,
  operationsService,
} from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatBytes, formatDateTime } from "@/lib/utils/formatters";

function yesNo(value: boolean | undefined): string | undefined {
  return value === undefined ? undefined : value ? "Yes" : "No";
}

function DetailGroup({
  title,
  rows,
}: {
  title: string;
  rows: Array<[label: string, value: string | undefined]>;
}) {
  const filled = rows.filter(([, value]) => value?.trim());
  return (
    <div>
      <p className="font-bold text-[#14265B]">{title}</p>
      {filled.length === 0 ? (
        <p className="mt-1 text-[#64748B]">Not provided.</p>
      ) : (
        <dl className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {filled.map(([label, value]) => (
            <div key={label}>
              <dt className="inline font-semibold">{label}: </dt>
              <dd className="inline">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function ManagerApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const application = scope.applications.find((a) => a.id === params.id);
  const [revealedMinor, setRevealedMinor] = React.useState(false);
  const [decisionNote, setDecisionNote] = React.useState("");
  const [pendingDecision, setPendingDecision] = React.useState<
    "accepted" | "waitlisted" | "rejected" | null
  >(null);
  const [pickedCohortId, setPickedCohortId] = React.useState("");
  const [revealing, setRevealing] = React.useState(false);
  const review = useApplicationReviewDetails(application, user?.id);
  const [enrollConfirmOpen, setEnrollConfirmOpen] = React.useState(false);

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
  // Cohorts load after the page opens, so fall back to the first one here
  // rather than when the page is first drawn.
  const cohorts = scope.cohorts.filter((c) =>
    scope.activities.some(
      (a) => a.id === c.activityId && a.programId === application.programId
    )
  );
  const cohortId = pickedCohortId || cohorts[0]?.id || "";
  const { education, experience } = application;
  const guardian = application.personal.guardian;

  const handleReveal = async () => {
    if (!user) return;
    setRevealing(true);
    try {
      await auditService.recordMinorReveal({
        userId: user.id,
        target: { applicationId: application.id },
        description: `Manager revealed minor DOB/phone on ${application.reference}`,
      });
      setRevealedMinor(true);
      toast.info("Details shown. This view has been recorded.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not record this access, so the details stay hidden. Please try again.");
    } finally {
      setRevealing(false);
    }
  };

  const handleDownload = async (documentId: string) => {
    try {
      const res = await getPrivateDocumentDownloadUrl(documentId);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not open this document. Please try again.");
    }
  };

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
                    disabled={revealing}
                    onClick={handleReveal}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Reveal minor details (audited)</span>
                  </Button>
                )}

                {(isMinor || guardian) && (
                  <div className="flex items-start gap-2 rounded-[8px] bg-[#FDEEE3] p-3 text-[#14265B]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#D9702A]" />
                    <div className="space-y-1">
                      <p>
                        <strong>Guardian:</strong>{" "}
                        {guardian?.guardianName || "Not provided"}
                        {guardian?.relationship ? ` (${guardian.relationship})` : ""}
                      </p>
                      <p>
                        <strong>Guardian phone:</strong>{" "}
                        {isMinor && !revealedMinor
                          ? "Hidden (Minor)"
                          : guardian?.guardianPhone || "Not provided"}
                      </p>
                      <p>
                        <strong>Consent:</strong>{" "}
                        {guardian?.consentGiven ? "Received" : "Missing"}
                      </p>
                    </div>
                  </div>
                )}

                <DetailGroup
                  title="Education"
                  rows={[
                    ["Current level", education?.currentLevel],
                    ["School or institution", education?.institution],
                    ["Year or level", education?.yearOrLevel],
                    ["Field of study", education?.fieldOfStudy],
                    ["Highest qualification", education?.highestQualification],
                  ]}
                />
                <DetailGroup
                  title="Experience"
                  rows={[
                    ["Leadership roles", experience?.leadershipRoles],
                    ["Volunteering", experience?.volunteering],
                    ["Skills", experience?.skills?.join(", ")],
                    ["Coding experience", experience?.codingExperience],
                    ["Has a device", yesNo(experience?.hasDeviceAccess)],
                    ["Has internet access", yesNo(experience?.hasInternetAccess)],
                    ["Preferred way to learn", experience?.preferredMode?.replace("_", " ")],
                    ["Heard about us from", experience?.heardFrom],
                  ]}
                />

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
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Documents{review.loading || review.failed ? "" : ` (${review.documents.length})`}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {review.loading ? (
                  <p className="text-[#64748B]">Loading documents…</p>
                ) : review.failed ? (
                  <p className="text-[#B91C1C]">
                    Documents could not be loaded. Refresh the page to try again.
                  </p>
                ) : review.documents.length === 0 ? (
                  <p className="text-[#64748B]">No documents were attached.</p>
                ) : (
                  review.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] px-3 py-2"
                    >
                      <span>
                        {doc.name} · {formatBytes(doc.sizeBytes)}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(doc.id)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Open</span>
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Review Notes{review.loading || review.failed ? "" : ` (${review.reviewNotes.length})`}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {review.loading ? (
                  <p className="text-[#64748B]">Loading notes…</p>
                ) : review.failed ? (
                  <p className="text-[#B91C1C]">
                    Notes could not be loaded. Refresh the page to try again.
                  </p>
                ) : review.reviewNotes.length === 0 ? (
                  <p className="text-[#64748B]">No review notes recorded yet.</p>
                ) : (
                  review.reviewNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] p-3"
                    >
                      <p className="font-bold text-[#14265B]">
                        {getRoleDefinition(n.authorRole)?.label ?? n.authorRole} · {formatDateTime(n.createdAt)}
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
                    Enroll Into Cohort
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {cohorts.length === 0 && (
                    <p className="text-xs text-[#64748B]">
                      This program has no cohort yet. Create one on the Programs
                      page, then come back to enroll this applicant.
                    </p>
                  )}
                  <Select value={cohortId} onValueChange={setPickedCohortId}>
                    <SelectTrigger aria-label="Cohort">
                      <SelectValue placeholder="Choose a cohort" />
                    </SelectTrigger>
                    <SelectContent>
                      {cohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <PrimaryButton
                    size="sm"
                    className="w-full"
                    disabled={!cohortId}
                    onClick={() => setEnrollConfirmOpen(true)}
                  >
                    Enroll Applicant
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
          description="This saves the decision in the application history and notifies the applicant."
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
          title="Enroll accepted applicant into cohort?"
          description="Creates an active cohort enrollment and upgrades the user to Participant."
          confirmLabel="Confirm Enrollment"
          onConfirm={async () => {
            if (!user || !cohortId) throw new Error("Choose a cohort first.");
            await operationsService.enrollApplicantIntoCohort({
              applicationId: application.id,
              cohortId,
              actorId: user.id,
            });
            toast.success("Applicant enrolled and upgraded to Participant.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
