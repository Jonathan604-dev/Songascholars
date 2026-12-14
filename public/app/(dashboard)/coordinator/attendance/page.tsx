"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { downloadAttendancePdf } from "@/lib/utils/pdf-export";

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

  const counts = React.useMemo(() => {
    const total = rows.length;
    const present = rows.filter((r) => r.status === "present").length;
    const late = rows.filter((r) => r.status === "late").length;
    const excused = rows.filter((r) => r.status === "excused").length;
    const absent = rows.filter((r) => r.status === "absent").length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, excused, absent, rate };
  }, [rows]);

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

  const handleDownloadPdf = () => {
    const programName =
      scope.programs.map((p) => p.name).join(", ") || "Songa Program";
    const coordinatorName = user
      ? `${user.firstName} ${user.lastName}`
      : "Program Coordinator";
    const filterLabel =
      cohortFilter.length > 0
        ? scope.cohorts
            .filter((c) => cohortFilter.includes(c.id))
            .map((c) => c.name)
            .join(", ")
        : "All Assigned Cohorts";

    downloadAttendancePdf({
      programName,
      coordinatorName,
      filterLabel,
      rows: rows.map((r) => ({
        participant: r.participant,
        cohortName: r.cohortName,
        sessionTitle: r.sessionTitle,
        date: formatDate(r.date),
        status: r.status,
      })),
    });
    toast.success(`Attendance PDF downloaded for ${programName}.`);
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Cohort Attendance">
        <div className="space-y-6">
          {/* Live Counting Number Summary Cards */}
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            <Card className="border-t-4 border-t-[#14265B]">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                    Total Records
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#14265B]">
                    {counts.total}
                  </p>
                  <p className="text-xs text-[#64748B]">{counts.rate}% rate</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-[#047857]">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                    Present
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#047857]">
                    {counts.present}
                  </p>
                  <p className="text-xs text-[#64748B]">On time</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-[#EF863E]">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                    Late
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#C26227]">
                    {counts.late}
                  </p>
                  <p className="text-xs text-[#64748B]">Arrived late</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                  <Clock className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-[#2563EB]">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                    Excused
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                    {counts.excused}
                  </p>
                  <p className="text-xs text-[#64748B]">Approved leave</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>

            <Card className="border-t-4 border-t-[#B91C1C]">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                    Absent
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
                    {counts.absent}
                  </p>
                  <p className="text-xs text-[#64748B]">Missed session</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FEF2F2] text-[#B91C1C]">
                  <XCircle className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>
          </div>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search participant or session..."
            toolbarExtra={
              <div className="flex flex-wrap items-center gap-2">
                <FilterDropdown
                  label="Cohort"
                  options={scope.cohorts.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  selected={cohortFilter}
                  onChange={setCohortFilter}
                />
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={handleDownloadPdf}
                  className="gap-1.5"
                >
                  <FileDown className="h-4 w-4" />
                  <span>Download PDF</span>
                </PrimaryButton>
              </div>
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
