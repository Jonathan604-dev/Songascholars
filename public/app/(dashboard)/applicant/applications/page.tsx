"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  GraduationCap,
} from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
  type StudentApplicationItem,
} from "@/features/student/useStudentWorkspace";
import { liveApplicationsApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantApplicationsPage() {
  const compactTables = useDemoStore((s) => s.compactTables);
  const { data, loading, reload } = useStudentWorkspace();
  const [withdrawTarget, setWithdrawTarget] =
    React.useState<StudentApplicationItem | null>(null);

  const applications = data?.applications ?? [];

  const enrolledByProgram = React.useMemo(
    () =>
      new Map(
        (data?.enrolledCourses ?? []).map((c) => [c.programId, c.cohortId])
      ),
    [data?.enrolledCourses]
  );

  const counts = React.useMemo(() => {
    return {
      total: applications.length,
      pending: applications.filter((a) =>
        ["submitted", "under_review", "information_required", "waitlisted"].includes(
          a.status
        )
      ).length,
      accepted: applications.filter((a) => a.status === "accepted").length,
      enrolled: applications.filter((a) => a.status === "enrolled").length,
    };
  }, [applications]);

  const canWithdraw = (status: string) =>
    ["submitted", "under_review", "information_required", "waitlisted"].includes(
      status
    );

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
      header: "Submitted",
      cell: ({ row }) =>
        row.original.submittedAt ? formatDate(row.original.submittedAt) : "Draft",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Applications">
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
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B]">
                Track every course application submitted to Songa Leadership
                Academy and Songa Girls Initiative.
              </p>
              <PrimaryButton size="sm" asChild>
                <Link href="/applicant/courses">
                  <Compass className="h-4 w-4" />
                  <span>Browse Courses</span>
                </Link>
              </PrimaryButton>
            </div>

            {/* 4 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Applications
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {counts.total}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <FileText className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Pending Review
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {counts.pending}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Clock className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Accepted
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {counts.accepted}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Enrolled
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {counts.enrolled}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            <DataTable
              data={applications}
              columns={columns}
              compact={compactTables}
              searchPlaceholder="Search by reference or course..."
              emptyTitle="No applications yet"
              emptyDescription="Browse courses and click Apply to Start to submit your first application."
              rowActions={(app) => {
                const cohortId = enrolledByProgram.get(app.programId);
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {app.status === "enrolled" && cohortId && (
                      <PrimaryButton size="sm" asChild>
                        <Link href={`/applicant/my-courses/${cohortId}`}>
                          <span>Classroom</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </PrimaryButton>
                    )}
                    {canWithdraw(app.status) && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setWithdrawTarget(app)}
                      >
                        Withdraw
                      </Button>
                    )}
                    {!canWithdraw(app.status) &&
                      !(app.status === "enrolled" && cohortId) && (
                        <Badge variant="outline">
                          {app.status.replace(/_/g, " ")}
                        </Badge>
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
          title={`Withdraw application ${withdrawTarget?.reference}?`}
          description="Your application will be marked as withdrawn in the database."
          confirmLabel="Withdraw"
          onConfirm={async () => {
            if (!withdrawTarget) return;
            try {
              await liveApplicationsApi.withdraw(withdrawTarget.id);
              await invalidateEntityCache("applications");
              await reload(true);
              toast.success("Application withdrawn.");
              setWithdrawTarget(null);
            } catch (err) {
              toast.error(
                err instanceof Error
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
