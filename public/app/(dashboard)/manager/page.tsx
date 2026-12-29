"use client";

import * as React from "react";
import { CheckCircle2, FileCheck, GraduationCap, Layers } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getManagerScope } from "@/features/managers/manager-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function ManagerDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const pendingApprovals = React.useMemo(
    () =>
      scope.applications.filter(
        (a) => a.status === "under_review" || a.status === "submitted"
      ),
    [scope.applications]
  );

  const appsVsCapacityData = React.useMemo(() => {
    return scope.cohorts.map((c) => {
      const act = scope.activities.find((a) => a.id === c.activityId);
      const opps = scope.opportunities
        .filter((o) => o.activityId === act?.id)
        .map((o) => o.id);
      const appCount = scope.applications.filter((a) =>
        opps.includes(a.opportunityId)
      ).length;
      return {
        name: c.name.slice(0, 18),
        applications: appCount,
        capacity: c.capacity,
      };
    });
  }, [scope.cohorts, scope.activities, scope.opportunities, scope.applications]);

  const completionByCohortData = React.useMemo(() => {
    return scope.cohorts.map((c) => {
      const enrs = scope.enrollments.filter((e) => e.cohortId === c.id);
      const avgProgress =
        enrs.length > 0
          ? Math.round(
              enrs.reduce((acc, e) => acc + e.progressPercent, 0) / enrs.length
            )
          : 0;
      return {
        name: c.name.slice(0, 18),
        progress: avgProgress,
      };
    });
  }, [scope.cohorts, scope.enrollments]);

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Manager Dashboard">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>
                Welcome, {user ? `${user.firstName} ${user.lastName}` : "Manager"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              {scope.programs.length > 0 && (
                <>
                  Your department:{" "}
                  <strong className="text-[#14265B]">
                    {scope.programs.map((p) => p.name).join(" and ")}
                  </strong>
                  .{" "}
                </>
              )}
              Read the advice of the coordinators, decide on applications, and follow how the
              courses are going.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Managed Programs"
              value={scope.programs.length}
              trend={`${scope.activities.length} activities (${scope.cohorts.length} cohorts)`}
              icon={<Layers className="h-5 w-5" />}
            />
            <StatCard
              label="Total Applications"
              value={scope.applications.length}
              trend={`${pendingApprovals.length} pending decision`}
              icon={<FileCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Total Enrollments"
              value={scope.enrollments.length}
              trend={`${scope.participants.length} active/past participants`}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Completion Rate"
              value={`${scope.completionRate}%`}
              trend="Across enrolled cohorts"
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Decide Applications", href: "/manager/applications" },
              { label: "Supervise Programs", href: "/manager/programs" },
              { label: "Program Budgets", href: "/manager/budgets" },
              { label: "Program Evaluation", href: "/manager/evaluation" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Applications vs. Cohort Capacity"
              description="Intake demand compared to target cohort sizes."
            >
              <BarChart data={appsVsCapacityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={12} />
                <ChartTooltip />
                <Bar dataKey="applications" fill="#14265B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="capacity" fill="#EF863E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartCard>

            <ChartCard
              title="Average Progress (%) by Cohort"
              description="Cohort completion trajectory across programs."
            >
              <LineChart data={completionByCohortData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" stroke="#64748B" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={12} />
                <ChartTooltip />
                <Line
                  type="monotone"
                  dataKey="progress"
                  stroke="#EF863E"
                  strokeWidth={3}
                  dot={{ fill: "#14265B", r: 4 }}
                />
              </LineChart>
            </ChartCard>
          </div>

          <UpcomingList
            title="Pending Final Approval Queue"
            items={pendingApprovals.slice(0, 6).map((a) => ({
              id: a.id,
              title: `${a.reference} · ${a.personal.firstName} ${a.personal.lastName}`,
              date: a.updatedAt,
              meta: a.recommendation
                ? `Coordinator recommends: ${a.recommendation}`
                : "Awaiting review",
              href: `/manager/applications/${a.id}`,
              status: a.status,
            }))}
            emptyText="No applications awaiting final decision."
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
