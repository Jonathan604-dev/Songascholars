"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { mapLiveApplication } from "@/features/applications/live-application-adapter";
import { FileChip } from "@/features/student/AssignmentParts";
import {
  applicationLabel,
  applicationNext,
  canWithdraw,
} from "@/features/student/application-status";
import { ApiClientError } from "@/lib/api/client";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { useLive } from "@/lib/realtime/useLive";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatBytes, formatDate, formatDateTime } from "@/lib/utils/formatters";
import type { Application } from "@/types";
import { useLanguage } from "@/lib/i18n/useLanguage";

interface LiveDetail {
  application: Application | null;
  opportunityTitle?: string;
  programName?: string;
}

export default function ApplicantApplicationDetailPage() {
  const { t } = useLanguage();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const { data: live, error, loading, reload } = useLive<LiveDetail>(
    user && params.id ? `${user.id}:${params.id}` : null,
    async () => {
      const userId = user?.id ?? "";
      try {
        const [row, mine] = await Promise.all([
          liveApplicationsApi.getById(params.id, userId),
          liveApplicationsApi.listMine(userId) as Promise<{
            items?: Array<Record<string, unknown>>;
          }>,
        ]);
        const summary = (mine.items ?? []).find((m) => m.id === params.id);
        return {
          application: mapLiveApplication(row),
          opportunityTitle: summary?.opportunity_title
            ? String(summary.opportunity_title)
            : undefined,
          programName: summary?.program_name ? String(summary.program_name) : undefined,
        };
      } catch (err) {
        // Not there, or somebody else's: loading again would not help.
        if (err instanceof ApiClientError && [400, 403, 404, 422].includes(err.status)) {
          return { application: null };
        }
        throw err;
      }
    },
    ["applications", "learning"]
  );

  const application = live?.application;
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);

  if (loading || !user) {
    return (
      <DashboardRouteGuard allowedRole="applicant">
        <DashboardShell role="applicant" pageTitle={t("My Application")}>
          <div className="space-y-6" aria-busy="true">
            <Skeleton className="h-9 w-64" />
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Skeleton className="h-40 w-full rounded-[12px]" />
                <Skeleton className="h-56 w-full rounded-[12px]" />
              </div>
              <Skeleton className="h-56 w-full rounded-[12px]" />
            </div>
          </div>
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  if (!live) {
    return (
      <DashboardRouteGuard allowedRole="applicant">
        <DashboardShell role="applicant" pageTitle={t("My Application")}>
          <ErrorState
            title={t("Could not load your application")}
            message={t(error ?? "Please try again.")}
            onRetry={() => void reload(true)}
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  if (!application) {
    return (
      <DashboardRouteGuard allowedRole="applicant">
        <DashboardShell role="applicant" pageTitle={t("My Application")}>
          <EmptyState
            title={t("Application not found")}
            description={t("This application is not in your account.")}
            action={
              <SecondaryButton asChild>
                <Link href="/applicant/applications">{t("Back to My Applications")}</Link>
              </SecondaryButton>
            }
          />
        </DashboardShell>
      </DashboardRouteGuard>
    );
  }

  const { opportunityTitle, programName } = live;
  const visibleNotes = application.reviewNotes.filter((n) => n.visibleToApplicant);
  const asked = application.status === "information_required";
  // What the team wrote when they asked, unless it is already one of the notes
  const lastRequest = application.history
    .filter((h) => h.to === "information_required" && h.note)
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt))[0]?.note;
  const question = visibleNotes.some((n) => n.note === lastRequest) ? undefined : lastRequest;
  const notes = visibleNotes.map((n) => (
    <div key={n.id} className="rounded-[8px] border border-[#E5E7EB] bg-white p-3 text-sm">
      <p className="text-xs font-bold text-[#14265B]">{t("Songa team ·")}{" "}{formatDate(n.createdAt)}</p>
      <p className="mt-1 whitespace-pre-line text-[#1E293B]">{t(n.note)}</p>
    </div>
  ));

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell
        role="applicant"
        pageTitle={t("Application {0}", application.reference)}
      >
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="sm" asChild>
                <Link href="/applicant/applications">
                  <ArrowLeft className="h-4 w-4" />
                  <span>{t("All applications")}</span>
                </Link>
              </Button>
              <StatusBadge
                status={application.status}
                labelOverride={t(applicationLabel(application.status))}
                className="normal-case"
              />
              <span className="text-xs text-[#64748B]">
                {t("Updated")}{" "}{formatDateTime(application.updatedAt)}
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
                <span>{t("Print")}</span>
              </Button>
              {application.status === "draft" && (
                <PrimaryButton size="sm" asChild>
                  <Link
                    href={`/applicant/applications/new?draftId=${application.id}`}
                  >
                    {t("Finish it")}
                  </Link>
                </PrimaryButton>
              )}
              {canWithdraw(application.status) && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setWithdrawOpen(true)}
                >
                  {t("Withdraw")}
                </Button>
              )}
            </div>
          </div>

          {!asked && (
            <p className="text-sm text-[#1E293B]">{t(applicationNext(application.status))}</p>
          )}

          {application.status === "enrolled" && (
            <PrimaryButton size="sm" asChild>
              <Link href="/applicant/my-courses">{t("Start learning")}</Link>
            </PrimaryButton>
          )}

          {asked && (
            <Card className="border-2 border-[#EF863E] bg-[#FDEEE3]/50">
              <CardHeader>
                <CardTitle className="text-lg">
                  {t("We need something more from you")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {notes}
                <div className="space-y-3 text-sm text-[#1E293B]">
                  {question && (
                    <p className="whitespace-pre-line break-words font-bold">{question}</p>
                  )}
                  <p>{t("Change your answers or add the files we asked for, then send it again.")}</p>
                  <div className="flex flex-wrap gap-3">
                    <PrimaryButton size="sm" asChild>
                      <Link href={`/applicant/applications/new?draftId=${application.id}`}>
                        {t("Change and send again")}
                      </Link>
                    </PrimaryButton>
                    <Button size="sm" variant="secondary" asChild>
                      <Link href="/applicant/messages">{t("Write to the Songa team")}</Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {!asked && notes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t("Messages from the Songa team")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">{notes}</CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>{opportunityTitle ?? t("My application")}</CardTitle>
                  <p className="text-xs font-bold text-[#D9702A]">
                    {programName}
                  </p>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <p className="text-xs font-bold text-[#64748B]">{t("Applicant")}</p>
                    <p className="font-bold text-[#14265B]">
                      {application.personal.firstName}{" "}
                      {application.personal.lastName}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {[application.personal.email, application.personal.phone]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#64748B]">{t("Education")}</p>
                    <p className="font-bold text-[#14265B]">
                      {application.education.currentLevel || "—"}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {[application.education.institution, application.education.yearOrLevel]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">{t("My Answers")}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-[#1E293B]">
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      {t("Why I want this course")}
                    </p>
                    <p className="mt-1">
                      {application.motivation.whyOpportunity || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      {t("What I want to learn")}
                    </p>
                    <p className="mt-1">
                      {application.motivation.whatToGain || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">
                      {t("How I will help others")}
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
                    {t("My Files")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {application.documents.length === 0 ? (
                    <p className="text-sm text-[#64748B]">
                      {t("No files.")}
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {application.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] px-3 py-2"
                        >
                          <FileChip fileName={`${doc.name} (${doc.category})`} documentId={doc.id} />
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
                <CardTitle className="text-lg">{t("What Happened")}</CardTitle>
              </CardHeader>
              <CardContent>
                {application.history.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    {t("You have not sent it yet.")}
                  </p>
                ) : (
                  <ol className="space-y-4 border-l-2 border-[#EF863E] pl-4">
                    {application.history.map((item) => (
                      <li key={item.id} className="space-y-1 text-xs">
                        <StatusBadge
                          status={item.to}
                          labelOverride={t(applicationLabel(item.to))}
                          className="normal-case"
                        />
                        <p className="text-[#64748B]">
                          {formatDateTime(item.changedAt)}
                        </p>
                        {item.note && (
                          <p className="text-[#1E293B]">{t(item.note)}</p>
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
          title={t("Withdraw this application?")}
          description={t("We will stop looking at it.")}
          confirmLabel={t("Withdraw")}
          onConfirm={async () => {
            try {
              await liveApplicationsApi.withdraw(application.id);
              await Promise.all([
                invalidateEntityCache("applications"),
                invalidateEntityCache("learning"),
              ]);
              toast.success(t("Application withdrawn."));
              router.push("/applicant/applications");
            } catch (err) {
              toast.error(
                err instanceof Error && err.message
                  ? err.message
                  : t("Could not withdraw application.")
              );
            }
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
