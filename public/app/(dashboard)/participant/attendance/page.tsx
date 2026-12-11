"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { StatCard } from "@/components/dashboard/StatCard";
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { AttendanceRecord } from "@/types";

interface AttendanceRow extends AttendanceRecord {
  sessionTitle: string;
  sessionDate: string;
  cohortName: string;
}

export default function ParticipantAttendancePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [statusFilter, setStatusFilter] = React.useState<string[]>([]);

  const rows: AttendanceRow[] = React.useMemo(() => {
    return scope.attendance
      .map((rec) => {
        const session = state.db.trainingSessions.find(
          (s) => s.id === rec.sessionId
        );
        const cohort = state.db.cohorts.find((c) => c.id === session?.cohortId);
        return {
          ...rec,
          sessionTitle: session?.title ?? "Training Session",
          sessionDate: session?.date ?? "",
          cohortName: cohort?.name ?? "Cohort",
        };
      })
      .filter(
        (r) => statusFilter.length === 0 || statusFilter.includes(r.status)
      )
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }, [scope.attendance, state.db.trainingSessions, state.db.cohorts, statusFilter]);

  const presentCount = scope.attendance.filter(
    (r) => r.status === "present"
  ).length;
  const lateCount = scope.attendance.filter((r) => r.status === "late").length;
  const absentCount = scope.attendance.filter(
    (r) => r.status === "absent"
  ).length;

  const columns: ColumnDef<AttendanceRow, unknown>[] = [
    { accessorKey: "sessionTitle", header: "Session" },
    { accessorKey: "cohortName", header: "Cohort" },
    {
      accessorKey: "sessionDate",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.sessionDate),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "note",
      header: "Note",
      cell: ({ row }) => row.original.note || "—",
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Attendance">
        <div className="space-y-6">
          <StatCardRow>
            <StatCard
              label="Attendance Rate"
              value={`${scope.attendanceRate}%`}
            />
            <StatCard label="Present" value={presentCount} />
            <StatCard label="Late" value={lateCount} />
            <StatCard label="Absent" value={absentCount} />
          </StatCardRow>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search sessions..."
            toolbarExtra={
              <FilterDropdown
                label="Status"
                options={[
                  { value: "present", label: "Present" },
                  { value: "late", label: "Late" },
                  { value: "absent", label: "Absent" },
                  { value: "excused", label: "Excused" },
                ]}
                selected={statusFilter}
                onChange={setStatusFilter}
              />
            }
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
