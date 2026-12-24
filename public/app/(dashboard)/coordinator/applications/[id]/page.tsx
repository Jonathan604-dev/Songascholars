"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Eye, ShieldCheck } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { liveApplicationsApi, liveCoordinatorApi } from "@/lib/api/live-services";
import { getPrivateDocumentDownloadUrl } from "@/lib/api/media-upload";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { usePermission } from "@/lib/permissions/use-permission";
import { useApplicationReviewDetails } from "@/features/managers/useApplicationReviewDetails";
import { auditService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatBytes, formatDateTime } from "@/lib/utils/formatters";
import type { Application } from "@/types";

export default function CoordinatorApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { can } = usePermission();
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const application = scope.applications.find((a) => a.id === params.id);
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);
  const review = useApplicationReviewDetails(application, user?.id);
  const reloadReview = review.reload;

  const syncWorkspaceAfterMutation = React.useCallback(async () => {
    await invalidateEntityCache("applications");
    await invalidateEntityCache("programs");
    if (!user?.id) return;
    const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(user.id, true);
    if (!ws) return;
    useDemoStore.getState().updateDb((prev) => ({
      ...prev,
      applications: Array.isArray(ws.applications)
        ? (ws.applications as typeof prev.applications)
        : prev.applications,
      enrollments: Array.isArray(ws.enrollments)
        ? (ws.enrollments as typeof prev.enrollments)
        : prev.enrollments,
      cohorts: Array.isArray(ws.cohorts)
        ? (ws.cohorts as typeof prev.cohorts)
        : prev.cohorts,
    }));
    reloadReview();
  }, [user?.id, reloadReview]);

  const [revealedMinor, setRevealedMinor] = React.useState(false);
  const [recommendation, setRecommendation] =
    React.useState<NonNullable<Application["recommendation"]>>("accept");
  const [recommendReason, setRecommendReason] = React.useState("");
  const [infoMessage, setInfoMessage] = React.useState("");
  const [noteText, setNoteText] = React.useState("");
  const [noteVisible, setNoteVisible] = React.useState(false);
  const [enrollCohortId, setEnrollCohortId] = React.useState(
    scope.cohorts[0]?.id ?? ""
  );
  const [enrollConfirmOpen, setEnrollConfirmOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  if (!application) {
    return (
      <DashboardRouteGuard allowedRole="coordinator">
        <DashboardShell role="coordinator" pageTitle="Review Application">
          <EmptyState
            title="Application not found in your assigned programs"
            description="Check your assigned programs or return to the applications list."
            action={
              <SecondaryButton asChild>
                <Link href={`${portalBase}/applications`}>Back to Applications</Link>
              </SecondaryButton>
            }
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  const opp = scope.opportunities.find((o) => o.id === application.opportunityId);
  const age = calculateAge(application.personal.dateOfBirth);
  const isMinor = age !== null && age < 18;
  const canApproveDirectly = can("applications:approve", {
    programId: application.programId,
  });

  const handleRevealMinor = async () => {
    if (!user) return;
    try {
      await auditService.recordMinorReveal({
        userId: user.id,
        target: { applicationId: application.id },
        description: `Coordinator revealed minor DOB/phone on ${application.reference}`,
      });
      setRevealedMinor(true);
      toast.info("Details shown. This view has been recorded.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not record this access, so the details stay hidden. Please try again.");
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

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !recommendReason.trim()) {
      toast.error("Please provide a recommendation rationale.");
      return;
    }
    setBusy(true);
    try {
      await liveApplicationsApi.recommend(
        application.id,
        recommendation,
        recommendReason.trim()
      );
      await syncWorkspaceAfterMutation();
      setRecommendReason("");
      toast.success(
        "Your recommendation was sent to the manager."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save recommendation.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !infoMessage.trim()) {
      toast.error("Enter a message explaining what information is needed.");
      return;
    }
    setBusy(true);
    try {
      await liveApplicationsApi.addNote(application.id, infoMessage.trim(), true);
      await liveApplicationsApi.decide(
        application.id,
        "information_required",
        infoMessage.trim()
      );
      await syncWorkspaceAfterMutation();
      setInfoMessage("");
      toast.success("Requested information and notified applicant.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not request information.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !noteText.trim()) return;
    setBusy(true);
    try {
      await liveApplicationsApi.addNote(
        application.id,
        noteText.trim(),
        noteVisible
      );
      await syncWorkspaceAfterMutation();
      setNoteText("");
      toast.success("Review note saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell
        role="coordinator"
        pageTitle={`Review ${application.reference}`}
      >
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Application answers */}
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={application.status} />
                    {isMinor && <Badge variant="warning">Minor (15–17)</Badge>}
                    {application.recommendation && (
                      <Badge variant="orange" className="capitalize">
                        Recommended: {application.recommendation}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="mt-2">
                    {application.personal.firstName}{" "}
                    {application.personal.lastName}
                  </CardTitle>
                  <p className="text-xs text-[#64748B]">{opp?.title}</p>
                </div>

                {application.status === "submitted" && (
                  <SecondaryButton
                    size="sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await liveApplicationsApi.decide(
                          application.id,
                          "under_review",
                          "Moved to coordinator review"
                        );
                        await syncWorkspaceAfterMutation();
                        toast.success("Application moved to Under Review.");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Could not update status.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Start Review
                  </SecondaryButton>
                )}
              </CardHeader>

              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2 rounded-[10px] bg-[#F5F6FA] p-4 text-xs">
                  <p>
                    <strong>Email:</strong> {application.personal.email}
                  </p>
                  <p>
                    <strong>Location:</strong> {application.personal.city},{" "}
                    {application.personal.country}
                  </p>
                  <p>
                    <strong>Phone:</strong>{" "}
                    {isMinor && !revealedMinor
                      ? "Hidden (Minor)"
                      : application.personal.phone}
                  </p>
                  <p>
                    <strong>Date of birth:</strong>{" "}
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
                    onClick={handleRevealMinor}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Reveal minor DOB &amp; phone (audited)</span>
                  </Button>
                )}

                {isMinor && (
                  <div className="flex items-center gap-2 rounded-[8px] bg-[#FDEEE3] p-3 text-xs text-[#14265B]">
                    <ShieldCheck className="h-4 w-4 text-[#D9702A]" />
                    <span>
                      Guardian:{" "}
                      {application.personal.guardian?.guardianName ?? "—"} (
                      {application.personal.guardian?.consentGiven
                        ? "Consent received"
                        : "Consent missing"}
                      )
                    </span>
                  </div>
                )}

                <div className="space-y-2 text-xs text-[#1E293B]">
                  <p>
                    <strong className="text-[#14265B]">Education:</strong>{" "}
                    {[
                      application.education.currentLevel,
                      application.education.institution,
                      application.education.yearOrLevel,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Not given"}
                  </p>
                  <p>
                    <strong className="text-[#14265B]">Why opportunity:</strong>{" "}
                    {application.motivation.whyOpportunity}
                  </p>
                  <p>
                    <strong className="text-[#14265B]">What to gain:</strong>{" "}
                    {application.motivation.whatToGain}
                  </p>
                  <p>
                    <strong className="text-[#14265B]">How to serve:</strong>{" "}
                    {application.motivation.howToServe}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#14265B]">
                    Attached Documents{review.loading || review.failed ? "" : ` (${review.documents.length})`}
                  </p>
                  {review.loading ? (
                    <p className="text-xs text-[#64748B]">Loading…</p>
                  ) : review.failed ? (
                    <p className="text-xs text-[#B91C1C]">
                      These could not be loaded. Refresh the page to try again.
                    </p>
                  ) : (
                    review.documents.length === 0 && (
                      <p className="text-xs text-[#64748B]">No documents were attached.</p>
                    )
                  )}
                  {review.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded border border-[#E5E7EB] px-3 py-2 text-xs"
                    >
                      <span>
                        {doc.name} ({doc.category})
                      </span>
                      <span className="flex items-center gap-2 text-[#64748B]">
                        {formatBytes(doc.sizeBytes)}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownload(doc.id)}
                        >
                          Open
                        </Button>
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Review notes */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Review Notes{review.loading || review.failed ? "" : ` (${review.reviewNotes.length})`}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {review.loading ? (
                    <p className="text-xs text-[#64748B]">Loading…</p>
                  ) : review.failed ? (
                    <p className="text-xs text-[#B91C1C]">
                      These could not be loaded. Refresh the page to try again.
                    </p>
                  ) : (
                    review.reviewNotes.length === 0 && (
                      <p className="text-xs text-[#64748B]">No notes yet.</p>
                    )
                  )}
                  {review.reviewNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] p-3 text-xs"
                  >
                    <div className="flex justify-between font-bold text-[#14265B]">
                      <span>
                        {n.authorRole.replace(/_/g, " ")} ·{" "}
                        {n.visibleToApplicant ? "Visible to applicant" : "Internal"}
                      </span>
                      <span className="text-[#64748B]">
                        {formatDateTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#1E293B]">{n.note}</p>
                  </div>
                ))}
                <form onSubmit={handleAddNote} className="space-y-2">
                  <Textarea
                    rows={2}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add review note..."
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="note-vis"
                        checked={noteVisible}
                        onCheckedChange={(v) => setNoteVisible(Boolean(v))}
                      />
                      <label htmlFor="note-vis" className="text-xs">
                        Visible to applicant
                      </label>
                    </div>
                    <SecondaryButton type="submit" size="sm" loading={busy}>
                      Add Note
                    </SecondaryButton>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Actions Column */}
          <div className="space-y-6">
            {/* Recommend to Manager */}
            <Card className="border-t-4 border-t-[#14265B]">
              <CardHeader>
                <CardTitle className="text-lg">
                  Coordinator Recommendation
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRecommend} className="space-y-3">
                  <FormField id="rec-sel" label="Recommendation">
                    <Select
                      value={recommendation}
                      onValueChange={(v) =>
                        setRecommendation(
                          v as NonNullable<Application["recommendation"]>
                        )
                      }
                    >
                      <SelectTrigger id="rec-sel">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="accept">Recommend Accept</SelectItem>
                        <SelectItem value="waitlist">
                          Recommend Waitlist
                        </SelectItem>
                        <SelectItem value="reject">Recommend Reject</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="rec-reason" label="Reason / forward note" required>
                    <Textarea
                      id="rec-reason"
                      rows={3}
                      value={recommendReason}
                      onChange={(e) => setRecommendReason(e.target.value)}
                      placeholder="Summary for Program Manager..."
                    />
                  </FormField>
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    loading={busy}
                    className="w-full"
                  >
                    Save &amp; Forward Recommendation
                  </PrimaryButton>
                </form>

                {canApproveDirectly ? (
                  <div className="mt-4 space-y-2 border-t border-[#E5E7EB] pt-4">
                    <p className="text-xs font-bold text-[#15803D]">
                      Direct Approval Enabled (Super Admin Setting)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["accepted", "waitlisted", "rejected"] as const).map(
                        (st) => (
                          <Button
                            key={st}
                            type="button"
                            variant={st === "rejected" ? "destructive" : "outline"}
                            size="sm"
                            onClick={async () => {
                              try {
                                await liveApplicationsApi.decide(
                                  application.id,
                                  st,
                                  "Decision recorded by coordinator"
                                );
                                await syncWorkspaceAfterMutation();
                                toast.success(`Application marked ${st}.`);
                              } catch (err) {
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Could not record decision."
                                );
                              }
                            }}
                          >
                            {st}
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] text-[#64748B]">
                    Final Accept/Reject decisions belong to the Program Manager
                    unless enabled in Super Admin settings.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Request Information */}
            {["submitted", "under_review"].includes(application.status) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Request More Information
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleRequestInfo} className="space-y-3">
                    <Textarea
                      rows={3}
                      value={infoMessage}
                      onChange={(e) => setInfoMessage(e.target.value)}
                      placeholder="Tell the applicant what you need..."
                    />
                    <SecondaryButton
                      type="submit"
                      size="sm"
                      loading={busy}
                      className="w-full"
                    >
                      Request Information
                    </SecondaryButton>
                  </form>
                </CardContent>
              </Card>
            )}

            {/* Enroll Accepted Applicant */}
            {application.status === "accepted" && (
              <Card className="border-2 border-[#15803D]">
                <CardHeader>
                  <CardTitle className="text-lg text-[#15803D]">
                    Enroll Into Cohort
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <FormField id="enr-coh" label="Select cohort">
                    <Select
                      value={enrollCohortId}
                      onValueChange={setEnrollCohortId}
                    >
                      <SelectTrigger id="enr-coh">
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
                  <PrimaryButton
                    size="sm"
                    className="w-full"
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
          open={enrollConfirmOpen}
          onOpenChange={setEnrollConfirmOpen}
          title="Enroll accepted applicant into cohort?"
          description="This creates a cohort enrollment and upgrades the applicant account to Participant in the platform."
          confirmLabel="Confirm Enrollment"
          onConfirm={async () => {
            if (!user || !enrollCohortId) return;
            try {
              await liveApplicationsApi.enroll(application.id, enrollCohortId);
              await syncWorkspaceAfterMutation();
              toast.success("Applicant enrolled. They are now a participant.");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Could not enroll applicant.");
            }
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
