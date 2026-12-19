"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { mapLiveApplication } from "@/features/applications/live-application-adapter";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { siteConfig } from "@/lib/config/site.config";
import { applicationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate, formatDateTime } from "@/lib/utils/formatters";
import type { Application } from "@/types";

const IS_LIVE = !siteConfig.demoMode;

interface LiveDetail {
  application: Application;
  opportunityTitle?: string;
  programName?: string;
}

export default function ApplicantApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { applications, opportunities, programs } = state.db;

  const [live, setLive] = React.useState<LiveDetail | null>(null);
  const [liveStatus, setLiveStatus] = React.useState<"loading" | "ready" | "missing">(
    "loading"
  );

  React.useEffect(() => {
    if (!IS_LIVE || !user || !params.id) return;
    let cancelled = false;
    (async () => {
      try {
        const [row, mine] = await Promise.all([
          liveApplicationsApi.getById(params.id, user.id),
          liveApplicationsApi
            .listMine(user.id)
            .catch(() => ({ items: [] })) as Promise<{
            items?: Array<Record<string, unknown>>;
          }>,
        ]);
        if (cancelled) return;
        const summary = (mine.items ?? []).find((m) => m.id === params.id);
        setLive({
          application: mapLiveApplication(row),
          opportunityTitle: summary?.opportunity_title
            ? String(summary.opportunity_title)
            : undefined,
          programName: summary?.program_name ? String(summary.program_name) : undefined,
        });
        setLiveStatus("ready");
      } catch {
        if (!cancelled) setLiveStatus("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const application = IS_LIVE
    ? live?.application
    : applications.find((a) => a.id === params.id && a.applicantId === user?.id);

  const [responseNote, setResponseNote] = React.useState("");
  const [submittingResponse, setSubmittingResponse] = React.useState(false);
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);

  if (IS_LIVE && liveStatus === "loading") {
    return (
      <DashboardRouteGuard allowedRole="applicant">
        <DashboardShell role="applicant" pageTitle="Application Details">
          <p className="py-12 text-center text-sm text-[#64748B]">
            Loading application…
          </p>
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  if (!application) {
    return (
      <DashboardRouteGuard allowedRole="applicant">
        <DashboardShell role="applicant" pageTitle="Application Details">
          <EmptyState
            title="Application not found"
            description="We could not locate this application under your account."
            action={
              <SecondaryButton asChild>
                <Link href="/applicant/applications">Back to My Applications</Link>
              </SecondaryButton>
            }
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  const opportunityTitle = IS_LIVE
    ? live?.opportunityTitle
    : opportunities.find((o) => o.id === application.opportunityId)?.title;
  const programName = IS_LIVE
    ? live?.programName
    : programs.find((p) => p.id === application.programId)?.name;
  const visibleNotes = application.reviewNotes.filter((n) => n.visibleToApplicant);
  const canWithdraw = [
    "submitted",
    "under_review",
    "information_required",
    "waitlisted",
  ].includes(application.status);

  const handleRespondToInfoRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responseNote.trim()) {
      toast.error("Please enter your response before resubmitting.");
      return;
    }
    setSubmittingResponse(true);
    try {
      state.updateDb((db) => ({
        ...db,
        applications: db.applications.map((app) =>
          app.id === application.id
            ? {
                ...app,
                reviewNotes: [
                  ...app.reviewNotes,
                  {
                    id: `note_${Date.now()}`,
                    authorId: user?.id ?? application.applicantId,
                    authorRole: "applicant",
                    note: `Applicant reply: ${responseNote.trim()}`,
                    createdAt: new Date().toISOString(),
                    visibleToApplicant: true,
                  },
                ],
              }
            : app
        ),
      }));
      await applicationsService.changeStatus(
        application.id,
        "submitted",
        `Applicant provided requested information: ${responseNote.trim()}`
      );
      setResponseNote("");
      toast.success("Response submitted and application returned to review.");
    } finally {
      setSubmittingResponse(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={`Application ${application.reference}`}
      >
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={application.status} />
              <span className="text-xs text-[#64748B]">
                Updated {formatDateTime(application.updatedAt)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                <span>Print</span>
              </Button>
              {application.status === "draft" && (
                <PrimaryButton size="sm" asChild>
                  <Link
                    href={`/applicant/applications/new?draftId=${application.id}`}
                  >
                    Edit Draft
                  </Link>
                </PrimaryButton>
              )}
              {canWithdraw && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setWithdrawOpen(true)}
                >
                  Withdraw
                </Button>
              )}
            </div>
          </div>

          {application.status === "information_required" && (
            <Card className="border-2 border-[#EF863E] bg-[#FDEEE3]/50">
              <CardHeader>
                <CardTitle className="text-lg">
                  Respond to Reviewer Information Request
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {visibleNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-[8px] border border-[#E5E7EB] bg-white p-3 text-xs"
                  >
                    <p className="font-bold text-[#14265B]">
                      Reviewer note · {formatDate(n.createdAt)}
                    </p>
                    <p className="mt-1 text-[#1E293B]">{n.note}</p>
                  </div>
                ))}
                {IS_LIVE ? (
                  <div className="space-y-3 text-xs text-[#1E293B]">
                    <p>
                      Update your answers or attach the requested documents, then
                      resubmit the application for review.
                    </p>
                    <PrimaryButton size="sm" asChild>
                      <Link
                        href={`/applicant/applications/new?draftId=${application.id}`}
                      >
                        Update &amp; Resubmit Application
                      </Link>
                    </PrimaryButton>
                  </div>
                ) : (
                <form onSubmit={handleRespondToInfoRequest} className="space-y-3">
                  <Textarea
                    rows={3}
                    value={responseNote}
                    onChange={(e) => setResponseNote(e.target.value)}
                    placeholder="Provide the requested clarification..."
                  />
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    loading={submittingResponse}
                  >
                    Submit Response &amp; Resubmit
                  </PrimaryButton>
                </form>
                )}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>{opportunityTitle ?? "Opportunity"}</CardTitle>
                  <p className="text-xs font-bold text-[#D9702A]">
                    {programName}
                  </p>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <p className="text-xs font-bold text-[#64748B]">Applicant</p>
                    <p className="font-bold text-[#14265B]">
                      {application.personal.firstName}{" "}
                      {application.personal.lastName}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {application.personal.email} · {application.personal.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#64748B]">Education</p>
                    <p className="font-bold text-[#14265B]">
                      {application.education.currentLevel}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {application.education.institution} (
                      {application.education.yearOrLevel})
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Motivation Responses</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-[#1E293B]">
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      Why this opportunity
                    </p>
                    <p className="mt-1">
                      {application.motivation.whyOpportunity || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      What they hope to gain
                    </p>
                    <p className="mt-1">
                      {application.motivation.whatToGain || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      How they will serve others
                    </p>
                    <p className="mt-1">
                      {application.motivation.howToServe || "—"}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {IS_LIVE ? "Attached Documents" : "Attached Documents (Simulated)"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {application.documents.length === 0 ? (
                    <p className="text-sm text-[#64748B]">
                      No documents attached.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {application.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] px-3 py-2"
                        >
                          <span className="font-bold text-[#14265B]">
                            {doc.name} ({doc.category})
                          </span>
                          <span className="text-[#64748B]">
                            {formatBytes(doc.sizeBytes)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Status Timeline */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Status Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                {application.history.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Draft created — not submitted yet.
                  </p>
                ) : (
                  <ol className="space-y-4 border-l-2 border-[#EF863E] pl-4">
                    {application.history.map((item) => (
                      <li key={item.id} className="space-y-1 text-xs">
                        <StatusBadge status={item.to} />
                        <p className="text-[#64748B]">
                          {formatDateTime(item.changedAt)}
                        </p>
                        {item.note && (
                          <p className="text-[#1E293B]">{item.note}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <ConfirmationDialog
          open={withdrawOpen}
          onOpenChange={setWithdrawOpen}
          variant="destructive"
          title={`Withdraw ${application.reference}?`}
          description="Are you sure you want to withdraw this application in the platform?"
          confirmLabel="Withdraw"
          onConfirm={async () => {
            try {
              if (IS_LIVE) {
                await liveApplicationsApi.withdraw(application.id);
              } else {
                await applicationsService.withdraw(application.id);
              }
              toast.success("Application withdrawn.");
              router.push("/applicant/applications");
            } catch (err) {
              toast.error(
                err instanceof Error && err.message
                  ? err.message
                  : "Could not withdraw application."
              );
            }
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
