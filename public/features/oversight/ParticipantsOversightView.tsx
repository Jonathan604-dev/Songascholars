"use client";

import * as React from "react";
import Link from "next/link";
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
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import { formatDate } from "@/lib/utils/formatters";
import type { Enrollment, RoleKey } from "@/types";

export function ParticipantsOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const {
    enrollments,
    users,
    programs,
    cohorts,
    activities,
    attendanceRecords,
    trainingSessions,
  } = useDepartmentDb();

  const [query, setQuery] = React.useState("");
  const [programFilter, setProgramFilter] = React.useState<string[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);

  const userById = React.useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );

  const cohortById = React.useMemo(
    () => new Map(cohorts.map((c) => [c.id, c])),
    [cohorts]
  );

  const programIdByCohortId = React.useMemo(() => {
    const actMap = new Map(activities.map((a) => [a.id, a.programId]));
    return new Map(
      cohorts.map((c) => [c.id, actMap.get(c.activityId) ?? ""])
    );
  }, [activities, cohorts]);

  const computeAttendancePct = React.useCallback(
    (participantId: string, cohortId: string) => {
      const cohortSessions = new Set(
        trainingSessions
          .filter((s) => s.cohortId === cohortId)
          .map((s) => s.id)
      );
      const recs = attendanceRecords.filter(
        (r) => r.participantId === participantId && cohortSessions.has(r.sessionId)
      );
      if (recs.length === 0) return 0;
      const present = recs.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      return Math.round((present / recs.length) * 100);
    },
    [attendanceRecords, trainingSessions]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrollments
      .filter((e) => {
        const progId = programIdByCohortId.get(e.cohortId) ?? "";
        return programFilter.length > 0 ? programFilter.includes(progId) : true;
      })
      .filter((e) =>
        statusFilter.length > 0 ? statusFilter.includes(e.status) : true
      )
      .filter((e) => {
        if (!q) return true;
        const u = userById.get(e.participantId);
        const fullName = u ? `${u.firstName} ${u.lastName}` : e.participantId;
        return (
          fullName.toLowerCase().includes(q) ||
          (u?.email ?? "").toLowerCase().includes(q)
        );
      });
  }, [enrollments, programFilter, programIdByCohortId, query, statusFilter, userById]);

  const handleExport = () => {
    exportToCsv("participants", filtered, [
      {
        header: "Name",
        accessor: (r) => {
          const u = userById.get(r.participantId);
          return u ? `${u.firstName} ${u.lastName}` : r.participantId;
        },
      },
      {
        header: "Email",
        accessor: (r) => userById.get(r.participantId)?.email ?? "",
      },
      {
        header: "Program",
        accessor: (r) => {
          const progId = programIdByCohortId.get(r.cohortId);
          return programs.find((p) => p.id === progId)?.name ?? "Songa";
        },
      },
      {
        header: "Class",
        accessor: (r) => cohortById.get(r.cohortId)?.name ?? r.cohortId,
      },
      {
        header: "Attendance %",
        accessor: (r) => computeAttendancePct(r.participantId, r.cohortId),
      },
      { header: "Progress %", accessor: (r) => r.progressPercent },
      { header: "Status", accessor: (r) => r.status },
    ]);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  const columns: ColumnDef<Enrollment>[] = [
    {
      id: "participant",
      header: "Name",
      accessorFn: (r) => {
        const u = userById.get(r.participantId);
        return u ? `${u.firstName} ${u.lastName}` : r.participantId;
      },
      cell: ({ row }) => {
        const u = userById.get(row.original.participantId);
        return (
          <div>
            <Link
              href={`/${role === "admin" ? "admin" : "super-admin"}/participants/${row.original.participantId}`}
              className="font-semibold text-[#2F6FB2] hover:underline"
            >
              {u ? `${u.firstName} ${u.lastName}` : row.original.participantId}
            </Link>
            <p className="text-xs text-[#64748B]">{u?.email ?? ""}</p>
          </div>
        );
      },
    },
    {
      id: "program",
      header: "Program and class",
      cell: ({ row }) => {
        const progId = programIdByCohortId.get(row.original.cohortId);
        return (
          <div>
            <p className="font-medium text-[#14265B]">
              {programs.find((p) => p.id === progId)?.shortName ?? "Program"}
            </p>
            <p className="text-xs text-[#64748B]">
              {cohortById.get(row.original.cohortId)?.name ?? ""}
            </p>
          </div>
        );
      },
    },
    {
      id: "attendance",
      header: "Attendance",
      cell: ({ row }) =>
        `${computeAttendancePct(row.original.participantId, row.original.cohortId)}%`,
    },
    {
      accessorKey: "progressPercent",
      header: "Progress",
      cell: ({ row }) => `${row.original.progressPercent}%`,
    },
    {
      id: "cohortStart",
      header: "Class started",
      cell: ({ row }) =>
        formatDate(cohortById.get(row.original.cohortId)?.startDate),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Students">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search a name or email"
              />
              <FilterDropdown
                label="Program"
                options={programs.map((p) => ({
                  value: p.id,
                  label: p.shortName,
                }))}
                selected={programFilter}
                onChange={setProgramFilter}
              />
              <FilterDropdown
                label="Status"
                options={[
                  { value: "active", label: "Learning now" },
                  { value: "completed", label: "Finished" },
                  { value: "withdrawn", label: "Left" },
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
            emptyTitle="No students found"
            emptyDescription="Try another word or another filter."
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
