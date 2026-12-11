"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { applicationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Application } from "@/types";

export default function ApplicantApplicationsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { applications, opportunities, programs } = state.db;

  const [withdrawTarget, setWithdrawTarget] = React.useState<Application | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = React.useState<Application | null>(
    null
  );

  const myApps = React.useMemo(
    () =>
      applications
        .filter((a) => a.applicantId === user?.id)
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        ),
    [applications, user?.id]
  );

  const columns: ColumnDef<Application, unknown>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) => (
        <Link
          href={`/applicant/applications/${row.original.id}`}
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          {row.original.reference}
        </Link>
      ),
    },
    {
      id: "program",
      header: "Program",
      accessorFn: (row) =>
        programs.find((p) => p.id === row.programId)?.shortName ?? "Songa",
    },
    {
      id: "opportunity",
      header: "Opportunity",
      accessorFn: (row) =>
        opportunities.find((o) => o.id === row.opportunityId)?.title ?? "—",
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
      header: "Last Updated",
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
  ];

  const canWithdraw = (status: Application["status"]) =>
    ["submitted", "under_review", "information_required", "waitlisted"].includes(
      status
    );

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Applications">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              View submitted applications, resume drafts, or respond to reviewer
              requests.
            </p>
            <PrimaryButton size="sm" asChild>
              <Link href="/applicant/applications/new">
                <Plus className="h-4 w-4" />
                <span>New Application</span>
              </Link>
            </PrimaryButton>
          </div>

          <DataTable
            data={myApps}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search by reference or program..."
            emptyTitle="No applications yet"
            emptyDescription="Start an application from Explore Programs or Opportunities."
            rowActions={(app) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href={`/applicant/applications/${app.id}`}>View</Link>
                </Button>
                {app.status === "draft" && (
                  <>
                    <Button type="button" variant="secondary" size="sm" asChild>
                      <Link
                        href={`/applicant/applications/new?draftId=${app.id}`}
                      >
                        Edit
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTarget(app)}
                    >
                      Delete
                    </Button>
                  </>
                )}
                {app.status === "information_required" && (
                  <Button type="button" variant="default" size="sm" asChild>
                    <Link href={`/applicant/applications/${app.id}`}>
                      Respond
                    </Link>
                  </Button>
                )}
                {canWithdraw(app.status) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setWithdrawTarget(app)}
                  >
                    Withdraw
                  </Button>
                )}
              </div>
            )}
          />
        </div>

        <ConfirmationDialog
          open={Boolean(withdrawTarget)}
          onOpenChange={(open) => !open && setWithdrawTarget(null)}
          variant="destructive"
          title={`Withdraw ${withdrawTarget?.reference}?`}
          description="Withdrawing cancels consideration for this intake in the demo."
          confirmLabel="Withdraw application"
          onConfirm={async () => {
            if (!withdrawTarget) return;
            await applicationsService.withdraw(withdrawTarget.id);
            toast.success("Application withdrawn in this demo.");
          }}
        />

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={`Delete draft ${deleteTarget?.reference}?`}
          description="This permanently removes your saved draft from the demo store."
          confirmLabel="Delete draft"
          onConfirm={async () => {
            if (!deleteTarget) return;
            await applicationsService.deleteDraft(deleteTarget.id);
            toast.success("Draft deleted.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
