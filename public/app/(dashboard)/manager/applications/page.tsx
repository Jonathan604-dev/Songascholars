"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatDate } from "@/lib/utils/formatters";
import type { Application } from "@/types";

export default function ManagerApplicationsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [programFilters, setProgramFilters] = React.useState<string[]>([]);
  const [statusFilters, setStatusFilters] = React.useState<string[]>([]);
  const [selectedApps, setSelectedApps] = React.useState<Application[]>([]);
  const [bulkAction, setBulkAction] = React.useState<{
    ids: string[];
    status: "accepted" | "waitlisted" | "rejected";
  } | null>(null);

  const filtered = React.useMemo(() => {
    return scope.applications
      .filter((a) => {
        if (programFilters.length > 0 && !programFilters.includes(a.programId)) {
          return false;
        }
        if (statusFilters.length > 0 && !statusFilters.includes(a.status)) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [scope.applications, programFilters, statusFilters]);

  const columns: ColumnDef<Application, unknown>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) => (
        <Link
          href={`/manager/applications/${row.original.id}`}
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          {row.original.reference}
        </Link>
      ),
    },
    {
      id: "applicant",
      header: "Applicant",
      accessorFn: (r) => `${r.personal.firstName} ${r.personal.lastName}`,
      cell: ({ row }) => {
        const age = calculateAge(row.original.personal.dateOfBirth);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[#14265B]">
              {row.original.personal.firstName} {row.original.personal.lastName}
            </span>
            {age !== null && age < 18 && (
              <Badge variant="warning" className="text-[10px]">
                Minor
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "program",
      header: "Program",
      accessorFn: (r) =>
        scope.programs.find((p) => p.id === r.programId)?.shortName ?? "Songa",
    },
    {
      accessorKey: "recommendation",
      header: "Coordinator Rec.",
      cell: ({ row }) =>
        row.original.recommendation ? (
          <Badge variant="orange" className="capitalize">
            {row.original.recommendation}
          </Badge>
        ) : (
          <span className="text-xs text-[#64748B]">—</span>
        ),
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

  const decidableSelectedIds = selectedApps
    .filter((a) =>
      ["submitted", "under_review", "waitlisted"].includes(a.status)
    )
    .map((a) => a.id);

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Applications & Decisions">
        <div className="space-y-4">
          {decidableSelectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] px-4 py-3 text-sm">
              <span className="font-bold text-[#14265B]">
                {decidableSelectedIds.length} eligible application(s) selected
              </span>
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: decidableSelectedIds,
                      status: "accepted",
                    })
                  }
                >
                  Bulk Accept
                </PrimaryButton>
                <SecondaryButton
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: decidableSelectedIds,
                      status: "waitlisted",
                    })
                  }
                >
                  Bulk Waitlist
                </SecondaryButton>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: decidableSelectedIds,
                      status: "rejected",
                    })
                  }
                >
                  Bulk Reject
                </Button>
              </div>
            </div>
          )}

          <DataTable
            data={filtered}
            columns={columns}
            enableSelection
            onSelectionChange={setSelectedApps}
            compact={state.compactTables}
            searchPlaceholder="Search reference or applicant..."
            csvExport={{
              moduleName: "manager-applications",
              columns: [
                { header: "Reference", accessor: (r) => r.reference },
                {
                  header: "Applicant",
                  accessor: (r) =>
                    `${r.personal.firstName} ${r.personal.lastName}`,
                },
                {
                  header: "Recommendation",
                  accessor: (r) => r.recommendation ?? "",
                },
                { header: "Status", accessor: (r) => r.status },
              ],
            }}
            toolbarExtra={
              <div className="flex flex-wrap gap-2">
                <FilterDropdown
                  label="Program"
                  options={scope.programs.map((p) => ({
                    value: p.id,
                    label: p.shortName,
                  }))}
                  selected={programFilters}
                  onChange={setProgramFilters}
                />
                <FilterDropdown
                  label="Status"
                  options={[
                    "submitted",
                    "under_review",
                    "information_required",
                    "accepted",
                    "waitlisted",
                    "rejected",
                    "enrolled",
                  ].map((s) => ({ value: s, label: s.replace(/_/g, " ") }))}
                  selected={statusFilters}
                  onChange={setStatusFilters}
                />
              </div>
            }
            rowActions={(app) => (
              <Button type="button" variant="secondary" size="sm" asChild>
                <Link href={`/manager/applications/${app.id}`}>Review</Link>
              </Button>
            )}
          />
        </div>

        <ConfirmationDialog
          open={Boolean(bulkAction)}
          onOpenChange={(open) => !open && setBulkAction(null)}
          variant={bulkAction?.status === "rejected" ? "destructive" : "default"}
          title={`Mark ${bulkAction?.ids.length ?? 0} application(s) as ${bulkAction?.status}?`}
          description="Applicants will receive a simulated status notification in the platform."
          confirmLabel={`Confirm ${bulkAction?.status ?? ""}`}
          onConfirm={async () => {
            if (!user || !bulkAction) return;
            await operationsService.bulkDecideApplications({
              applicationIds: bulkAction.ids,
              status: bulkAction.status,
              actorId: user.id,
            });
            toast.success(
              `Updated ${bulkAction.ids.length} application(s) to ${bulkAction.status}.`
            );
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
