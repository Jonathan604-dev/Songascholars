"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  FileCheck,
  GraduationCap,
  Layers,
  ShieldAlert,
  Users,
  Inbox,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import {
  QuickActions,
  StatCardRow,
} from "@/components/dashboard/DashboardWidgets";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeFinanceTotals } from "@/features/finance/finance-selectors";
import { activityText, personName, placeName, ROLE_NAMES } from "@/lib/config/plain-words";
import { brandConfig } from "@/lib/config/brand.config";
import { StaffWithoutDepartment } from "@/features/departments/DepartmentNotices";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime, formatRwf } from "@/lib/utils/formatters";
import type { ApplicationStatus, RoleKey } from "@/types";

const STEP_NAMES: Partial<Record<ApplicationStatus, string>> = {
  submitted: "New",
  under_review: "Being read",
  information_required: "Waiting for the student",
  accepted: "Accepted",
  waitlisted: "Waiting list",
  rejected: "Not accepted",
  enrolled: "In a class",
};

export function AdminHomeView({ role: viewer }: { role: Extract<RoleKey, "admin" | "super_admin"> }) {
  const base = ROLES_CONFIG[viewer].baseRoute;
  const isSuperAdmin = viewer === "super_admin";
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const {
    users,
    programs,
    activities,
    applications,
    enrollments,
    transactions,
    auditLogs,
    contactMessages,
  } = useDepartmentDb();

  const roleDistribution = React.useMemo(() => {
    const counts = new Map<RoleKey, number>();
    for (const u of users) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    return (Object.keys(ROLE_NAMES) as RoleKey[])
      .map((rk) => ({
        role: ROLE_NAMES[rk],
        count: counts.get(rk) ?? 0,
      }))
      .filter((d) => d.count > 0);
  }, [users]);

  const appsByStatus = React.useMemo(() => {
    const statuses: ApplicationStatus[] = [
      "submitted",
      "under_review",
      "information_required",
      "accepted",
      "waitlisted",
      "rejected",
      "enrolled",
    ];
    return statuses.map((s) => ({
      status: STEP_NAMES[s] ?? s,
      count: applications.filter((a) => a.status === s).length,
    }));
  }, [applications]);

  const financeTotals = React.useMemo(
    () => computeFinanceTotals(transactions),
    [transactions]
  );

  const userNameById = React.useMemo(
    () => new Map(state.db.users.map((u) => [u.id, `${u.firstName} ${u.lastName}`])),
    [state.db.users]
  );

  return (
    <DashboardRouteGuard allowedRole={viewer}>
      <DashboardShell role={viewer} pageTitle="Home">
        <StaffWithoutDepartment teamHref={`${base}/staff`} />
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>
                Welcome{user ? `, ${user.firstName}` : ""}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Here you see everything that happens at Songa: people, courses,{" "}
              {isSuperAdmin ? "applications and money." : "applications and help requests."}
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="People"
              value={users.length}
              trend={`${users.filter((u) => u.status === "active").length} can sign in`}
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              label="Programs"
              value={programs.length}
              trend={`${activities.length} activities`}
              icon={<Layers className="h-5 w-5" />}
            />
            <StatCard
              label="Applications"
              value={applications.length}
              trend={`In a class now: ${enrollments.filter((e) => e.status === "active").length}`}
              icon={<FileCheck className="h-5 w-5" />}
            />
            {isSuperAdmin ? (
              <StatCard
                label="Money left"
                value={formatRwf(financeTotals.availableBalance)}
                trend="Money in minus money out"
                icon={<Wallet className="h-5 w-5 text-[#15803D]" />}
              />
            ) : (
              <StatCard
                label="Help requests"
                value={contactMessages.filter((m) => m.status === "new").length}
                trend="Waiting for an answer"
                icon={<Inbox className="h-5 w-5" />}
              />
            )}
          </StatCardRow>

          <QuickActions
            actions={
              isSuperAdmin
                ? [
                    { label: "People and accounts", href: "/super-admin/users" },
                    { label: "Who can do what", href: "/super-admin/roles" },
                    { label: "About Songa", href: "/super-admin/organization" },
                    { label: "Download a copy", href: "/super-admin/backup" },
                  ]
                : [
                    { label: "People and accounts", href: "/admin/users" },
                    { label: "Read applications", href: "/admin/applications" },
                    { label: "Courses", href: "/admin/courses" },
                    { label: "Help requests", href: "/admin/messages" },
                  ]
            }
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Who uses Songa"
              description="How many people of each kind"
              height={290}
              isEmpty={roleDistribution.length === 0}
            >
              <PieChart>
                <Pie
                  data={roleDistribution}
                  dataKey="count"
                  nameKey="role"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  label={({ name }) => String(name ?? "")}
                >
                  {roleDistribution.map((entry, idx) => (
                    <Cell
                      key={entry.role}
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
              title="Applications"
              description="How many are at each step"
              height={290}
              isEmpty={applications.length === 0}
            >
              <BarChart data={appsByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <ChartTooltip />
                <Bar
                  dataKey="count"
                  name="Applications"
                  fill={brandConfig.colors.brandOrange}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GraduationCap className="h-4 w-4 text-[#EF863E]" />
                  {isSuperAdmin ? "Programs and money" : "Programs"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[#1E293B]">
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Programs running now</span>
                  <span className="font-bold text-[#14265B]">
                    {programs.filter((p) => p.status === "active").length}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Activities running now</span>
                  <span className="font-bold text-[#14265B]">
                    {activities.filter((a) => a.status === "active").length}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Activities planned</span>
                  <span className="font-bold text-[#D9702A]">
                    {activities.filter((a) => a.status === "planned").length}
                  </span>
                </p>
                {isSuperAdmin && (
                  <>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Money in</span>
                  <span className="font-bold text-[#15803D]">
                    {formatRwf(financeTotals.totalIncome)}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Money out</span>
                  <span className="font-bold text-[#B91C1C]">
                    {formatRwf(financeTotals.totalExpenses)}
                  </span>
                </p>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4 text-[#EF863E]" />
                  What happened lately
                </CardTitle>
                <Link
                  href={base + (viewer === "admin" ? "/activity" : "/audit")}
                  className="text-xs font-semibold text-[#14265B] hover:text-[#EF863E]"
                >
                  See everything →
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-[#E5E7EB]">
                {auditLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#14265B]">
                        {activityText(log)}
                      </p>
                      <p className="text-[#64748B]">
                        {personName(userNameById, log.userId, viewer)} ·{" "}
                        {placeName(log.module)} · {formatDateTime(log.timestamp)}
                      </p>
                    </div>
                    {log.status === "failed" && <StatusBadge status={log.status} />}
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="py-4 text-xs text-[#64748B]">
                    Nothing has happened yet.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {isSuperAdmin && (
          <div className="flex items-center gap-2 rounded-[10px] border border-[#14265B]/15 bg-[#F5F6FA] p-3 text-xs text-[#64748B]">
            <ShieldAlert className="h-4 w-4 text-[#14265B]" />
            <span>
              Songa always keeps at least one super admin. You can see them in{" "}
              <Link
                href={`${base}/users`}
                className="font-semibold text-[#14265B] underline"
              >
                People
              </Link>
              .
            </span>
          </div>
          )}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
