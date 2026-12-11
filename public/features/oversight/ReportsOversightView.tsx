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
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { useDemoStore } from "@/lib/store/demo-store";
import { exportToCsv } from "@/lib/utils/csv";
import type { ApplicationStatus, RoleKey } from "@/types";

export function ReportsOversightView({
  role,
}: {
  role: Extract<RoleKey, "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const {
    users,
    programs,
    activities,
    cohorts,
    applications,
    enrollments,
    events,
  } = state.db;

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
    ];
    return statuses
      .map((status) => ({
        status,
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
        header: "Enrolled Participants",
        accessor: (p) =>
          enrollments.filter((e) => programIdByCohortId.get(e.cohortId) === p.id)
            .length,
      },
    ]);
    toast.success("Organization summary CSV downloaded.");
  };

  const handleExportUsersCsv = () => {
    exportToCsv("platform-users", users, [
      { header: "Name", accessor: (u) => `${u.firstName} ${u.lastName}` },
      { header: "Email", accessor: (u) => u.email },
      { header: "Role", accessor: (u) => ROLES_CONFIG[u.role].label },
      { header: "Country", accessor: (u) => u.country },
      { header: "Status", accessor: (u) => u.status },
    ]);
    toast.success("Users roster CSV downloaded.");
  };

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle="Organization Reports & Analytics">
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[#64748B]">
              Cross-program operational metrics, cohort capacity analytics, and
              CSV exports.
            </p>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton type="button" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Print Report
              </SecondaryButton>
              <SecondaryButton type="button" onClick={handleExportUsersCsv}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export Users CSV
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleExportOrgSummary}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Export Programs CSV
              </PrimaryButton>
            </div>
          </div>

          <StatCardRow>
            <StatCard label="Total Accounts" value={users.length} />
            <StatCard label="Applications" value={applications.length} />
            <StatCard label="Enrollments" value={enrollments.length} />
            <StatCard label="Public Events" value={events.length} />
          </StatCardRow>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Applications by Status"
              description="Current intake funnel distribution"
              height={280}
              isEmpty={appsByStatus.length === 0}
            >
              <PieChart>
                <Pie
                  data={appsByStatus}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name }) => String(name ?? "")}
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
              title="Cohort Enrollments vs. Capacity"
              description="Active training cohorts"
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
                  name="Enrolled"
                  fill={brandConfig.colors.brandBlue}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="capacity"
                  name="Capacity"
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
