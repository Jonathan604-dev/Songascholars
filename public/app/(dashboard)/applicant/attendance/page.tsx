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
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStudentWorkspace,
  type StudentAttendanceItem,
} from "@/features/student/useStudentWorkspace";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { downloadAttendancePdf } from "@/lib/utils/pdf-export";

export default function ApplicantAttendancePage() {
  const compactTables = useDemoStore((s) => s.compactTables);
  const { user, data, loading } = useStudentWorkspace();
  const [cohortFilter, setCohortFilter] = React.useState("all");

  const courses = data?.enrolledCourses ?? [];
  const rows = React.useMemo(
    () =>
      (data?.attendanceRecords ?? []).filter((r) =>
        cohortFilter === "all" ? true : r.cohortId === cohortFilter
      ),
    [data?.attendanceRecords, cohortFilter]
  );

  const counts = React.useMemo(() => {
    const total = rows.length;
    const present = rows.filter((r) => r.status === "present").length;
    const late = rows.filter((r) => r.status === "late").length;
    const excused = rows.filter((r) => r.status === "excused").length;
    const absent = rows.filter((r) => r.status === "absent").length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, excused, absent, rate };
  }, [rows]);

  const columns: ColumnDef<StudentAttendanceItem, unknown>[] = [
    { accessorKey: "cohortName", header: "Course / Cohort" },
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
    {
      accessorKey: "note",
      header: "Note",
      cell: ({ row }) => row.original.note || "—",
    },
  ];

  const handleDownloadPdf = () => {
    const studentName = user
      ? `${user.firstName} ${user.lastName}`.trim()
      : "Student";
    downloadAttendancePdf({
      programName: "Songa E-Learning Personal Attendance",
      coordinatorName: studentName,
      filterLabel:
        cohortFilter === "all"
          ? "All Enrolled Courses"
          : courses.find((c) => c.cohortId === cohortFilter)?.cohortName ??
            "Selected Course",
      rows: rows.map((r) => ({
        participant: studentName,
        cohortName: r.cohortName,
        sessionTitle: r.sessionTitle,
        date: formatDate(r.date),
        status: r.status,
      })),
    });
    toast.success("Personal attendance PDF downloaded.");
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="My Attendance">
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="space-y-2 p-4">
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-8 w-12" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Skeleton className="h-60 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* 5 Counting-Number KPI Cards */}
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Records
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {counts.total}
                    </p>
                    <p className="text-xs text-[#64748B]">{counts.rate}% rate</p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#EEF2FF] text-[#14265B]">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Present
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {counts.present}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Late
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#C26227]">
                      {counts.late}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#FFF3EB] text-[#C26227]">
                    <Clock className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Excused
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {counts.excused}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#B91C1C]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Absent
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
                      {counts.absent}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#FEF2F2] text-[#B91C1C]">
                    <XCircle className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>
            </div>

            <DataTable
              data={rows}
              columns={columns}
              compact={compactTables}
              searchPlaceholder="Search session or course..."
              emptyTitle="No attendance records yet"
              emptyDescription="Your session attendance will appear here once recorded by your trainer."
              toolbarExtra={
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={cohortFilter} onValueChange={setCohortFilter}>
                    <SelectTrigger className="w-[200px] bg-white">
                      <SelectValue placeholder="All courses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All courses</SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c.cohortId} value={c.cohortId}>
                          {c.cohortName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <PrimaryButton
                    type="button"
                    size="sm"
                    onClick={handleDownloadPdf}
                  >
                    <FileDown className="h-4 w-4" />
                    <span>Download PDF</span>
                  </PrimaryButton>
                </div>
              }
            />
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
