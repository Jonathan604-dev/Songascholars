"use client";

import * as React from "react";
import { useDepartment } from "@/features/departments/useDepartment";
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  Printer,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { cn } from "@/lib/utils/cn";
import { runSoon } from "@/lib/utils/run-soon";

interface CourseAnalyticsResponse {
  kpis: {
    totalEnrolled: number;
    activeLearners: number;
    completedLearners: number;
    notStartedLearners: number;
    averageCompletionPercent: number;
    averageQuizScorePercent: number;
    assignmentSubmissionRatePercent: number;
  };
  cohorts: Array<{
    cohortId: string;
    cohortName: string;
    programName: string;
    lessonsCount: number;
    enrolledCount: number;
    activeCount: number;
    completedCount: number;
    notStartedCount: number;
    averageCompletionPercent: number;
    averageQuizScorePercent: number;
    assignmentSubmissionRatePercent: number;
    certificatesIssued: number;
  }>;
  filterOptions: Array<{
    id: string;
    name: string;
    programName: string;
  }>;
}

export function CourseAnalyticsPanel() {
  const [loading, setLoading] = React.useState(true);
  const [data, setData] = React.useState<CourseAnalyticsResponse | null>(null);
  const [cohortFilter, setCohortFilter] = React.useState("all");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");

  const { id: departmentId } = useDepartment();

  const loadAnalytics = React.useCallback(async () => {
    setLoading(true);
    try {
      const res =
        await liveCoordinatorApi.getCourseAnalytics<CourseAnalyticsResponse>({
          ...(departmentId ? { programId: departmentId } : {}),
          ...(cohortFilter !== "all" ? { cohortId: cohortFilter } : {}),
          ...(fromDate ? { from: fromDate } : {}),
          ...(toDate ? { to: toDate } : {}),
        });
      setData(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load the numbers."
      );
    } finally {
      setLoading(false);
    }
  }, [departmentId, cohortFilter, fromDate, toDate]);

  React.useEffect(() => runSoon(() => {
    void loadAnalytics();
  }), [loadAnalytics]);

  const handleExportCsv = () => {
    if (!data || data.cohorts.length === 0) {
      toast.info("There is nothing to download yet.");
      return;
    }
    const headers = [
      "Course and class",
      "Program",
      "Lessons",
      "Students",
      "Active",
      "Completed",
      "Not Started",
      "Average progress (%)",
      "Average quiz mark (%)",
      "Assignments sent (%)",
      "Certificates given",
    ];
    const rows = data.cohorts.map((c) => [
      `"${c.cohortName.replace(/"/g, '""')}"`,
      `"${c.programName.replace(/"/g, '""')}"`,
      c.lessonsCount,
      c.enrolledCount,
      c.activeCount,
      c.completedCount,
      c.notStartedCount,
      c.averageCompletionPercent,
      c.averageQuizScorePercent,
      c.assignmentSubmissionRatePercent,
      c.certificatesIssued,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `songa-course-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  const kpis = data?.kpis;
  const kpiCards = [
    {
      label: "Students in total",
      value: kpis?.totalEnrolled ?? 0,
      icon: Users,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "Students learning now",
      value: kpis?.activeLearners ?? 0,
      icon: TrendingUp,
      accent: "text-[#EF863E]",
    },
    {
      label: "Students who finished",
      value: kpis?.completedLearners ?? 0,
      icon: CheckCircle2,
      accent: "text-emerald-700 dark:text-emerald-400",
    },
    {
      label: "Not Started",
      value: kpis?.notStartedLearners ?? 0,
      icon: Clock,
      accent: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Average progress",
      value: `${kpis?.averageCompletionPercent ?? 0}%`,
      icon: BookOpen,
      accent: "text-[#14265B] dark:text-slate-100",
    },
    {
      label: "Average quiz mark",
      value: `${kpis?.averageQuizScorePercent ?? 0}%`,
      icon: ClipboardCheck,
      accent: "text-[#EF863E]",
    },
    {
      label: "Assignments sent",
      value: `${kpis?.assignmentSubmissionRatePercent ?? 0}%`,
      icon: FileCheck2,
      accent: "text-emerald-700 dark:text-emerald-400",
    },
  ];

  return (
    <Card className="border-t-4 border-t-[#EF863E] dark:bg-slate-900">
      <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <CardTitle className="text-lg text-[#14265B] dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#EF863E]" />
            How courses are going
          </CardTitle>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Students, completion, quiz results and assignments for each course.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={cohortFilter} onValueChange={setCohortFilter}>
            <SelectTrigger className="h-8 w-48 text-xs bg-white dark:bg-slate-900">
              <SelectValue placeholder="All Courses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Program Courses</SelectItem>
              {(data?.filterOptions ?? []).map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  {opt.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="h-8 w-36 text-xs bg-white dark:bg-slate-900"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="h-8 w-36 text-xs bg-white dark:bg-slate-900"
          />

          <SecondaryButton
            type="button"
            size="sm"
            onClick={handleExportCsv}
            className="h-8 text-xs gap-1"
          >
            <Download className="h-3.5 w-3.5" />
            Download list
          </SecondaryButton>
          <SecondaryButton
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="h-8 text-xs gap-1"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </SecondaryButton>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {loading && !data ? (
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-lg" />
            ))}
          </div>
        ) : (
          <>
            {/* 7 Counting-Number KPI Cards */}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
              {kpiCards.map((k) => {
                const Icon = k.icon;
                return (
                  <div
                    key={k.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
                        {k.label}
                      </span>
                      <Icon className="h-3.5 w-3.5 text-[#EF863E] shrink-0" />
                    </div>
                    <p className={cn("text-xl font-bold", k.accent)}>
                      {k.value}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Per-Course Performance Breakdown Table */}
            {(data?.cohorts ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nothing to show for these choices.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="px-4 py-2.5">Course and class</th>
                      <th className="px-3 py-2.5 text-center">Students</th>
                      <th className="px-3 py-2.5 text-center">Active</th>
                      <th className="px-3 py-2.5 text-center">Completed</th>
                      <th className="px-3 py-2.5 text-center">Not Started</th>
                      <th className="px-3 py-2.5 text-center">Progress</th>
                      <th className="px-3 py-2.5 text-center">Quiz mark</th>
                      <th className="px-3 py-2.5 text-center">Assignments sent</th>
                      <th className="px-3 py-2.5 text-center">Certificates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(data?.cohorts ?? []).map((row) => (
                      <tr
                        key={row.cohortId}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#14265B] dark:text-slate-100">
                            {row.cohortName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.lessonsCount} lessons · {row.programName}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-[#14265B] dark:text-slate-100">
                          {row.enrolledCount}
                        </td>
                        <td className="px-3 py-3 text-center text-[#EF863E] font-semibold">
                          {row.activeCount}
                        </td>
                        <td className="px-3 py-3 text-center text-emerald-700 dark:text-emerald-400 font-semibold">
                          {row.completedCount}
                        </td>
                        <td className="px-3 py-3 text-center text-slate-500">
                          {row.notStartedCount}
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-[#14265B] dark:text-slate-100">
                          {row.averageCompletionPercent}%
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-[#EF863E]">
                          {row.averageQuizScorePercent}%
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-emerald-700 dark:text-emerald-400">
                          {row.assignmentSubmissionRatePercent}%
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#14265B] dark:text-slate-200">
                            <Award className="h-3.5 w-3.5 text-[#EF863E]" />
                            {row.certificatesIssued}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
