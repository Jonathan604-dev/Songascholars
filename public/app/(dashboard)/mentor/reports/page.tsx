"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

interface ProgressReportRow {
  id: string;
  participant: string;
  cohort: string;
  attendancePct: number | null;
  progressPct: number;
  gradedCount: number;
  avgScore: number | null;
}

export default function MentorReportsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const rows: ProgressReportRow[] = React.useMemo(() => {
    return scope.participants.map((p) => {
      const enrollment = state.db.enrollments.find(
        (e) => e.participantId === p.id && scope.cohortIds.has(e.cohortId)
      );
      const cohort =
        scope.cohorts.find((c) => c.id === enrollment?.cohortId) ??
        scope.cohorts.find((c) => c.participantIds.includes(p.id));
      const attRecords = state.db.attendanceRecords.filter(
        (r) => r.participantId === p.id
      );
      const present = attRecords.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const attendancePct =
        attRecords.length > 0
          ? Math.round((present / attRecords.length) * 100)
          : null;

      const subs = scope.submissions.filter(
        (s) => s.participantId === p.id && s.status === "graded"
      );
      const avgScore =
        subs.length > 0
          ? Math.round(
              subs.reduce((acc, s) => {
                const max =
                  scope.assignments.find((a) => a.id === s.assignmentId)
                    ?.maxScore || 100;
                return acc + ((s.score ?? 0) / max) * 100;
              }, 0) / subs.length
            )
          : null;

      return {
        id: p.id,
        participant: `${p.firstName} ${p.lastName}`,
        cohort: cohort?.name ?? "Cohort",
        attendancePct,
        progressPct: enrollment?.progressPercent ?? 0,
        gradedCount: subs.length,
        avgScore,
      };
    });
  }, [
    scope.assignments,
    scope.participants,
    scope.cohortIds,
    scope.cohorts,
    scope.submissions,
    state.db.enrollments,
    state.db.attendanceRecords,
  ]);

  const columns: ColumnDef<ProgressReportRow, unknown>[] = [
    { accessorKey: "participant", header: "Participant" },
    { accessorKey: "cohort", header: "Cohort" },
    {
      accessorKey: "attendancePct",
      header: "Attendance %",
      cell: ({ row }) => 
        row.original.attendancePct === null ? "—" : `${row.original.attendancePct}%`,
    },
    {
      accessorKey: "progressPct",
      header: "Cohort Progress %",
      cell: ({ row }) => `${row.original.progressPct}%`,
    },
    { accessorKey: "gradedCount", header: "Graded Tasks" },
    {
      accessorKey: "avgScore",
      header: "Avg Score",
      cell: ({ row }) =>
        row.original.avgScore !== null ? `${row.original.avgScore}%` : "—",
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Progress Reports">
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CardTitle>Cohort &amp; Participant Progress Summary</CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="no-print"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                <span>Print Report</span>
              </Button>
            </CardHeader>
            <CardContent>
              <DataTable
                data={rows}
                columns={columns}
                compact={state.compactTables}
                searchPlaceholder="Filter by participant or cohort..."
                csvExport={{
                  moduleName: "mentor-progress",
                  columns: [
                    { header: "Participant", accessor: (r) => r.participant },
                    { header: "Cohort", accessor: (r) => r.cohort },
                    { header: "Attendance %", accessor: (r) => r.attendancePct ?? "" },
                    { header: "Progress %", accessor: (r) => r.progressPct },
                    { header: "Graded Tasks", accessor: (r) => r.gradedCount },
                    {
                      header: "Average Score",
                      accessor: (r) => r.avgScore ?? "",
                    },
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
