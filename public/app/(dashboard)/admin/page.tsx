"use client";

import * as React from "react";
import Link from "next/link";
import {
  FileCheck,
  GraduationCap,
  Layers,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { brandConfig } from "@/lib/config/brand.config";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { StaffWithoutDepartment } from "@/features/departments/DepartmentNotices";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDateTime } from "@/lib/utils/formatters";
import type { RoleKey } from "@/types";

export default function AdminDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { users, programs, applications, auditLogs, contactMessages } = useDepartmentDb();

  const newContactMessagesCount = React.useMemo(
    () => contactMessages.filter((m) => m.status === "new").length,
    [contactMessages]
  );

  const stats = React.useMemo(() => {
    const applicants = users.filter((u) => u.role === "applicant").length;
    const participants = users.filter((u) => u.role === "participant").length;
    const staff = users.filter(
      (u) => u.role !== "applicant" && u.role !== "participant"
    ).length;
    const activePrograms = programs.filter((p) => p.status === "active").length;
    const submittedApps = applications.filter(
      (a) => a.status === "submitted"
    ).length;
    const pendingReviews = applications.filter(
      (a) => a.status === "submitted" || a.status === "under_review"
    ).length;
    return {
      totalUsers: users.length,
      applicants,
      participants,
      staff,
      activePrograms,
      submittedApps,
      pendingReviews,
    };
  }, [applications, programs, users]);

  const usersByRoleData = React.useMemo(() => {
    const counts = new Map<RoleKey, number>();
    for (const u of users) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    return (Object.keys(ROLES_CONFIG) as RoleKey[]).map((key) => ({
      role: ROLES_CONFIG[key].shortLabel,
      count: counts.get(key) ?? 0,
    }));
  }, [users]);

  const recentActivity = React.useMemo(
    () => auditLogs.slice(0, 8),
    [auditLogs]
  );

  const userNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const u of state.db.users) {
      map.set(u.id, `${u.firstName} ${u.lastName}`);
    }
    return map;
  }, [state.db.users]);

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Administrator Dashboard">
        <StaffWithoutDepartment teamHref="/admin/staff" />
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>
                Welcome,{" "}
                {user ? `${user.firstName} ${user.lastName}` : "Administrator"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Oversee platform operations across Songa Scholars Foundation:
              user accounts, staff assignments, programs, applications, public
              content, and audit trails. Super Administrator governance actions
              remain isolated above Administrator scope.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Total Users"
              value={stats.totalUsers}
              trend={`${stats.applicants} applicants · ${stats.participants} participants · ${stats.staff} staff`}
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              label="Active Programs"
              value={stats.activePrograms}
              trend={`${programs.length} total programs`}
              icon={<Layers className="h-5 w-5" />}
            />
            <StatCard
              label="Pending Reviews"
              value={stats.pendingReviews}
              trend={`${stats.submittedApps} newly submitted`}
              icon={<FileCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Enrolled Participants"
              value={stats.participants}
              trend="Across active cohorts"
              icon={<GraduationCap className="h-5 w-5" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Manage Users", href: "/admin/users" },
              { label: "Staff Assignments", href: "/admin/staff" },
              { label: "Review Applications", href: "/admin/applications" },
              {
                label:
                  newContactMessagesCount > 0
                    ? `Contact Messages (${newContactMessagesCount} new)`
                    : "Contact Messages",
                href: "/admin/messages",
              },
              { label: "System Activity", href: "/admin/activity" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Users by Role"
              description="Live distribution across all platform accounts"
              height={280}
              isEmpty={users.length === 0}
            >
              <BarChart data={usersByRoleData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="role"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={55}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <ChartTooltip />
                <Bar
                  dataKey="count"
                  name="Users"
                  fill={brandConfig.colors.brandBlue}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartCard>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#EF863E]" />
                  Recent System Activity
                </CardTitle>
                <Link
                  href="/admin/activity"
                  className="text-xs font-semibold text-[#14265B] hover:text-[#EF863E]"
                >
                  View all →
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-[#E5E7EB]">
                {recentActivity.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#14265B]">
                        {log.description}
                      </p>
                      <p className="mt-0.5 text-[#64748B]">
                        {userNameById.get(log.userId) ?? log.userId} ·{" "}
                        {log.module} · {formatDateTime(log.timestamp)}
                      </p>
                    </div>
                    <StatusBadge status={log.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
