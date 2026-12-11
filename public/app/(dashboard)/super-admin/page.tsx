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
import { DemoBadge } from "@/components/shared/DemoMarkers";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeFinanceTotals } from "@/features/finance/finance-selectors";
import { brandConfig } from "@/lib/config/brand.config";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime, formatRwf } from "@/lib/utils/formatters";
import type { ApplicationStatus, RoleKey } from "@/types";

export default function SuperAdminOverviewPage() {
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
  } = state.db;

  const roleDistribution = React.useMemo(() => {
    const counts = new Map<RoleKey, number>();
    for (const u of users) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    return (Object.keys(ROLES_CONFIG) as RoleKey[])
      .map((rk) => ({
        role: ROLES_CONFIG[rk].shortLabel,
        count: counts.get(rk) ?? 0,
      }))
      .filter((d) => d.count > 0);
  }, [users]);

  const appsByStatus = React.useMemo(() => {
    const statuses: ApplicationStatus[] = [
      "submitted",
      "under_review",
      "accepted",
      "waitlisted",
      "rejected",
      "enrolled",
    ];
    return statuses.map((s) => ({
      status: s.replace("_", " "),
      count: applications.filter((a) => a.status === s).length,
    }));
  }, [applications]);

  const financeTotals = React.useMemo(
    () => computeFinanceTotals(transactions),
    [transactions]
  );

  const userNameById = React.useMemo(
    () => new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`])),
    [users]
  );

  return (
    <DashboardRouteGuard allowedRole="super_admin">
      <DashboardShell role="super_admin" pageTitle="Super Administrator Overview">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>
                Governance Console —{" "}
                {user ? `${user.firstName} ${user.lastName}` : "Super Admin"}
              </CardTitle>
              <DemoBadge label="Frontend-only governance mode" />
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Full system visibility across user roles, editable permissions,
              organization branding, programs, finance (demo), audit logs, and
              client-side JSON backup/restore.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Total Users"
              value={users.length}
              trend={`${users.filter((u) => u.status === "active").length} active`}
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              label="Programs & Activities"
              value={programs.length}
              trend={`${activities.length} total activities`}
              icon={<Layers className="h-5 w-5" />}
            />
            <StatCard
              label="Applications"
              value={applications.length}
              trend={`${enrollments.length} enrolled participants`}
              icon={<FileCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Demo Net Balance"
              value={formatRwf(financeTotals.availableBalance)}
              trend="Fictional demonstration data"
              icon={<Wallet className="h-5 w-5 text-[#15803D]" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "All Users & Super Admins", href: "/super-admin/users" },
              { label: "Roles & Permissions Matrix", href: "/super-admin/roles" },
              {
                label: "Organization Branding",
                href: "/super-admin/organization",
              },
              {
                label: "Backup & Data JSON",
                href: "/super-admin/backup",
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Users by Role (Distribution)"
              description="Active & pending accounts across 9 role tiers"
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
              title="Applications Pipeline"
              description="Current status counts across all programs"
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
                  Program & Participant Snapshot
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[#1E293B]">
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Active Programs</span>
                  <span className="font-bold text-[#14265B]">
                    {programs.filter((p) => p.status === "active").length}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Active Activities</span>
                  <span className="font-bold text-[#14265B]">
                    {activities.filter((a) => a.status === "active").length}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Planned 2027 Activities</span>
                  <span className="font-bold text-[#D9702A]">
                    {activities.filter((a) => a.status === "planned").length}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Total Demo Income</span>
                  <span className="font-bold text-[#15803D]">
                    {formatRwf(financeTotals.totalIncome)}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#64748B]">Total Demo Expenses</span>
                  <span className="font-bold text-[#B91C1C]">
                    {formatRwf(financeTotals.totalExpenses)}
                  </span>
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4 text-[#EF863E]" />
                  Recent Audit Activity
                </CardTitle>
                <Link
                  href="/super-admin/audit"
                  className="text-xs font-semibold text-[#14265B] hover:text-[#EF863E]"
                >
                  Full Audit Trail →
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
                        {log.description}
                      </p>
                      <p className="text-[#64748B]">
                        {userNameById.get(log.userId) ?? log.userId} ·{" "}
                        {log.module} · {formatDateTime(log.timestamp)}
                      </p>
                    </div>
                    <StatusBadge status={log.status} />
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="py-4 text-xs text-[#64748B]">
                    No audit activity logged yet.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center gap-2 rounded-[10px] border border-[#14265B]/15 bg-[#F5F6FA] p-3 text-xs text-[#64748B]">
            <ShieldAlert className="h-4 w-4 text-[#14265B]" />
            <span>
              Last Super Administrator protection is enforced automatically in{" "}
              <Link
                href="/super-admin/users"
                className="font-semibold text-[#14265B] underline"
              >
                All Users
              </Link>
              .
            </span>
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
