"use client";

import * as React from "react";
import { Calendar, ClipboardList, GraduationCap, Users } from "lucide-react";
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
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function MentorDashboardPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const pendingReviewCount = scope.submissions.filter(
    (s) => s.status === "submitted" || s.status === "late"
  ).length;

  const upcomingSessions = React.useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return scope.sessions
      .filter((s) => s.date >= todayIso && s.status !== "cancelled")
      .slice(0, 4);
  }, [scope.sessions]);

  const attendanceChartData = React.useMemo(() => {
    return scope.cohorts.map((cohort) => {
      const cohortSessions = new Set(
        scope.sessions
          .filter((s) => s.cohortId === cohort.id)
          .map((s) => s.id)
      );
      const records = state.db.attendanceRecords.filter((r) =>
        cohortSessions.has(r.sessionId)
      );
      const present = records.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const absent = records.filter((r) => r.status === "absent").length;
      return {
        name: cohort.name.slice(0, 18),
        present,
        absent,
      };
    });
  }, [scope.cohorts, scope.sessions, state.db.attendanceRecords]);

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
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Mentor / Trainer Dashboard">
        <div className="space-y-6">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>
                Welcome, {user ? `${user.firstName} ${user.lastName}` : "Mentor"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              Deliver training sessions, record attendance, review participant
              submissions, and track cohort preparation across{" "}
              <strong className="text-[#14265B]">
                {scope.cohorts.length} assigned cohort(s)
              </strong>
              .
            </CardContent>
          </Card>

          <StatCardRow>
            <StatCard
              label="Assigned Cohorts"
              value={scope.cohorts.length}
              trend={`${scope.programs.length} program(s)`}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="My Participants"
              value={scope.participants.length}
              trend="Active learners in cohorts"
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              label="Upcoming Sessions"
              value={upcomingSessions.length}
              trend="Scheduled training sessions"
              icon={<Calendar className="h-5 w-5" />}
            />
            <StatCard
              label="Pending Reviews"
              value={pendingReviewCount}
              trend="Submissions awaiting feedback"
              icon={<ClipboardList className="h-5 w-5" />}
            />
          </StatCardRow>

          <QuickActions
            actions={[
              { label: "Take Attendance", href: "/mentor/attendance" },
              { label: "Schedule Session", href: "/mentor/sessions" },
              { label: "Review Assignments", href: "/mentor/assignments" },
              { label: "Record Assessment", href: "/mentor/assessments" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Cohort Attendance Summary"
              description="Present/late vs. absent counts across assigned cohorts."
              isEmpty={attendanceChartData.length === 0}
            >
              <BarChart data={attendanceChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={12} />
                <ChartTooltip />
                <Bar dataKey="present" fill="#14265B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="absent" fill="#EF863E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ChartCard>

            <UpcomingList
              title="Upcoming Training Sessions"
              items={upcomingSessions.map((s) => ({
                id: s.id,
                title: s.title,
                date: s.date,
                meta: `${s.startTime}–${s.endTime} · ${s.location ?? "Online"}`,
                href: "/mentor/sessions",
                status: s.status,
              }))}
              emptyText="No upcoming sessions scheduled."
            />
          </div>

          <ActivityFeed
            title="Recent Mentor Activity"
            items={recentAudit}
            emptyText="Activity from sessions, attendance, and grading will appear here."
          />
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
