"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDateTime } from "@/lib/utils/formatters";
import type { AuditLog, RoleKey } from "@/types";

export function AuditLogOversightView({
  role,
  pageTitle = "System Activity & Audit Logs",
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
  pageTitle?: string;
}) {
  const state = useDemoStore();
  const { auditLogs, users } = state.db;

  const [query, setQuery] = React.useState("");
  const [moduleFilter, setModuleFilter] = React.useState<string[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);

  const userNameById = React.useMemo(
    () =>
      new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`])),
    [users]
  );

  const moduleOptions = React.useMemo(() => {
    const mods = Array.from(new Set(auditLogs.map((l) => l.module))).sort();
    return mods.map((m) => ({ value: m, label: m }));
  }, [auditLogs]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs
      .filter((l) =>
        moduleFilter.length > 0 ? moduleFilter.includes(l.module) : true
      )
      .filter((l) =>
        statusFilter.length > 0 ? statusFilter.includes(l.status) : true
      )
      .filter((l) => {
        if (!q) return true;
        const actor = userNameById.get(l.userId) ?? l.userId;
        return (
          actor.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q) ||
          l.module.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q)
        );
      });
  }, [auditLogs, moduleFilter, query, statusFilter, userNameById]);

  const handleExport = () => {
    exportToCsv("audit-logs", filtered, [
      { header: "Timestamp", accessor: (r) => r.timestamp },
      {
        header: "User",
        accessor: (r) => userNameById.get(r.userId) ?? r.userId,
      },
      { header: "Action", accessor: (r) => r.action },
      { header: "Module", accessor: (r) => r.module },
      { header: "Description", accessor: (r) => r.description },
      { header: "Status", accessor: (r) => r.status },
    ]);
    toast.success("Audit log CSV downloaded.");
  };

  const columns: ColumnDef<AuditLog>[] = [
    {
      accessorKey: "timestamp",
      header: "Timestamp",
      cell: ({ row }) => formatDateTime(row.original.timestamp),
    },
    {
      id: "actor",
      header: "User",
      accessorFn: (r) => userNameById.get(r.userId) ?? r.userId,
    },
    {
      accessorKey: "module",
      header: "Module",
      cell: ({ row }) => <Badge variant="info">{row.original.module}</Badge>,
    },
    {
      accessorKey: "action",
      header: "Action",
      cell: ({ row }) => (
        <span className="capitalize font-medium text-[#14265B]">
          {row.original.action}
        </span>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <span className="text-xs text-[#1E293B]">
          {row.original.description}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={pageTitle}>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search user, description, action..."
              />
              <FilterDropdown
                label="Module"
                options={moduleOptions}
                selected={moduleFilter}
                onChange={setModuleFilter}
              />
              <FilterDropdown
                label="Status"
                options={[
                  { value: "success", label: "Success" },
                  { value: "failed", label: "Failed" },
                ]}
                selected={statusFilter}
                onChange={setStatusFilter}
              />
            </div>

            <SecondaryButton type="button" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Export CSV
            </SecondaryButton>
          </div>

          <DataTable
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="No activity records match"
            emptyDescription="Audit events from across all portals appear here."
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
