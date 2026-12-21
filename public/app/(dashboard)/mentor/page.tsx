"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, CheckSquare, ClipboardList, GraduationCap, Mail, Users } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  QuickActions,
  StatCardRow,
  UpcomingList,
} from "@/components/dashboard/DashboardWidgets";
import { Badge } from "@/components/ui/badge";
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

  const cohortStats = React.useMemo(() => {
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
      const total = records.length;
      const rate = total > 0 ? Math.round((present / total) * 100) : 0;
      const learners = state.db.enrollments.filter(
        (e) => e.cohortId === cohort.id && e.status !== "withdrawn"
      ).length;
      return {
        id: cohort.id,
        name: cohort.name,
        status: cohort.status,
        learners,
        sessionsCount: cohortSessions.size,
        attendanceRate: rate,
      };
    });
  }, [scope.cohorts, scope.sessions, state.db.attendanceRecords, state.db.enrollments]);

  const recentMessages = React.useMemo(
    () =>
      state.db.directMessages
        .filter((m) => m.recipientId === user?.id || m.senderId === user?.id)
        .slice(0, 4),
    [state.db.directMessages, user?.id]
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
              { label: "Grade Assignments", href: "/mentor/assignments" },
              { label: "Assessments & Quizzes", href: "/mentor/assessments" },
              { label: "Reply to Messages", href: "/mentor/messages" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckSquare className="h-4 w-4 text-[#EF863E]" />
                  <span>My Assigned Cohorts</span>
                </CardTitle>
                <Link
                  href="/mentor/programs"
                  className="text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
                >
                  View All
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {cohortStats.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No cohorts assigned yet.
                  </p>
                ) : (
                  cohortStats.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/60 p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#14265B] dark:text-slate-100">
                          {c.name}
                        </p>
                        <p className="text-[#64748B] dark:text-slate-400">
                          {c.learners} learners · {c.sessionsCount} sessions
                        </p>
                      </div>
                      <Badge variant="outline" className="font-bold">
                        {c.attendanceRate}% Attendance
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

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

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="h-4 w-4 text-[#EF863E]" />
                <span>Recent Learner &amp; Coordinator Messages</span>
              </CardTitle>
              <Link
                href="/mentor/messages"
                className="text-xs font-bold text-[#14265B] hover:text-[#EF863E] dark:text-slate-200"
              >
                Open Inbox
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {recentMessages.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No messages yet. Learner questions and coordinator updates will appear here.
                </p>
              ) : (
                recentMessages.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#14265B] dark:text-slate-100 truncate">
                        {m.subject}
                      </p>
                      <p className="text-[#64748B] dark:text-slate-400 truncate">
                        {m.body}
                      </p>
                    </div>
                    <Badge variant={m.senderId === user?.id ? "info" : "orange"}>
                      {m.senderId === user?.id ? "Sent" : "Received"}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
