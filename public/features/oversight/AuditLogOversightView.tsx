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
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { liveStaffApi } from "@/lib/api/staff-api";
import { normalizeAuditLog } from "@/lib/api/staff-normalizers";
import { IS_LIVE } from "@/lib/services/live-helpers";
import { activityText, personName, placeName } from "@/lib/config/plain-words";
import { useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDateTime } from "@/lib/utils/formatters";
import type { AuditLog, RoleKey } from "@/types";

export function AuditLogOversightView({
  role,
  pageTitle = "Activity history",
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
  pageTitle?: string;
}) {
  const state = useDemoStore();
  const { auditLogs: latest, users } = state.db;

  // The newest 100 are kept up to date; older ones are added when asked for.
  const [older, setOlder] = React.useState<AuditLog[]>([]);
  const [nextPage, setNextPage] = React.useState(2);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [noMore, setNoMore] = React.useState(false);
  const auditLogs = React.useMemo(() => {
    const known = new Set(latest.map((l) => l.id));
    return [...latest, ...older.filter((l) => !known.has(l.id))];
  }, [latest, older]);

  const loadOlder = async () => {
    const userId = state.session?.userId;
    if (!userId) return;
    setLoadingOlder(true);
    try {
      const rows = (await liveStaffApi.listAuditLogs(userId, nextPage)).items.map(normalizeAuditLog);
      setOlder((prev) => [
        ...prev,
        ...rows.filter((r) => !prev.some((p) => p.id === r.id)),
      ]);
      setNextPage((p) => p + 1);
      if (rows.length < 100) setNoMore(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load. Please try again.");
    } finally {
      setLoadingOlder(false);
    }
  };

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
    return mods.map((m) => ({ value: m, label: placeName(m) }));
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
        const actor = userNameById.get(l.userId) ?? "";
        return (
          actor.toLowerCase().includes(q) ||
          activityText(l).toLowerCase().includes(q) ||
          placeName(l.module).toLowerCase().includes(q)
        );
      });
  }, [auditLogs, moduleFilter, query, statusFilter, userNameById]);

  const handleExport = () => {
    exportToCsv("audit-logs", filtered, [
      { header: "When", accessor: (r) => formatDateTime(r.timestamp) },
      {
        header: "Who",
        accessor: (r) => personName(userNameById, r.userId, role),
      },
      { header: "What", accessor: (r) => activityText(r) },
      { header: "Where", accessor: (r) => placeName(r.module) },
      { header: "Worked", accessor: (r) => (r.status === "failed" ? "No" : "Yes") },
    ]);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  const columns: ColumnDef<AuditLog>[] = [
    {
      accessorKey: "timestamp",
      header: "When",
      cell: ({ row }) => formatDateTime(row.original.timestamp),
    },
    {
      id: "actor",
      header: "Who",
      accessorFn: (r) => personName(userNameById, r.userId, role),
    },
    {
      id: "what",
      header: "What",
      accessorFn: (r) => activityText(r),
      cell: ({ row }) => (
        <span className="font-medium text-[#14265B]">
          {activityText(row.original)}
          {row.original.status === "failed" && (
            <span className="ml-2 text-xs font-semibold text-[#B91C1C]">Did not work</span>
          )}
        </span>
      ),
    },
    {
      id: "where",
      header: "Where",
      accessorFn: (r) => placeName(r.module),
      cell: ({ row }) => <Badge variant="info">{placeName(row.original.module)}</Badge>,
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
                placeholder="Search a name or what happened"
              />
              <FilterDropdown
                label="Where"
                options={moduleOptions}
                selected={moduleFilter}
                onChange={setModuleFilter}
              />
              <FilterDropdown
                label="Worked?"
                options={[
                  { value: "success", label: "Worked" },
                  { value: "failed", label: "Did not work" },
                ]}
                selected={statusFilter}
                onChange={setStatusFilter}
              />
            </div>

            <SecondaryButton type="button" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Download list
            </SecondaryButton>
          </div>

          <DataTable enableSearch={false}
            data={filtered}
            columns={columns}
            compact={state.compactTables}
            emptyTitle="Nothing found"
            emptyDescription="What people do on the website shows here."
          />

          {IS_LIVE && latest.length >= 100 && !noMore && (
            <SecondaryButton type="button" disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? "Loading..." : "Show older activity"}
            </SecondaryButton>
          )}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
