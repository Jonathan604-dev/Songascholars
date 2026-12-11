"use client";

import * as React from "react";
import { Printer } from "lucide-react";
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
import { StatCard } from "@/components/dashboard/StatCard";
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { DataTable } from "@/components/shared/DataTable";
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { Button } from "@/components/ui/button";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatRwf } from "@/lib/utils/formatters";

interface ProgramPerformanceRow {
  id: string;
  program: string;
  applications: number;
  acceptedOrEnrolled: number;
  participants: number;
  allocatedRwf: number;
  spentRwf: number;
}

export default function ManagerReportsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const rows: ProgramPerformanceRow[] = React.useMemo(() => {
    return scope.programs.map((prog) => {
      const apps = scope.applications.filter((a) => a.programId === prog.id);
      const acceptedOrEnrolled = apps.filter(
        (a) => a.status === "accepted" || a.status === "enrolled"
      ).length;
      const progActIds = new Set(
        scope.activities
          .filter((a) => a.programId === prog.id)
          .map((a) => a.id)
      );
      const progCohorts = scope.cohorts.filter((c) =>
        progActIds.has(c.activityId)
      );
      const participants = progCohorts.reduce(
        (acc, c) => acc + c.participantIds.length,
        0
      );
      const budget = scope.budgets.find((b) => b.programId === prog.id);
      const spentRwf = state.db.transactions
        .filter((t) => t.type === "expense" && t.programId === prog.id)
        .reduce((acc, t) => acc + t.amountRwf, 0);

      return {
        id: prog.id,
        program: prog.name,
        applications: apps.length,
        acceptedOrEnrolled,
        participants,
        allocatedRwf: budget?.allocatedRwf ?? 0,
        spentRwf,
      };
    });
  }, [scope, state.db.transactions]);

  const columns: ColumnDef<ProgramPerformanceRow, unknown>[] = [
    { accessorKey: "program", header: "Program" },
    { accessorKey: "applications", header: "Applications" },
    { accessorKey: "acceptedOrEnrolled", header: "Accepted / Enrolled" },
    { accessorKey: "participants", header: "Cohort Participants" },
    {
      accessorKey: "allocatedRwf",
      header: "Allocated",
      cell: ({ row }) => formatRwf(row.original.allocatedRwf),
    },
    {
      accessorKey: "spentRwf",
      header: "Spent",
      cell: ({ row }) => formatRwf(row.original.spentRwf),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Performance Reports (Demo)">
        <div className="space-y-6">
          <div className="no-print flex items-center justify-between gap-3">
            <DemoBadge label="Demo Figures" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              <span>Print Summary</span>
            </Button>
          </div>

          <StatCardRow>
            <StatCard label="Programs" value={scope.programs.length} />
            <StatCard label="Applications" value={scope.applications.length} />
            <StatCard label="Enrollments" value={scope.enrollments.length} />
            <StatCard label="Completion Rate" value={`${scope.completionRate}%`} />
          </StatCardRow>

          <ChartCard
            title="Applications & Participants by Program"
            description="Cross-program operational overview."
          >
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="program" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} />
              <ChartTooltip />
              <Bar dataKey="applications" fill="#14265B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="participants" fill="#EF863E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartCard>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            csvExport={{
              moduleName: "manager-performance-report",
              columns: [
                { header: "Program", accessor: (r) => r.program },
                { header: "Applications", accessor: (r) => r.applications },
                {
                  header: "Accepted/Enrolled",
                  accessor: (r) => r.acceptedOrEnrolled,
                },
                { header: "Participants", accessor: (r) => r.participants },
                { header: "Allocated RWF", accessor: (r) => r.allocatedRwf },
                { header: "Spent RWF", accessor: (r) => r.spentRwf },
              ],
            }}
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
