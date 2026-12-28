"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  GraduationCap,
  Radio,
  RefreshCw,
  TrendingUp,
  UserPlus,
  Users,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { liveApplicationsApi, liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { auditService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge } from "@/lib/utils/formatters";
import type { Enrollment, User } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";

interface CoordParticipantRow {
  id: string;
  user: User;
  fullName: string;
  email: string;
  cohortId: string;
  cohortName: string;
  enrollment?: Enrollment;
  attendancePct: number;
  progressPct: number;
  isMinor: boolean;
  guardianConsentReceived: boolean;
}

function ParticipantsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading participants">
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-14" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-5 space-y-3">
          <Skeleton className="h-9 w-full max-w-sm" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-[8px]" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CoordinatorParticipantsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, actor?.id),
    [state.db, actor?.id]
  );

  const [isLoading, setIsLoading] = React.useState(scope.programs.length === 0);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [socketConnected, setSocketConnected] = React.useState(false);
  const [cohortFilter, setCohortFilter] = React.useState<string[]>([]);

  const [revealedIds, setRevealedIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [editTarget, setEditTarget] = React.useState<CoordParticipantRow | null>(
    null
  );
  const [editStatus, setEditStatus] =
    React.useState<Enrollment["status"]>("active");
  const [editProgress, setEditProgress] = React.useState(0);
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [enrollOpen, setEnrollOpen] = React.useState(false);
  const [acceptedAppId, setAcceptedAppId] = React.useState("");
  const [targetCohortId, setTargetCohortId] = React.useState(
    scope.cohorts[0]?.id ?? ""
  );
  const [confirmEnrollOpen, setConfirmEnrollOpen] = React.useState(false);

  const actorId = actor?.id;
  const syncParticipants = React.useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean }) => {
      if (!actorId) {
        setIsLoading(false);
        return;
      }
      if (!opts?.silent) setIsRefreshing(true);
      setError(null);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          actorId,
          Boolean(opts?.forceFresh)
        );
        if (ws) {
          useDemoStore.getState().updateDb((prev) => {
            const incomingUsers = Array.isArray(ws.users)
              ? (ws.users as typeof prev.users)
              : [];
            const mergedUsersMap = new Map(prev.users.map((u) => [u.id, u]));
            for (const u of incomingUsers) {
              mergedUsersMap.set(u.id, {
                ...(mergedUsersMap.get(u.id) ?? {}),
                ...u,
              });
            }
            return {
              ...prev,
              users: Array.from(mergedUsersMap.values()),
              programs: Array.isArray(ws.programs)
                ? (ws.programs as typeof prev.programs)
                : prev.programs,
              cohorts: Array.isArray(ws.cohorts)
                ? (ws.cohorts as typeof prev.cohorts)
                : prev.cohorts,
              applications: Array.isArray(ws.applications)
                ? (ws.applications as typeof prev.applications)
                : prev.applications,
              enrollments: Array.isArray(ws.enrollments)
                ? (ws.enrollments as typeof prev.enrollments)
                : prev.enrollments,
              attendanceRecords: Array.isArray(ws.attendanceRecords)
                ? (ws.attendanceRecords as typeof prev.attendanceRecords)
                : prev.attendanceRecords,
            };
          });
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the participants."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [actorId]
  );

  React.useEffect(() => runSoon(() => {
    void syncParticipants({ forceFresh: false, silent: true });
  }), [syncParticipants]);

  React.useEffect(() => {
    if (!actor?.id) return;
    const socket = connectRealtimeSocket();
    const cancelFirst = runSoon(() => setSocketConnected(socket.connected));

    const onConnect = () => {
      setSocketConnected(true);
      void syncParticipants({ forceFresh: true, silent: true });
    };
    const onDisconnect = () => setSocketConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((event) => {
      if (
        event.entity === "learning" ||
        event.entity === "applications" ||
        event.entity === "programs"
      ) {
        void syncParticipants({ forceFresh: true, silent: true });
      }
    });

    return () => {
      cancelFirst();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [actor?.id, syncParticipants]);

  const portalBase = getCoordinatorPortalBaseRoute(actor, state.db.programs);
  const acceptedApps = scope.applications.filter(
    (a) => a.status === "accepted"
  );

  React.useEffect(() => runSoon(() => {
    if (!acceptedAppId && acceptedApps[0]?.id) {
      setAcceptedAppId(acceptedApps[0].id);
    }
    if (!targetCohortId && scope.cohorts[0]?.id) {
      setTargetCohortId(scope.cohorts[0].id);
    }
  }), [acceptedAppId, acceptedApps, targetCohortId, scope.cohorts]);

  const rows: CoordParticipantRow[] = React.useMemo(() => {
    const sessionCohortIds = new Map(
      state.db.trainingSessions.map((s) => [s.id, s.cohortId])
    );
    // One row per cohort, so somebody in two cohorts can be followed in both
    return scope.participants
      .flatMap((u) => {
        const own = scope.enrollments.filter((e) => e.participantId === u.id);
        return (own.length > 0 ? own : [undefined]).map((enrollment) => ({ u, enrollment }));
      })
      .map(({ u, enrollment }) => {
        const cohort =
          scope.cohorts.find((c) => c.id === enrollment?.cohortId) ??
          scope.cohorts.find((c) => c.participantIds.includes(u.id));
        const records = state.db.attendanceRecords.filter(
          (r) =>
            r.participantId === u.id &&
            sessionCohortIds.get(r.sessionId) === cohort?.id
        );
        const present = records.filter(
          (r) => r.status === "present" || r.status === "late"
        ).length;
        const attendancePct =
          records.length > 0 ? Math.round((present / records.length) * 100) : 0;
        const age = calculateAge(u.dateOfBirth);
        const isMinor = age !== null && age < 18;

        return {
          id: u.id,
          user: u,
          fullName: `${u.firstName} ${u.lastName}`.trim() || u.email,
          email: u.email,
          cohortId: cohort?.id ?? "",
          cohortName: cohort?.name ?? "Cohort",
          enrollment,
          attendancePct,
          progressPct: enrollment?.progressPercent ?? 0,
          isMinor,
          guardianConsentReceived: Boolean(u.guardian?.consentGiven),
        };
      })
      .filter(
        (r) => cohortFilter.length === 0 || cohortFilter.includes(r.cohortId)
      );
  }, [
    scope.participants,
    scope.enrollments,
    scope.cohorts,
    state.db.attendanceRecords,
    state.db.trainingSessions,
    cohortFilter,
  ]);

  const stats = React.useMemo(() => {
    const total = new Set(rows.map((r) => r.id)).size;
    const active = new Set(
      rows
        .filter((r) => (r.enrollment?.status ?? "active") === "active")
        .map((r) => r.id)
    ).size;
    const completed = rows.filter((r) => r.enrollment?.status === "completed").length;
    const avgProgress =
      rows.length > 0
        ? Math.round(rows.reduce((sum, r) => sum + r.progressPct, 0) / rows.length)
        : 0;
    return { total, active, completed, avgProgress };
  }, [rows]);

  const revealMinorInfo = async (participantId: string, fullName: string) => {
    if (!actor) return;
    try {
      await auditService.recordMinorReveal({
        userId: actor.id,
        target: { participantId },
        description: `Revealed minor DOB & phone for ${fullName}`,
      });
      setRevealedIds((prev) => new Set(prev).add(participantId));
      toast.info("Details shown. This view has been recorded.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not record this access, so the details stay hidden. Please try again.");
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget?.enrollment) return;
    setSavingEdit(true);
    try {
      await liveCoordinatorApi.updateEnrollment(editTarget.enrollment.id, {
        status: editStatus,
        progressPercent: Math.max(0, Math.min(100, Number(editProgress) || 0)),
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncParticipants({ forceFresh: true, silent: true });
      toast.success(`Updated ${editTarget.fullName}.`);
      setEditTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update participant enrollment."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const getApplicantDisplayName = (appId: string) => {
    const app = acceptedApps.find((a) => a.id === appId);
    if (!app) return "";
    const u = state.db.users.find((x) => x.id === app.applicantId);
    const name = `${app.personal?.firstName || u?.firstName || ""} ${
      app.personal?.lastName || u?.lastName || ""
    }`.trim();
    return `${app.reference} · ${name || u?.email || "Applicant"}`;
  };

  const columns: ColumnDef<CoordParticipantRow, unknown>[] = [
    {
      accessorKey: "fullName",
      header: "Participant",
      cell: ({ row }) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`${portalBase}/participants/${row.original.id}`}
              className="font-bold text-[#14265B] underline-offset-2 hover:underline"
            >
              {row.original.fullName}
            </Link>
            {row.original.isMinor && (
              <Badge variant="warning" className="text-[10px]">
                Minor
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-[#64748B]">{row.original.email}</p>
        </div>
      ),
    },
    { accessorKey: "cohortName", header: "Cohort" },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={row.original.enrollment?.status ?? "active"} />
      ),
    },
    {
      accessorKey: "attendancePct",
      header: "Attendance",
      cell: ({ row }) => `${row.original.attendancePct}%`,
    },
    {
      accessorKey: "progressPct",
      header: "Progress",
      cell: ({ row }) => (
        <div className="flex items-center gap-2 min-w-[90px]">
          <div className="h-1.5 flex-1 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#EF863E]"
              style={{ width: `${row.original.progressPct}%` }}
            />
          </div>
          <span className="text-xs font-bold text-[#14265B] tabular-nums">
            {row.original.progressPct}%
          </span>
        </div>
      ),
    },
    {
      id: "safeguarding",
      header: "Contact / Safeguarding",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.isMinor) {
          return (
            <span className="text-xs text-[#64748B]">
              {r.user.phone || "No phone"}
            </span>
          );
        }
        const revealed = revealedIds.has(r.id);
        return revealed ? (
          <span className="text-xs text-[#1E293B]">
            {r.user.phone || "No phone"} · DOB {r.user.dateOfBirth ?? "not given"}
          </span>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => revealMinorInfo(r.id, r.fullName)}
            className="h-7 text-xs gap-1"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Reveal Minor Info</span>
          </Button>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!row.original.enrollment}
          onClick={() => {
            setEditTarget(row.original);
            setEditStatus(row.original.enrollment?.status ?? "active");
            setEditProgress(row.original.progressPct);
          }}
          className="h-7 text-xs"
        >
          Update Progress
        </Button>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Participants">
        {isLoading && scope.programs.length === 0 ? (
          <ParticipantsSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void syncParticipants({ forceFresh: true })}
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Top Action & Real-Time Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B]">
                Enrolled students ({acceptedApps.length}{" "}
                accepted applicant{acceptedApps.length === 1 ? "" : "s"} ready to
                enroll).
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <PrimaryButton
                  type="button"
                  size="sm"
                  disabled={acceptedApps.length === 0 || scope.cohorts.length === 0}
                  onClick={() => setEnrollOpen(true)}
                  className="gap-1.5"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Enroll Accepted Applicant ({acceptedApps.length})</span>
                </PrimaryButton>
              </div>
            </div>

            {/* Real Counting-Number KPI Strip */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Participants
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <Users className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Active Scholars
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {stats.active}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Completed
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {stats.completed}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Avg Progress
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#C26227]">
                      {stats.avgProgress}%
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <TrendingUp className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            <DataTable
              data={rows}
              columns={columns}
              compact={state.compactTables}
              searchPlaceholder="Search participant name or email..."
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
                moduleName: "coordinator-participants",
                columns: [
                  { header: "Participant", accessor: (r) => r.fullName },
                  { header: "Email", accessor: (r) => r.email },
                  { header: "Cohort", accessor: (r) => r.cohortName },
                  {
                    header: "Status",
                    accessor: (r) => r.enrollment?.status ?? "active",
                  },
                  { header: "Attendance %", accessor: (r) => r.attendancePct },
                  { header: "Progress %", accessor: (r) => r.progressPct },
                ],
              }}
            />
          </div>
        )}

        {/* Edit Enrollment Status & Progress Modal */}
        <Dialog
          open={Boolean(editTarget)}
          onOpenChange={(open) => !open && setEditTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Update {editTarget?.fullName}</DialogTitle>
              <DialogDescription>
                Saves enrollment status and progress.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <FormField id="ed-st" label="Enrollment status">
                <Select
                  value={editStatus}
                  onValueChange={(v) =>
                    setEditStatus(v as Enrollment["status"])
                  }
                >
                  <SelectTrigger id="ed-st">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="deferred">Deferred</SelectItem>
                    <SelectItem value="withdrawn">Withdrawn</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="ed-prog" label="Progress (%)">
                <Input
                  id="ed-prog"
                  type="number"
                  min={0}
                  max={100}
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value))}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton size="sm" onClick={() => setEditTarget(null)}>
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  size="sm"
                  loading={savingEdit}
                  onClick={() => void handleSaveEdit()}
                >
                  Save Changes
                </PrimaryButton>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Enroll Accepted Applicant Modal */}
        <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Enroll Accepted Applicant</DialogTitle>
              <DialogDescription>
                Promotes the accepted applicant to Participant and enrolls them
                in the selected cohort.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <FormField id="enr-app" label="Accepted applicant">
                <Select value={acceptedAppId} onValueChange={setAcceptedAppId}>
                  <SelectTrigger id="enr-app">
                    <SelectValue placeholder="Choose applicant" />
                  </SelectTrigger>
                  <SelectContent>
                    {acceptedApps.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {getApplicantDisplayName(a.id)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="enr-c" label="Target cohort">
                <Select value={targetCohortId} onValueChange={setTargetCohortId}>
                  <SelectTrigger id="enr-c">
                    <SelectValue placeholder="Choose cohort" />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton size="sm" onClick={() => setEnrollOpen(false)}>
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  size="sm"
                  onClick={() => setConfirmEnrollOpen(true)}
                >
                  Enroll
                </PrimaryButton>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={confirmEnrollOpen}
          onOpenChange={setConfirmEnrollOpen}
          title="Confirm cohort enrollment?"
          description="This upgrades the applicant role to Participant and adds them to the cohort."
          confirmLabel="Confirm Enrollment"
          onConfirm={async () => {
            if (!actor || !acceptedAppId || !targetCohortId) return;
            try {
              await liveApplicationsApi.enroll(acceptedAppId, targetCohortId);
              await invalidateEntityCache("applications");
              await invalidateEntityCache("programs");
              await syncParticipants({ forceFresh: true, silent: true });
              setEnrollOpen(false);
              toast.success("Applicant enrolled into the cohort.");
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Could not enroll applicant."
              );
            }
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
