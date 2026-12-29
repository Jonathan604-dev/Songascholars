"use client";

import * as React from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { operationsService } from "@/lib/services";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { calculateAge, formatDate } from "@/lib/utils/formatters";
import type { Application, RoleKey } from "@/types";

const DECISION_NAMES: Record<string, string> = {
  accepted: "accepted",
  waitlisted: "on the waiting list",
  rejected: "not accepted",
};

export function ApplicationsOversightView({
  role,
  detailBasePath,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
  detailBasePath?: string;
}) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { applications, programs } = useDepartmentDb();

  const [query, setQuery] = React.useState("");
  const [programFilters, setProgramFilters] = React.useState<string[]>([]);
  const [statusFilters, setStatusFilters] = React.useState<string[]>([]);
  const [selectedApps, setSelectedApps] = React.useState<Application[]>([]);
  const [bulkAction, setBulkAction] = React.useState<{
    ids: string[];
    status: "accepted" | "waitlisted" | "rejected";
  } | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications
      .filter((a) =>
        programFilters.length > 0 ? programFilters.includes(a.programId) : true
      )
      .filter((a) =>
        statusFilters.length > 0 ? statusFilters.includes(a.status) : true
      )
      .filter((a) => {
        if (!q) return true;
        return (
          a.reference.toLowerCase().includes(q) ||
          `${a.personal.firstName} ${a.personal.lastName}`
            .toLowerCase()
            .includes(q) ||
          a.personal.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [applications, programFilters, query, statusFilters]);

  const handleBulkConfirm = async () => {
    if (!actor || !bulkAction) return;
    try {
      await operationsService.bulkDecideApplications({
        applicationIds: bulkAction.ids,
        status: bulkAction.status,
        note: undefined,
        actorId: actor.id,
      });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
      return;
    }
    toast.success(
      `Done: ${bulkAction.ids.length} ${bulkAction.ids.length === 1 ? "person" : "people"}, ${DECISION_NAMES[bulkAction.status] ?? ""}.`
    );
    setBulkAction(null);
    setSelectedApps([]);
  };

  const handleExport = () => {
    exportToCsv("applications", filtered, [
      { header: "Reference", accessor: (r) => r.reference },
      {
        header: "Applicant",
        accessor: (r) => `${r.personal.firstName} ${r.personal.lastName}`,
      },
      { header: "Email", accessor: (r) => r.personal.email },
      {
        header: "Program",
        accessor: (r) =>
          programs.find((p) => p.id === r.programId)?.name ?? r.programId,
      },
      { header: "Status", accessor: (r) => r.status },
      { header: "Submitted", accessor: (r) => r.submittedAt ?? "" },
    ]);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  const columns: ColumnDef<Application>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) =>
        detailBasePath ? (
          <Link
            href={`${detailBasePath}/${row.original.id}`}
            className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
          >
            {row.original.reference}
          </Link>
        ) : (
          <span className="font-bold text-[#14265B]">
            {row.original.reference}
          </span>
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
            <div>
              <p className="font-semibold text-[#14265B]">
                {row.original.personal.firstName}{" "}
                {row.original.personal.lastName}
              </p>
              <p className="text-xs text-[#64748B]">
                {row.original.personal.email}
              </p>
            </div>
            {age !== null && age < 18 && (
              <Badge variant="warning" className="text-[10px]">
                Under 18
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
        programs.find((p) => p.id === r.programId)?.shortName ?? "Songa",
    },
    {
      accessorKey: "recommendation",
      header: "Advice",
      cell: ({ row }) =>
        row.original.recommendation ? (
          <Badge variant="orange" className="capitalize">
            {row.original.recommendation}
          </Badge>
        ) : (
          <span className="text-xs text-[#64748B]">None yet</span>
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

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Applications">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search a name, email or number"
              />
              <FilterDropdown
                label="Program"
                options={programs.map((p) => ({
                  value: p.id,
                  label: p.shortName,
                }))}
                selected={programFilters}
                onChange={setProgramFilters}
              />
              <FilterDropdown
                label="Status"
                options={[
                  { value: "submitted", label: "New" },
                  { value: "under_review", label: "Being read" },
                  { value: "accepted", label: "Accepted" },
                  { value: "waitlisted", label: "Waiting list" },
                  { value: "rejected", label: "Not accepted" },
                  { value: "enrolled", label: "In a class" },
                ]}
                selected={statusFilters}
                onChange={setStatusFilters}
              />
            </div>

            <SecondaryButton type="button" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Download list
            </SecondaryButton>
          </div>

          {selectedApps.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#EF863E]/40 bg-[#FDEEE3] p-3">
              <span className="text-xs font-bold text-[#14265B]">
                {selectedApps.length} application(s) selected
              </span>
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: selectedApps.map((a) => a.id),
                      status: "accepted",
                    })
                  }
                >
                  Accept
                </PrimaryButton>
                <SecondaryButton
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: selectedApps.map((a) => a.id),
                      status: "waitlisted",
                    })
                  }
                >
                  Waiting list
                </SecondaryButton>
                <SecondaryButton
                  size="sm"
                  onClick={() =>
                    setBulkAction({
                      ids: selectedApps.map((a) => a.id),
                      status: "rejected",
                    })
                  }
                >
                  Do not accept
                </SecondaryButton>
              </div>
            </div>
          )}

          <DataTable enableSearch={false}
            data={filtered}
            columns={columns}
            enableSelection
            onSelectionChange={setSelectedApps}
            compact={state.compactTables}
            emptyTitle="No applications found"
            emptyDescription="Try another word or another filter."
          />

          <ConfirmationDialog
            open={Boolean(bulkAction)}
            onOpenChange={(next) => !next && setBulkAction(null)}
            title="Are you sure?"
            description={`${bulkAction?.ids.length ?? 0} ${bulkAction?.ids.length === 1 ? "person" : "people"}: ${DECISION_NAMES[bulkAction?.status ?? ""] ?? ""}. Each of them gets a message.`}
            confirmLabel="Yes, do it"
            variant={
              bulkAction?.status === "rejected" ? "destructive" : "default"
            }
            onConfirm={handleBulkConfirm}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
