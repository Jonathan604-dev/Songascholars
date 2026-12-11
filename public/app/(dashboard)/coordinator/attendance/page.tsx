"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

interface CoordAttendanceRow {
  id: string;
  participant: string;
  sessionTitle: string;
  cohortName: string;
  date: string;
  status: string;
}

export default function CoordinatorAttendancePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [cohortFilter, setCohortFilter] = React.useState<string[]>([]);

  const sessionMap = React.useMemo(
    () => new Map(scope.sessions.map((s) => [s.id, s])),
    [scope.sessions]
  );

  const cohortTrendData = React.useMemo(() => {
    return scope.cohorts.map((c) => {
      const sesIds = new Set(
        scope.sessions.filter((s) => s.cohortId === c.id).map((s) => s.id)
      );
      const recs = state.db.attendanceRecords.filter((r) =>
        sesIds.has(r.sessionId)
      );
      const present = recs.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const rate = recs.length > 0 ? Math.round((present / recs.length) * 100) : 0;
      return { name: c.name.slice(0, 20), rate };
    });
  }, [scope.cohorts, scope.sessions, state.db.attendanceRecords]);

  const rows: CoordAttendanceRow[] = React.useMemo(() => {
    return state.db.attendanceRecords
      .filter((r) => sessionMap.has(r.sessionId))
      .map((r) => {
        const ses = sessionMap.get(r.sessionId)!;
        const cohort = scope.cohorts.find((c) => c.id === ses.cohortId);
        const participant = state.db.users.find(
          (u) => u.id === r.participantId
        );
        return {
          id: r.id,
          participant: participant
            ? `${participant.firstName} ${participant.lastName}`
            : r.participantId,
          sessionTitle: ses.title,
          cohortName: cohort?.name ?? "Cohort",
          date: ses.date,
          status: r.status,
          cohortId: ses.cohortId,
        };
      })
      .filter(
        (r) => cohortFilter.length === 0 || cohortFilter.includes(r.cohortId)
      );
  }, [state.db.attendanceRecords, state.db.users, sessionMap, scope.cohorts, cohortFilter]);

  const columns: ColumnDef<CoordAttendanceRow, unknown>[] = [
    { accessorKey: "participant", header: "Participant" },
    { accessorKey: "cohortName", header: "Cohort" },
    { accessorKey: "sessionTitle", header: "Session" },
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Cohort Attendance">
        <div className="space-y-6">
          <ChartCard
            title="Attendance Rate (%) by Cohort"
            description="Present + late percentage across assigned cohorts."
            isEmpty={cohortTrendData.length === 0}
          >
            <BarChart data={cohortTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
              <YAxis domain={[0, 100]} stroke="#64748B" fontSize={12} />
              <ChartTooltip />
              <Bar dataKey="rate" fill="#EF863E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartCard>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search participant or session..."
            toolbarExtra={
              <FilterDropdown
                label="Cohort"
                options={scope.cohorts.map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
                selected={cohortFilter}
                onChange={setCohortFilter}
              />
            }
            csvExport={{
              moduleName: "coordinator-attendance",
              columns: [
                { header: "Participant", accessor: (r) => r.participant },
                { header: "Cohort", accessor: (r) => r.cohortName },
                { header: "Session", accessor: (r) => r.sessionTitle },
                { header: "Date", accessor: (r) => r.date },
                { header: "Status", accessor: (r) => r.status },
              ],
            }}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
