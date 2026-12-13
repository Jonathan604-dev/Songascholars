"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  GraduationCap,
  Radio,
  RefreshCw,
  Save,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  liveCoordinatorApi,
  liveLearningApi,
  type CoordinatorDashboardPayload,
  type CoordinatorParticipantsPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

type AttendanceStatus = "present" | "late" | "absent" | "excused";

export default function CoordinatorAttendancePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [participantsData, setParticipantsData] =
    React.useState<CoordinatorParticipantsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);

  // Active session attendance marking state
  const [selectedSessionId, setSelectedSessionId] = React.useState<string>("");
  const [attendanceMap, setAttendanceMap] = React.useState<
    Record<string, { status: AttendanceStatus; note: string }>
  >({});
  const [loadingSessionAtt, setLoadingSessionAtt] = React.useState(false);
  const [savingAttendance, setSavingAttendance] = React.useState(false);

  // Progress tracker search
  const [search, setSearch] = React.useState("");

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const [dash, parts] = await Promise.all([
          liveCoordinatorApi.getDashboard(
            user.id,
            Boolean(opts?.forceRefresh)
          ),
          liveCoordinatorApi.getParticipants(
            user.id,
            Boolean(opts?.forceRefresh)
          ),
        ]);
        setDashboard(dash);
        setParticipantsData(parts);
        const sessions = dash.allSessions ?? dash.upcomingSessions ?? [];
        if (sessions.length > 0) {
          setSelectedSessionId((prev) =>
            prev && sessions.some((s) => s.id === prev) ? prev : sessions[0].id
          );
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load attendance data from Neon PostgreSQL."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  React.useEffect(() => {
    void loadData({ silent: false });
  }, [loadData]);

  // Real-time Socket.IO subscription
  React.useEffect(() => {
    if (!user?.id) return;
    const socket = connectRealtimeSocket();
    setRealtimeConnected(socket.connected);

    const onConnect = () => setRealtimeConnected(true);
    const onDisconnect = () => setRealtimeConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((ev) => {
      if (ev.entity === "learning" || ev.entity === "programs") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const sessions = dashboard?.allSessions ?? dashboard?.upcomingSessions ?? [];
  const activeSession = sessions.find((s) => s.id === selectedSessionId) ?? null;
  const allLearners = participantsData?.items ?? [];

  // Learners enrolled in the active session's cohort
  const sessionRoster = React.useMemo(() => {
    if (!activeSession) return [];
    return allLearners.filter((p) =>
      p.enrollments.some((e) => e.cohortId === activeSession.cohortId)
    );
  }, [allLearners, activeSession]);

  // Fetch saved attendance records whenever selected session changes
  React.useEffect(() => {
    if (!user?.id || !selectedSessionId) {
      setAttendanceMap({});
      return;
    }
    let cancelled = false;
    setLoadingSessionAtt(true);
    liveLearningApi
      .getSessionAttendance(user.id, selectedSessionId)
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, { status: AttendanceStatus; note: string }> =
          {};
        for (const rec of res.items ?? []) {
          map[rec.participant_id] = {
            status: rec.status,
            note: rec.note ?? "",
          };
        }
        setAttendanceMap(map);
      })
      .catch(() => {
        if (!cancelled) setAttendanceMap({});
      })
      .finally(() => {
        if (!cancelled) setLoadingSessionAtt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, selectedSessionId]);

  const setLearnerStatus = (
    participantId: string,
    status: AttendanceStatus
  ) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [participantId]: {
        status,
        note: prev[participantId]?.note ?? "",
      },
    }));
  };

  const setLearnerNote = (participantId: string, note: string) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [participantId]: {
        status: prev[participantId]?.status ?? "present",
        note,
      },
    }));
  };

  const markAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const learner of sessionRoster) {
      next[learner.id] = {
        status: "present",
        note: attendanceMap[learner.id]?.note ?? "",
      };
    }
    setAttendanceMap(next);
  };

  const handleSaveBatchAttendance = async () => {
    if (!activeSession || sessionRoster.length === 0) {
      toast.error("No enrolled learners in this cohort session to mark.");
      return;
    }
    setSavingAttendance(true);
    try {
      const records = sessionRoster.map((learner) => {
        const entry = attendanceMap[learner.id];
        return {
          participantId: learner.id,
          status: entry?.status ?? "present",
          ...(entry?.note?.trim() ? { note: entry.note.trim() } : {}),
        };
      });
      await liveLearningApi.batchAttendance(activeSession.id, records);
      toast.success(
        `Saved attendance for ${records.length} learners & recalculated live progress!`
      );
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save attendance."
      );
    } finally {
      setSavingAttendance(false);
    }
  };

  const filteredLearners = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allLearners;
    return allLearners.filter((p) => {
      const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.primaryEnrollment?.cohortName ?? "").toLowerCase().includes(q)
      );
    });
  }, [allLearners, search]);

  const stats = participantsData?.stats;

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell
        role="coordinator"
        pageTitle="Attendance & Progress Tracking"
      >
        <div className="space-y-6">
          {/* Header Banner */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Attendance &amp; Learner Progress Tracker
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      realtimeConnected
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : "bg-[#FEF3C7] text-[#B45309]"
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    {realtimeConnected ? "Live Real-Time" : "Reconnecting"}
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Mark session attendance in Neon PostgreSQL — saving attendance
                  automatically recalculates each learner&apos;s live course
                  progress across cohorts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={refreshing}
                  onClick={() => void loadData({ forceRefresh: true })}
                >
                  <RefreshCw
                    className={`mr-1.5 h-3.5 w-3.5 ${
                      refreshing ? "animate-spin" : ""
                    }`}
                  />
                  Refresh
                </Button>
                <PrimaryButton size="sm" asChild>
                  <Link href="/coordinator/sessions">
                    <Calendar className="mr-1.5 h-4 w-4" />
                    Manage Sessions
                  </Link>
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B] flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-[#EF863E]" />
                Overall Attendance Rate
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {dashboard?.stats.attendanceRatePct ??
                  stats?.avgAttendancePct ??
                  0}
                %
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B] flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-[#EF863E]" />
                Avg Learner Progress
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.avgProgressPct ?? dashboard?.stats.avgProgressPct ?? 0}%
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B] flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                Training Sessions
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {sessions.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                Enrolled Participants
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {stats?.enrolledParticipants ?? 0}
              </p>
            </Card>
          </div>

          {/* Section 1: Session Roll-Call Marking */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">
                  Mark Session Attendance
                </CardTitle>
                <p className="text-xs text-[#64748B]">
                  Choose a scheduled training session to record Present, Late,
                  Absent, or Excused status for cohort participants.
                </p>
              </div>
              {sessions.length > 0 && (
                <Select
                  value={selectedSessionId}
                  onValueChange={setSelectedSessionId}
                >
                  <SelectTrigger className="w-full sm:w-[320px] bg-white text-xs">
                    <SelectValue placeholder="Select a training session" />
                  </SelectTrigger>
                  <SelectContent>
                    {sessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.title} · {formatDate(s.date)} ({s.cohortName})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {loading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : sessions.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#14265B]">
                    No training sessions scheduled yet
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Schedule a training session first to take attendance.
                  </p>
                  <PrimaryButton size="sm" asChild>
                    <Link href="/coordinator/sessions">Schedule Session</Link>
                  </PrimaryButton>
                </div>
              ) : loadingSessionAtt ? (
                <Skeleton className="h-24 w-full" />
              ) : sessionRoster.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#14265B]">
                    No participants enrolled in {activeSession?.cohortName} yet
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Enroll accepted applicants into this cohort under{" "}
                    <Link
                      href="/coordinator/applications"
                      className="font-bold text-[#14265B] underline"
                    >
                      Applications
                    </Link>{" "}
                    to track their session attendance.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[#14265B] flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                      {activeSession?.title} ·{" "}
                      {activeSession ? formatDate(activeSession.date) : ""} (
                      {sessionRoster.length} enrolled)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={markAllPresent}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-[#15803D]" />
                        Mark All Present
                      </Button>
                      <PrimaryButton
                        type="button"
                        size="sm"
                        loading={savingAttendance}
                        onClick={() => void handleSaveBatchAttendance()}
                      >
                        <Save className="mr-1.5 h-3.5 w-3.5" />
                        Save Attendance
                      </PrimaryButton>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {sessionRoster.map((learner) => {
                      const currentStatus =
                        attendanceMap[learner.id]?.status ?? "present";
                      const currentNote =
                        attendanceMap[learner.id]?.note ?? "";
                      return (
                        <div
                          key={learner.id}
                          className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-white p-3.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#14265B]">
                              {learner.firstName} {learner.lastName}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {learner.email} · Current progress:{" "}
                              <strong>{learner.progressPercent}%</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {(
                              [
                                { key: "present", label: "Present" },
                                { key: "late", label: "Late" },
                                { key: "absent", label: "Absent" },
                                { key: "excused", label: "Excused" },
                              ] as const
                            ).map((opt) => (
                              <Button
                                key={opt.key}
                                type="button"
                                size="sm"
                                variant={
                                  currentStatus === opt.key
                                    ? "default"
                                    : "outline"
                                }
                                className={
                                  currentStatus === opt.key
                                    ? opt.key === "present"
                                      ? "bg-[#15803D] text-white hover:bg-[#166534]"
                                      : opt.key === "absent"
                                        ? "bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                                        : "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                                    : ""
                                }
                                onClick={() =>
                                  setLearnerStatus(learner.id, opt.key)
                                }
                              >
                                {opt.label}
                              </Button>
                            ))}
                            <Input
                              value={currentNote}
                              onChange={(e) =>
                                setLearnerNote(learner.id, e.target.value)
                              }
                              placeholder="Optional note..."
                              className="h-8 w-44 text-xs"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Section 2: All Applicants & Participants Progress Tracker */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">
                  All Learners Attendance &amp; Progress Overview
                </CardTitle>
                <p className="text-xs text-[#64748B]">
                  Live attendance rates, course progress percentages,
                  assignments, and certificates from Neon PostgreSQL.
                </p>
              </div>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter learners..."
                className="max-w-xs bg-white"
              />
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : filteredLearners.length === 0 ? (
                <p className="text-center text-sm text-[#64748B] py-6">
                  No learners found.
                </p>
              ) : (
                filteredLearners.map((learner) => (
                  <div
                    key={learner.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#14265B]">
                          {learner.firstName} {learner.lastName}
                        </p>
                        <Badge
                          variant="outline"
                          className="capitalize text-[10px]"
                        >
                          {learner.role}
                        </Badge>
                        <StatusBadge status={learner.status} />
                      </div>
                      <p className="text-xs text-[#64748B]">
                        {learner.email}
                        {learner.primaryEnrollment
                          ? ` · Cohort: ${learner.primaryEnrollment.cohortName}`
                          : learner.latestApplication
                            ? ` · Applied: ${learner.latestApplication.opportunityTitle}`
                            : " · Registered Applicant"}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 items-center text-xs shrink-0">
                      <div className="space-y-1">
                        <div className="flex justify-between gap-2 font-semibold text-[#14265B]">
                          <span>Attendance</span>
                          <span>{learner.attendanceRatePct}%</span>
                        </div>
                        <div className="h-2 w-28 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className="h-full bg-[#15803D]"
                            style={{ width: `${learner.attendanceRatePct}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-[#64748B]">
                          {learner.attendancePresent}/{learner.attendanceTotal}{" "}
                          sessions
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between gap-2 font-semibold text-[#14265B]">
                          <span>Progress</span>
                          <span>{learner.progressPercent}%</span>
                        </div>
                        <div className="h-2 w-28 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className="h-full bg-[#EF863E]"
                            style={{ width: `${learner.progressPercent}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-[#64748B]">
                          {learner.assignmentsSubmitted} assignments
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#14265B]">
                          <Award className="h-3.5 w-3.5 text-[#EF863E]" />
                          {learner.certificatesCount} certs
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          asChild
                        >
                          <Link href="/coordinator/participants">
                            <GraduationCap className="mr-1 h-3.5 w-3.5" />
                            Manage
                          </Link>
                        </Button>
                      </div>
                    </div>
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
