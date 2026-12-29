"use client";

import * as React from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { brandConfig } from "@/lib/config/brand.config";
import { ROLE_NAMES } from "@/lib/config/plain-words";
import { useDepartment, useDepartmentDb } from "@/features/departments/useDepartment";
import { exportToCsv } from "@/lib/utils/csv";
import type { ApplicationStatus, RoleKey } from "@/types";

const STEP_NAMES: Partial<Record<ApplicationStatus, string>> = {
  draft: "Not sent yet",
  submitted: "Sent",
  under_review: "Being checked",
  accepted: "Accepted",
  waitlisted: "Waiting list",
  rejected: "Not accepted",
  enrolled: "In a class",
  withdrawn: "Left",
};

export function ReportsOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const {
    users,
    programs,
    activities,
    cohorts,
    applications,
    enrollments: allEnrollments,
    events,
  } = useDepartmentDb();
  const { name: departmentName } = useDepartment();
  // Students who left a class are not counted.
  const enrollments = React.useMemo(
    () => allEnrollments.filter((e) => e.status !== "withdrawn"),
    [allEnrollments]
  );

  const programIdByCohortId = React.useMemo(() => {
    const actMap = new Map(activities.map((a) => [a.id, a.programId]));
    return new Map(
      cohorts.map((c) => [c.id, actMap.get(c.activityId) ?? ""])
    );
  }, [activities, cohorts]);

  const appsByStatus = React.useMemo(() => {
    const statuses: ApplicationStatus[] = [
      "draft",
      "submitted",
      "under_review",
      "accepted",
      "waitlisted",
      "rejected",
      "enrolled",
      "withdrawn",
    ];
    return statuses
      .map((status) => ({
        status,
        label: STEP_NAMES[status] ?? status,
        count: applications.filter((a) => a.status === status).length,
      }))
      .filter((s) => s.count > 0);
  }, [applications]);

  const cohortEnrollmentVsCap = React.useMemo(
    () =>
      cohorts.map((c) => ({
        name: c.name.slice(0, 18),
        enrolled: enrollments.filter((e) => e.cohortId === c.id).length,
        capacity: c.capacity,
      })),
    [cohorts, enrollments]
  );

  const handleExportOrgSummary = () => {
    exportToCsv("organization-overview", programs, [
      { header: "Program", accessor: (p) => p.name },
      { header: "Status", accessor: (p) => p.status },
      {
        header: "Applications",
        accessor: (p) =>
          applications.filter((a) => a.programId === p.id).length,
      },
      {
        header: "Students in classes",
        accessor: (p) =>
          enrollments.filter((e) => programIdByCohortId.get(e.cohortId) === p.id)
            .length,
      },
    ]);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  const handleExportUsersCsv = () => {
    exportToCsv("platform-users", users, [
      { header: "Name", accessor: (u) => `${u.firstName} ${u.lastName}` },
      { header: "Email", accessor: (u) => u.email },
      { header: "Role", accessor: (u) => ROLE_NAMES[u.role] },
      { header: "Country", accessor: (u) => u.country },
      { header: "Status", accessor: (u) => u.status },
    ]);
    toast.success("The list is downloaded. You can open it in Excel.");
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Reports">
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[#64748B]">
              Numbers for {departmentName ?? "all departments together"}. You can print them or
              download lists for Excel.
            </p>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton type="button" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Print
              </SecondaryButton>
              <SecondaryButton type="button" onClick={handleExportUsersCsv}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Download people
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleExportOrgSummary}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Download programs
              </PrimaryButton>
            </div>
          </div>

          <StatCardRow>
            <StatCard label="People" value={users.length} />
            <StatCard label="Applications" value={applications.length} />
            <StatCard label="Students in classes" value={enrollments.length} />
            <StatCard label="Events" value={events.length} />
          </StatCardRow>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Applications"
              description="How many are at each step"
              height={280}
              isEmpty={appsByStatus.length === 0}
            >
              <PieChart>
                <Pie
                  data={appsByStatus}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {appsByStatus.map((entry, idx) => (
                    <Cell
                      key={entry.status}
                      fill={
                        brandConfig.chartPalette[
                          idx % brandConfig.chartPalette.length
                        ]
                      }
                    />
                  ))}
                </Pie>
                <ChartTooltip />
              </PieChart>
            </ChartCard>

            <ChartCard
              title="How full are the classes?"
              description="Students in each class, and how many places there are"
              height={280}
              isEmpty={cohortEnrollmentVsCap.length === 0}
            >
              <BarChart data={cohortEnrollmentVsCap}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <ChartTooltip />
                <Legend />
                <Bar
                  dataKey="enrolled"
                  name="Students"
                  fill={brandConfig.colors.brandBlue}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="capacity"
                  name="Places"
                  fill={brandConfig.colors.brandOrange}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartCard>
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
