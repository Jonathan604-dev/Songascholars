"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge, formatDate } from "@/lib/utils/formatters";
import type { Application } from "@/types";

export default function CoordinatorApplicationsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);

  const [statusFilters, setStatusFilters] = React.useState<string[]>([]);
  const [oppFilters, setOppFilters] = React.useState<string[]>([]);
  const [ageGroupFilters, setAgeGroupFilters] = React.useState<string[]>([]);
  const [fromDate, setFromDate] = React.useState("");

  const filtered = React.useMemo(() => {
    return scope.applications
      .filter((app) => {
        if (
          statusFilters.length > 0 &&
          !statusFilters.includes(app.status)
        ) {
          return false;
        }
        if (
          oppFilters.length > 0 &&
          !oppFilters.includes(app.opportunityId)
        ) {
          return false;
        }
        if (ageGroupFilters.length > 0) {
          const age = calculateAge(app.personal.dateOfBirth);
          const group = age !== null && age < 18 ? "minor" : "adult";
          if (!ageGroupFilters.includes(group)) return false;
        }
        if (fromDate && app.updatedAt.slice(0, 10) < fromDate) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [
    scope.applications,
    statusFilters,
    oppFilters,
    ageGroupFilters,
    fromDate,
  ]);

  const columns: ColumnDef<Application, unknown>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) => (
        <Link
          href={`${portalBase}/applications/${row.original.id}`}
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          {row.original.reference}
        </Link>
      ),
    },
    {
      id: "applicant",
      header: "Applicant",
      accessorFn: (row) => {
        const u = state.db.users.find((x) => x.id === row.applicantId);
        const first = row.personal?.firstName || u?.firstName || "";
        const last = row.personal?.lastName || u?.lastName || "";
        return `${first} ${last}`.trim() || u?.email || "Applicant";
      },
      cell: ({ row }) => {
        const u = state.db.users.find((x) => x.id === row.original.applicantId);
        const first = row.original.personal?.firstName || u?.firstName || "";
        const last = row.original.personal?.lastName || u?.lastName || "";
        const fullName = `${first} ${last}`.trim() || u?.email || "Applicant";
        const dob = row.original.personal?.dateOfBirth || u?.dateOfBirth || "";
        const age = calculateAge(dob);
        const isMinor = age !== null && age < 18;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[#14265B]">{fullName}</span>
            {isMinor && (
              <Badge variant="warning" className="text-[10px]">
                Minor
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "opportunity",
      header: "Opportunity",
      accessorFn: (row) =>
        scope.opportunities.find((o) => o.id === row.opportunityId)?.title ??
        "—",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "recommendation",
      header: "Recommendation",
      cell: ({ row }) =>
        row.original.recommendation ? (
          <Badge variant="outline" className="capitalize">
            {row.original.recommendation}
          </Badge>
        ) : (
          <span className="text-xs text-[#64748B]">None</span>
        ),
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Applications">
        <div className="space-y-4">
          <DataTable
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search by reference or applicant..."
            csvExport={{
              moduleName: "coordinator-applications",
              columns: [
                { header: "Reference", accessor: (r) => r.reference },
                {
                  header: "Applicant",
                  accessor: (r) =>
                    `${r.personal.firstName} ${r.personal.lastName}`,
                },
                { header: "Status", accessor: (r) => r.status },
                {
                  header: "Recommendation",
                  accessor: (r) => r.recommendation ?? "",
                },
                { header: "Updated", accessor: (r) => formatDate(r.updatedAt) },
              ],
            }}
            toolbarExtra={
              <div className="flex flex-wrap items-center gap-2">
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
                    "draft",
                  ].map((s) => ({ value: s, label: s.replace(/_/g, " ") }))}
                  selected={statusFilters}
                  onChange={setStatusFilters}
                />
                <FilterDropdown
                  label="Opportunity"
                  options={scope.opportunities.map((o) => ({
                    value: o.id,
                    label: o.title,
                  }))}
                  selected={oppFilters}
                  onChange={setOppFilters}
                />
                <FilterDropdown
                  label="Age group"
                  options={[
                    { value: "minor", label: "Minor (15–17)" },
                    { value: "adult", label: "Adult (18+)" },
                  ]}
                  selected={ageGroupFilters}
                  onChange={setAgeGroupFilters}
                />
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label="Filter from date"
                  className="h-9 w-[150px]"
                />
              </div>
            }
            rowActions={(app) => (
              <Button type="button" variant="secondary" size="sm" asChild>
                <Link href={`/coordinator/applications/${app.id}`}>Review</Link>
              </Button>
            )}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
