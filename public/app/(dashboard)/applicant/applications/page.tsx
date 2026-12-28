"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  PenLine,
} from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CountCard } from "@/components/shared/CountCard";
import { ErrorState } from "@/components/shared/States";
import {
  applicationLabel,
  applicationNext,
  canWithdraw,
  isWaitingForAnswer,
  needsLearner,
} from "@/features/student/application-status";
import { applicationHref } from "@/features/student/course-application";
import { classroomHref } from "@/features/student/learner-data";
import {
  useStudentWorkspace,
  type StudentApplicationItem,
} from "@/features/student/useStudentWorkspace";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

export default function ApplicantApplicationsPage() {
  const { t } = useLanguage();
  const compactTables = useDemoStore((s) => s.compactTables);
  const { data, loading, error, reload } = useStudentWorkspace();
  const [withdrawTarget, setWithdrawTarget] =
    React.useState<StudentApplicationItem | null>(null);

  const applications = data?.applications ?? [];

  const joinedByCourse = React.useMemo(
    () => new Map((data?.enrolledCourses ?? []).map((c) => [c.courseId, c])),
    [data?.enrolledCourses]
  );

  const counts = React.useMemo(() => {
    return {
      total: applications.length,
      pending: applications.filter((a) => isWaitingForAnswer(a.status)).length,
      needsMe: applications.filter((a) => needsLearner(a.status)).length,
      enrolled: applications.filter((a) => a.status === "enrolled").length,
    };
  }, [applications]);

  const asked = applications.filter((a) => a.status === "information_required");

  const columns: ColumnDef<StudentApplicationItem, unknown>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) => (
        <span className="font-bold text-[#14265B]">{row.original.reference}</span>
      ),
    },
    {
      accessorKey: "opportunityTitle",
      header: "Course",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#14265B]">
            {row.original.opportunityTitle}
          </p>
          <p className="text-xs text-[#64748B]">
            {row.original.programShortName}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "submittedAt",
      header: "Sent",
      cell: ({ row }) =>
        row.original.submittedAt ? formatDate(row.original.submittedAt) : t("Not sent yet"),
    },
    {
      id: "status",
      // The words on the screen, so that search finds them
      accessorFn: (a) => applicationLabel(a.status),
      header: "Status",
      cell: ({ row }) => (
        <div className="max-w-[240px] space-y-1">
          <StatusBadge
            status={row.original.status}
            labelOverride={t(applicationLabel(row.original.status))}
            className="normal-case"
          />
          <p className="text-xs text-[#64748B]">{t(applicationNext(row.original.status))}</p>
        </div>
      ),
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("My Applications")}>
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="space-y-2 p-4">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-8 w-14" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Skeleton className="h-64 w-full rounded-[12px]" />
          </div>
        ) : !data ? (
          <ErrorState
            title={t("Could not load your applications")}
            message={t(error ?? "Please try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B]">
                {t("See the answer to every course you applied for.")}
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href="/applicant/courses">
                  <Compass className="h-4 w-4" />
                  <span>{t("Browse Courses")}</span>
                </Link>
              </PrimaryButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <CountCard label={t("All applications")} value={counts.total} icon={FileText} />
              <CountCard label={t("Waiting for us")} value={counts.pending} tone="blue" icon={Clock} />
              <CountCard label={t("Waiting for you")} value={counts.needsMe} tone="orange" icon={PenLine} />
              <CountCard label={t("Joined")} value={counts.enrolled} tone="green" icon={GraduationCap} />
            </div>

            {asked.map((app) => (
              <div
                key={app.id}
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border-2 border-[#EF863E] p-4"
              >
                <p className="text-sm text-[#1E293B]">
                  <span className="font-bold text-[#14265B]">{app.opportunityTitle}:</span>{" "}{t("we need something more from you.")}
                </p>
                <PrimaryButton size="sm" asChild>
                  <Link href={applicationHref(app)}>{t("See what we need")}</Link>
                </PrimaryButton>
              </div>
            ))}

            <DataTable
              data={applications}
              columns={columns}
              compact={compactTables}
              searchPlaceholder={t("Search by reference or course...")}
              emptyTitle={t("No applications yet")}
              emptyDescription={t("Open Browse Courses and press Apply on the course you want.")}
              rowActions={(app) => {
                const joined = joinedByCourse.get(app.opportunityId);
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {app.status === "enrolled" && joined && (
                      <PrimaryButton size="sm" asChild>
                        <Link href={classroomHref(joined)}>
                          <span>{t("Go to course")}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </PrimaryButton>
                    )}
                    <SecondaryButton size="sm" asChild>
                      <Link href={applicationHref(app)}>
                        {app.status === "draft"
                          ? t("Finish it")
                          : app.status === "information_required"
                            ? t("Answer")
                            : t("Open")}
                      </Link>
                    </SecondaryButton>
                    {canWithdraw(app.status) && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setWithdrawTarget(app)}
                      >
                        {t("Withdraw")}
                      </Button>
                    )}
                  </div>
                );
              }}
            />
          </div>
        )}

        <ConfirmationDialog
          open={Boolean(withdrawTarget)}
          onOpenChange={(open) => !open && setWithdrawTarget(null)}
          variant="destructive"
          title={t("Withdraw this application?")}
          description={t("We will stop looking at your application for \"{0}\".", withdrawTarget?.opportunityTitle ?? "this course")}
          confirmLabel={t("Withdraw")}
          onConfirm={async () => {
            if (!withdrawTarget) return;
            try {
              await liveApplicationsApi.withdraw(withdrawTarget.id);
              await Promise.all([
                invalidateEntityCache("applications"),
                invalidateEntityCache("learning"),
              ]);
              await reload(true);
              toast.success(t("Application withdrawn."));
              setWithdrawTarget(null);
            } catch (err) {
              toast.error(
                err instanceof Error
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
