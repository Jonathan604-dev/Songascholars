"use client";

import * as React from "react";
import { Calendar, FileCheck, GraduationCap, Users } from "lucide-react";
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
  ActivityFeed,
  QuickActions,
  StatCardRow,
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function CoordinatorDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const pendingReviews = scope.applications.filter(
    (a) => a.status === "submitted" || a.status === "under_review"
  ).length;

  const upcomingSessions = React.useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return scope.sessions.filter(
      (s) => s.date >= todayIso && s.status !== "cancelled"
    );
  }, [scope.sessions]);

  const assignedMentorCount = React.useMemo(() => {
    const ids = new Set<string>();
    scope.cohorts.forEach((c) => c.mentorIds.forEach((id) => ids.add(id)));
    return ids.size;
  }, [scope.cohorts]);

  const statusChartData = React.useMemo(() => {
    const statuses = [
      "submitted",
      "under_review",
      "information_required",
      "accepted",
      "waitlisted",
      "enrolled",
      "rejected",
    ];
    return statuses.map((status) => ({
      status: status.replace(/_/g, " "),
      count: scope.applications.filter((a) => a.status === status).length,
    }));
  }, [scope.applications]);

  const recentAudit = React.useMemo(
    () =>
      state.db.auditLogs
        .filter((l) => l.userId === user?.id)
        .slice(0, 5)
        .map((l) => ({
          id: l.id,
          title: `${l.module} · ${l.action}`,
          description: l.description,
          timestamp: l.timestamp,
          status: l.status,
        })),
    [state.db.auditLogs, user?.id]
  );

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Coordinator Dashboard">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>
                Welcome, {user ? `${user.firstName} ${user.lastName}` : "Coordinator"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Coordinating{" "}
              <strong className="text-[#14265B]">
                {scope.programs.map((p) => p.name).join(", ") ||
                  "Assigned Programs"}
              </strong>
              . Review applications, manage cohorts and mentors, and monitor
              attendance.
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Total Applicants"
              value={scope.applications.length}
              trend={`${pendingReviews} pending review`}
              icon={<FileCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Participants"
              value={scope.participants.length}
              trend={`${scope.cohorts.length} cohorts`}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Upcoming Sessions"
              value={upcomingSessions.length}
              trend="Scheduled cohort sessions"
              icon={<Calendar className="h-5 w-5" />}
            />
            <StatCard
              label="Assigned Mentors"
              value={assignedMentorCount}
              trend="Active trainers"
              icon={<Users className="h-5 w-5" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Review Applications", href: "/coordinator/applications" },
              { label: "Manage Participants", href: "/coordinator/participants" },
              { label: "Schedule Session", href: "/coordinator/sessions" },
              { label: "Post Announcement", href: "/coordinator/announcements" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Applications by Status"
              description="Assigned program intake counts from the shared store."
              isEmpty={scope.applications.length === 0}
            >
              <BarChart data={statusChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="status" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={12} />
                <ChartTooltip />
                <Bar dataKey="count" fill="#14265B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartCard>

            <UpcomingList
              title="Pending Review Queue"
              items={scope.applications
                .filter(
                  (a) => a.status === "submitted" || a.status === "under_review"
                )
                .slice(0, 5)
                .map((a) => ({
                  id: a.id,
                  title: `${a.reference} · ${a.personal.firstName} ${a.personal.lastName}`,
                  date: a.updatedAt,
                  meta: a.recommendation
                    ? `Recommended: ${a.recommendation}`
                    : "Needs triage",
                  href: `/coordinator/applications/${a.id}`,
                  status: a.status,
                }))}
              emptyText="No applications awaiting coordinator review."
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <UpcomingList
              title="Upcoming Cohort Sessions"
              items={upcomingSessions.slice(0, 4).map((s) => ({
                id: s.id,
                title: s.title,
                date: s.date,
                meta: `${s.startTime}–${s.endTime}`,
                href: "/coordinator/sessions",
                status: s.status,
              }))}
              emptyText="No upcoming sessions scheduled."
            />
            <ActivityFeed
              title="Recent Coordinator Activity"
              items={recentAudit}
              emptyText="Actions on applications, cohorts, and events appear here."
            />
          </div>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
