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
import { CountCard } from "@/components/shared/CountCard";
import { ErrorState } from "@/components/shared/States";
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
import { formatDate, formatPersonName } from "@/lib/utils/formatters";
import { downloadAttendancePdf } from "@/lib/utils/pdf-export";
import { useLanguage } from "@/lib/i18n/useLanguage";

export default function ApplicantAttendancePage() {
  const { t } = useLanguage();
  const compactTables = useDemoStore((s) => s.compactTables);
  const { user, data, loading, error, reload } = useStudentWorkspace();
  const [cohortFilter, setCohortFilter] = React.useState("all");

  // Only courses where a class was marked already
  const courses = React.useMemo(
    () => [
      ...new Map((data?.attendanceRecords ?? []).map((r) => [r.cohortId, r.cohortName])),
    ],
    [data?.attendanceRecords]
  );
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
    { accessorKey: "cohortName", header: "Course" },
    { accessorKey: "sessionTitle", header: "Class" },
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
    const studentName = formatPersonName(user?.firstName, user?.lastName);
    const scope = courses.find(([id]) => id === cohortFilter)?.[1] ?? "All my courses";
    downloadAttendancePdf({
      programName: scope,
      coordinatorName: studentName,
      filterLabel: scope,
      rows: rows.map((r) => ({
        participant: studentName,
        cohortName: r.cohortName,
        sessionTitle: r.sessionTitle,
        date: formatDate(r.date),
        status: r.status,
      })),
    });
    toast.success(t("Attendance downloaded."));
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("My Attendance")}>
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
        ) : !data ? (
          <ErrorState
            title={t("Could not load your attendance")}
            message={t(error ?? "Please try again.")}
            onRetry={() => void reload(true)}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <CountCard
                label={t("Classes")}
                value={counts.total}
                note={counts.total > 0 ? `You came to ${counts.rate}%` : undefined}
                icon={ClipboardCheck}
              />
              <CountCard label={t("Present")} value={counts.present} tone="green" icon={CheckCircle2} />
              <CountCard label={t("Late")} value={counts.late} tone="orange" icon={Clock} />
              <CountCard label={t("Excused")} value={counts.excused} tone="blue" icon={ShieldCheck} />
              <CountCard label={t("Absent")} value={counts.absent} tone="red" icon={XCircle} />
            </div>

            <DataTable
              data={rows}
              columns={columns}
              compact={compactTables}
              searchPlaceholder={t("Search class or course...")}
              emptyTitle={t("Nothing here yet")}
              emptyDescription={t("After each live class, your teacher marks who came. You will see it here.")}
              toolbarExtra={
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={cohortFilter} onValueChange={setCohortFilter}>
                    <SelectTrigger className="w-[200px] bg-white" aria-label={t("Which course")}>
                      <SelectValue placeholder={t("All courses")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("All courses")}</SelectItem>
                      {courses.map(([id, name]) => (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <PrimaryButton
                    type="button"
                    size="sm"
                    disabled={rows.length === 0}
                    onClick={handleDownloadPdf}
                  >
                    <FileDown className="h-4 w-4" />
                    <span>{t("Download PDF")}</span>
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
