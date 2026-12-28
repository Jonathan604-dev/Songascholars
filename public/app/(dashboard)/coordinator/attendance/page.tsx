"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardEdit,
  Clock,
  FileDown,
  Radio,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { downloadAttendancePdf } from "@/lib/utils/pdf-export";
import { runSoon } from "@/lib/utils/run-soon";

type AttendanceStatus = "present" | "late" | "excused" | "absent";

interface CoordAttendanceRow {
  id: string;
  participant: string;
  sessionTitle: string;
  cohortName: string;
  cohortId: string;
  date: string;
  status: string;
  note?: string;
}

function AttendanceSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="space-y-3 pt-5">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function CoordinatorAttendancePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);
  const [cohortFilter, setCohortFilter] = React.useState<string[]>([]);

  // Record Attendance modal state
  const [markOpen, setMarkOpen] = React.useState(false);
  const [selectedSessionId, setSelectedSessionId] = React.useState("");
  const [draftStatus, setDraftStatus] = React.useState<
    Record<string, AttendanceStatus>
  >({});
  const [draftNotes, setDraftNotes] = React.useState<Record<string, string>>({});
  const [savingAttendance, setSavingAttendance] = React.useState(false);

  const userId = user?.id;
  const syncWorkspace = React.useCallback(
    async (skipCache = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      if (skipCache) setRefreshing(true);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          userId,
          skipCache
        );
        if (ws) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            programs: Array.isArray(ws.programs)
              ? (ws.programs as typeof prev.programs)
              : prev.programs,
            cohorts: Array.isArray(ws.cohorts)
              ? (ws.cohorts as typeof prev.cohorts)
              : prev.cohorts,
            enrollments: Array.isArray(ws.enrollments)
              ? (ws.enrollments as typeof prev.enrollments)
              : prev.enrollments,
            trainingSessions: Array.isArray(ws.trainingSessions)
              ? (ws.trainingSessions as typeof prev.trainingSessions)
              : prev.trainingSessions,
            attendanceRecords: Array.isArray(ws.attendanceRecords)
              ? (ws.attendanceRecords as typeof prev.attendanceRecords)
              : prev.attendanceRecords,
            users: Array.isArray(ws.users)
              ? (ws.users as typeof prev.users)
              : prev.users,
          }));
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error ? err.message : "Failed to refresh attendance."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    void syncWorkspace(true);
  }), [syncWorkspace]);

  React.useEffect(() => {
    const unsubscribe = subscribeCacheInvalidation((payload) => {
      if (
        payload.entity === "learning" ||
        payload.entity === "programs" ||
        payload.entity === "cohorts"
      ) {
        void syncWorkspace(true);
      }
    });
    return unsubscribe;
  }, [syncWorkspace]);

  const sessionMap = React.useMemo(
    () => new Map(scope.sessions.map((s) => [s.id, s])),
    [scope.sessions]
  );

  const userMap = React.useMemo(
    () => new Map(state.db.users.map((u) => [u.id, u])),
    [state.db.users]
  );

  const rows: CoordAttendanceRow[] = React.useMemo(() => {
    return state.db.attendanceRecords
      .filter((r) => sessionMap.has(r.sessionId))
      .map((r) => {
        const ses = sessionMap.get(r.sessionId)!;
        const cohort = scope.cohorts.find((c) => c.id === ses.cohortId);
        const participant = userMap.get(r.participantId);
        return {
          id: r.id,
          participant: participant
            ? `${participant.firstName} ${participant.lastName}`
            : r.participantId,
          sessionTitle: ses.title,
          cohortName: cohort?.name ?? "Cohort",
          cohortId: ses.cohortId,
          date: ses.date,
          status: r.status,
          note: r.note,
        };
      })
      .filter(
        (r) => cohortFilter.length === 0 || cohortFilter.includes(r.cohortId)
      );
  }, [state.db.attendanceRecords, userMap, sessionMap, scope.cohorts, cohortFilter]);

  const counts = React.useMemo(() => {
    const total = rows.length;
    const present = rows.filter((r) => r.status === "present").length;
    const late = rows.filter((r) => r.status === "late").length;
    const excused = rows.filter((r) => r.status === "excused").length;
    const absent = rows.filter((r) => r.status === "absent").length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, excused, absent, rate };
  }, [rows]);

  // Enrolled participants for the currently selected session in the Mark Attendance modal
  const selectedSession = selectedSessionId
    ? sessionMap.get(selectedSessionId) ?? null
    : null;

  const sessionParticipants = React.useMemo(() => {
    if (!selectedSession) return [];
    const enrolledIds = state.db.enrollments
      .filter((e) => e.cohortId === selectedSession.cohortId)
      .map((e) => e.participantId);
    const uniqueIds = Array.from(new Set(enrolledIds));
    return uniqueIds.map((pid) => {
      const u = userMap.get(pid);
      return {
        id: pid,
        name: u ? `${u.firstName} ${u.lastName}` : pid,
        email: u?.email ?? "",
      };
    });
  }, [selectedSession, state.db.enrollments, userMap]);

  const hydrateSessionDraft = React.useCallback(
    (sessionId: string) => {
      setSelectedSessionId(sessionId);
      const ses = sessionMap.get(sessionId);
      if (!ses) {
        setDraftStatus({});
        setDraftNotes({});
        return;
      }
      const existingByParticipant = new Map(
        state.db.attendanceRecords
          .filter((r) => r.sessionId === sessionId)
          .map((r) => [r.participantId, r])
      );
      const enrolledIds = state.db.enrollments
        .filter((e) => e.cohortId === ses.cohortId)
        .map((e) => e.participantId);

      const nextStatus: Record<string, AttendanceStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const pid of enrolledIds) {
        const rec = existingByParticipant.get(pid);
        nextStatus[pid] = (rec?.status as AttendanceStatus) ?? "present";
        nextNotes[pid] = rec?.note ?? "";
      }
      setDraftStatus(nextStatus);
      setDraftNotes(nextNotes);
    },
    [sessionMap, state.db.attendanceRecords, state.db.enrollments]
  );

  const openMarkModal = () => {
    const firstSession = scope.sessions[0]?.id ?? "";
    hydrateSessionDraft(firstSession);
    setMarkOpen(true);
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId || sessionParticipants.length === 0) {
      toast.error("Select a session with enrolled participants.");
      return;
    }
    setSavingAttendance(true);
    try {
      const records = sessionParticipants.map((p) => {
        const trimmedNote = (draftNotes[p.id] ?? "").trim();
        return {
          participantId: p.id,
          status: draftStatus[p.id] ?? "present",
          ...(trimmedNote ? { note: trimmedNote } : {}),
        };
      });
      await liveCoordinatorApi.upsertBatchAttendance(selectedSessionId, records);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);
      toast.success("Attendance saved.");
      setMarkOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save attendance."
      );
    } finally {
      setSavingAttendance(false);
    }
  };

  const columns: ColumnDef<CoordAttendanceRow, unknown>[] = [
    { accessorKey: "participant", header: "Participant" },
    { accessorKey: "cohortName", header: "Cohort" },
    { accessorKey: "sessionTitle", header: "Session" },
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) => formatDate(row.original.date),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
  ];

  const handleDownloadPdf = () => {
    const programName =
      scope.programs.map((p) => p.name).join(", ") || "Songa Program";
    const coordinatorName = user
      ? `${user.firstName} ${user.lastName}`
      : "Program Coordinator";
    const filterLabel =
      cohortFilter.length > 0
        ? scope.cohorts
            .filter((c) => cohortFilter.includes(c.id))
            .map((c) => c.name)
            .join(", ")
        : "All Assigned Cohorts";

    downloadAttendancePdf({
      programName,
      coordinatorName,
      filterLabel,
      rows: rows.map((r) => ({
        participant: r.participant,
        cohortName: r.cohortName,
        sessionTitle: r.sessionTitle,
        date: formatDate(r.date),
        status: r.status,
      })),
    });
    toast.success(`Attendance PDF downloaded for ${programName}.`);
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Cohort Attendance">
        {loading && rows.length === 0 ? (
          <AttendanceSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Header Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <SecondaryButton
                type="button"
                size="sm"
                onClick={openMarkModal}
                disabled={scope.sessions.length === 0}
              >
                <ClipboardEdit className="h-4 w-4" />
                <span>Record Attendance</span>
              </SecondaryButton>
              <PrimaryButton
                type="button"
                size="sm"
                onClick={handleDownloadPdf}
                className="gap-1.5"
              >
                <FileDown className="h-4 w-4" />
                <span>Download PDF</span>
              </PrimaryButton>
            </div>

            {/* Live Counting Number Summary Cards */}
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Total Records
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {counts.total}
                    </p>
                    <p className="text-xs text-[#64748B]">{counts.rate}% rate</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <ClipboardCheck className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Present
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {counts.present}
                    </p>
                    <p className="text-xs text-[#64748B]">On time</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Late
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#C26227]">
                      {counts.late}
                    </p>
                    <p className="text-xs text-[#64748B]">Arrived late</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Clock className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Excused
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {counts.excused}
                    </p>
                    <p className="text-xs text-[#64748B]">Approved leave</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#B91C1C]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
                      Absent
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
                      {counts.absent}
                    </p>
                    <p className="text-xs text-[#64748B]">Missed session</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FEF2F2] text-[#B91C1C]">
                    <XCircle className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            <DataTable
              data={rows}
              columns={columns}
              compact={state.compactTables}
              searchPlaceholder="Search participant or session..."
              toolbarExtra={
                <FilterDropdown
                  label="Cohort"
                  options={scope.cohorts.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  selected={cohortFilter}
                  onChange={setCohortFilter}
                />
              }
              csvExport={{
                moduleName: "coordinator-attendance",
                columns: [
                  { header: "Participant", accessor: (r) => r.participant },
                  { header: "Cohort", accessor: (r) => r.cohortName },
                  { header: "Session", accessor: (r) => r.sessionTitle },
                  { header: "Date", accessor: (r) => r.date },
                  { header: "Status", accessor: (r) => r.status },
                ],
              }}
            />
          </div>
        )}

        {/* Record / Update Session Attendance Dialog */}
        <Dialog open={markOpen} onOpenChange={setMarkOpen}>
          <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Record Session Attendance</DialogTitle>
              <DialogDescription>
                Select a training session and mark attendance for each enrolled
                participant. Progress is recalculated automatically.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveAttendance} className="space-y-4">
              <FormField id="att-session" label="Training Session" required>
                <Select
                  value={selectedSessionId}
                  onValueChange={hydrateSessionDraft}
                >
                  <SelectTrigger id="att-session">
                    <SelectValue placeholder="Choose a session" />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.sessions.map((s) => {
                      const c = scope.cohorts.find((x) => x.id === s.cohortId);
                      return (
                        <SelectItem key={s.id} value={s.id}>
                          {s.title} ({formatDate(s.date)}
                          {c ? ` · ${c.name}` : ""})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </FormField>

              {sessionParticipants.length === 0 ? (
                <p className="rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-center text-sm text-[#64748B]">
                  No participants are enrolled in this session&apos;s cohort yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E5E7EB] rounded-[8px] border border-[#E5E7EB]">
                  {sessionParticipants.map((p) => (
                    <div
                      key={p.id}
                      className="grid items-center gap-3 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <p className="text-sm font-semibold text-[#14265B]">
                          {p.name}
                        </p>
                        {p.email && (
                          <p className="text-xs text-[#64748B]">{p.email}</p>
                        )}
                      </div>
                      <div className="sm:col-span-3">
                        <Select
                          value={draftStatus[p.id] ?? "present"}
                          onValueChange={(val) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [p.id]: val as AttendanceStatus,
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="present">Present</SelectItem>
                            <SelectItem value="late">Late</SelectItem>
                            <SelectItem value="excused">Excused</SelectItem>
                            <SelectItem value="absent">Absent</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-4">
                        <Input
                          value={draftNotes[p.id] ?? ""}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional note..."
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setMarkOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  size="sm"
                  loading={savingAttendance}
                  disabled={sessionParticipants.length === 0}
                >
                  Save Attendance
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
