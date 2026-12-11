"use client";

import * as React from "react";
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
import { ProgressRing, StatCardRow } from "@/components/dashboard/DashboardWidgets";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function ParticipantProgressPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const gradedSubmissions = React.useMemo(
    () =>
      scope.assignments
        .map((asg) => {
          const sub = state.db.submissions.find(
            (s) => s.assignmentId === asg.id && s.participantId === user?.id
          );
          return sub?.status === "graded"
            ? {
                title: asg.title.slice(0, 20),
                score: sub.score ?? 0,
                maxScore: asg.maxScore ?? 100,
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [scope.assignments, state.db.submissions, user?.id]
  );

  const attendanceBreakdown = React.useMemo(() => {
    const counts = { present: 0, late: 0, absent: 0, excused: 0 };
    scope.attendance.forEach((r) => {
      counts[r.status]++;
    });
    return counts;
  }, [scope.attendance]);

  const completedMaterials = scope.materials.filter((m) =>
    m.completedByParticipantIds?.includes(user?.id ?? "")
  ).length;

  const avgEnrollmentProgress =
    scope.enrollments.length > 0
      ? Math.round(
          scope.enrollments.reduce((s, e) => s + e.progressPercent, 0) /
            scope.enrollments.length
        )
      : 0;

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="My Progress">
        <div className="space-y-6">
          <StatCardRow>
            <StatCard label="Overall Progress" value={`${avgEnrollmentProgress}%`} />
            <StatCard label="Attendance Rate" value={`${scope.attendanceRate}%`} />
            <StatCard
              label="Resources Completed"
              value={`${completedMaterials}/${scope.materials.length}`}
            />
            <StatCard
              label="Graded Tasks"
              value={gradedSubmissions.length}
            />
          </StatCardRow>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ChartCard
                title="Graded Assignment Scores"
                description="Scores recorded by your assigned mentor/trainer."
                isEmpty={gradedSubmissions.length === 0}
                emptyMessage="No graded assignment scores recorded yet."
              >
                <BarChart data={gradedSubmissions}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="title" stroke="#64748B" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#64748B" fontSize={12} />
                  <ChartTooltip />
                  <Bar dataKey="score" fill="#14265B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ChartCard>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Attendance Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-5">
                <ProgressRing
                  value={scope.attendanceRate}
                  label="Present + Late"
                  size={112}
                />
                <div className="grid w-full grid-cols-2 gap-2 text-xs">
                  <div className="rounded-[8px] bg-[#DCFCE7] p-2.5 text-[#15803D]">
                    Present: <strong className="tabular-nums">{attendanceBreakdown.present}</strong>
                  </div>
                  <div className="rounded-[8px] bg-[#FEF3C7] p-2.5 text-[#B45309]">
                    Late: <strong className="tabular-nums">{attendanceBreakdown.late}</strong>
                  </div>
                  <div className="rounded-[8px] bg-[#FEE2E2] p-2.5 text-[#B91C1C]">
                    Absent: <strong className="tabular-nums">{attendanceBreakdown.absent}</strong>
                  </div>
                  <div className="rounded-[8px] bg-[#DBEAFE] p-2.5 text-[#1D4ED8]">
                    Excused: <strong className="tabular-nums">{attendanceBreakdown.excused}</strong>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Mentor Rubric Assessments (Demo)</CardTitle>
            </CardHeader>
            <CardContent>
              {scope.assessments.length === 0 ? (
                <EmptyState
                  title="No rubric assessments recorded yet"
                  description="Evaluations completed by your mentor will appear here."
                />
              ) : (
                <div className="space-y-4">
                  {scope.assessments.map((asm) => (
                    <div
                      key={asm.id}
                      className="rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 space-y-3"
                    >
                      <div className="flex justify-between text-xs text-[#64748B]">
                        <span className="font-bold text-[#14265B]">
                          Cohort Evaluation
                        </span>
                        <span>{formatDate(asm.date)}</span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-4 text-xs">
                        <div>
                          Communication:{" "}
                          <strong className="text-[#14265B]">
                            {asm.scores.communication}/5
                          </strong>
                        </div>
                        <div>
                          Leadership:{" "}
                          <strong className="text-[#14265B]">
                            {asm.scores.leadership}/5
                          </strong>
                        </div>
                        <div>
                          Teamwork:{" "}
                          <strong className="text-[#14265B]">
                            {asm.scores.teamwork}/5
                          </strong>
                        </div>
                        <div>
                          Preparation / Tech:{" "}
                          <strong className="text-[#14265B]">
                            {asm.scores.technicalOrPreparation}/5
                          </strong>
                        </div>
                      </div>
                      {asm.notes && (
                        <p className="text-xs text-[#1E293B]">{asm.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
