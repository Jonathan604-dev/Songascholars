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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

interface CohortSummaryRow {
  id: string;
  cohort: string;
  enrolled: number;
  capacity: number;
  sessionsCount: number;
  avgProgress: number;
}

export default function CoordinatorReportsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const cohortRows: CohortSummaryRow[] = React.useMemo(() => {
    return scope.cohorts.map((c) => {
      const enrs = scope.enrollments.filter((e) => e.cohortId === c.id);
      const avgProgress =
        enrs.length > 0
          ? Math.round(
              enrs.reduce((acc, e) => acc + e.progressPercent, 0) / enrs.length
            )
          : 0;
      const sessionsCount = scope.sessions.filter(
        (s) => s.cohortId === c.id
      ).length;
      return {
        id: c.id,
        cohort: c.name,
        enrolled: c.participantIds.length,
        capacity: c.capacity,
        sessionsCount,
        avgProgress,
      };
    });
  }, [scope.cohorts, scope.enrollments, scope.sessions]);

  const columns: ColumnDef<CohortSummaryRow, unknown>[] = [
    { accessorKey: "cohort", header: "Cohort" },
    { accessorKey: "enrolled", header: "Enrolled" },
    { accessorKey: "capacity", header: "Capacity" },
    { accessorKey: "sessionsCount", header: "Sessions" },
    {
      accessorKey: "avgProgress",
      header: "Avg Progress",
      cell: ({ row }) => `${row.original.avgProgress}%`,
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Reports (Demo)">
        <div className="space-y-6">
          <div className="no-print flex items-center justify-between gap-3">
            <DemoBadge label="Demonstration Figures" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              <span>Print Report</span>
            </Button>
          </div>

          <StatCardRow>
            <StatCard label="Applications" value={scope.applications.length} />
            <StatCard label="Enrollments" value={scope.enrollments.length} />
            <StatCard label="Training Sessions" value={scope.sessions.length} />
            <StatCard label="Events" value={scope.events.length} />
          </StatCardRow>

          <ChartCard
            title="Enrollment vs. Capacity by Cohort"
            description="Operational summary for assigned programs."
          >
            <BarChart data={cohortRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="cohort" stroke="#64748B" fontSize={11} />
              <YAxis stroke="#64748B" fontSize={12} />
              <ChartTooltip />
              <Bar dataKey="enrolled" fill="#14265B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="capacity" fill="#EF863E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartCard>

          <Card>
            <CardHeader>
              <CardTitle>Cohort Operational Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={cohortRows}
                columns={columns}
                compact={state.compactTables}
                csvExport={{
                  moduleName: "coordinator-program-report",
                  columns: [
                    { header: "Cohort", accessor: (r) => r.cohort },
                    { header: "Enrolled", accessor: (r) => r.enrolled },
                    { header: "Capacity", accessor: (r) => r.capacity },
                    { header: "Sessions", accessor: (r) => r.sessionsCount },
                    { header: "Avg Progress %", accessor: (r) => r.avgProgress },
                  ],
                }}
              />
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
