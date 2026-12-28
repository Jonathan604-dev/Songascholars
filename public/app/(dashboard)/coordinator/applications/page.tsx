"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  GraduationCap,
  Radio,
  RefreshCw,
  WifiOff,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveApplicationsApi, liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { usePermission } from "@/lib/permissions/use-permission";
import { calculateAge, formatDate } from "@/lib/utils/formatters";
import type { Application } from "@/types";
import { runSoon } from "@/lib/utils/run-soon";

const DECIDABLE_STATUSES = new Set([
  "submitted",
  "under_review",
  "information_required",
  "waitlisted",
]);

function ApplicationsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading applications">
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-12" />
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

export default function CoordinatorApplicationsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { can } = usePermission();
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);

  const [isLoading, setIsLoading] = React.useState(scope.programs.length === 0);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [socketConnected, setSocketConnected] = React.useState(false);

  const [statusFilters, setStatusFilters] = React.useState<string[]>([]);
  const [oppFilters, setOppFilters] = React.useState<string[]>([]);
  const [ageGroupFilters, setAgeGroupFilters] = React.useState<string[]>([]);
  const [fromDate, setFromDate] = React.useState("");

  // Decision modal state
  const [decisionTarget, setDecisionTarget] = React.useState<{
    application: Application;
    applicantName: string;
    decision: "accepted" | "rejected";
  } | null>(null);
  const [decisionNote, setDecisionNote] = React.useState("");
  const [submittingDecision, setSubmittingDecision] = React.useState(false);

  const userId = user?.id;
  const syncApplications = React.useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean }) => {
      if (!userId) {
        setIsLoading(false);
        return;
      }
      if (!opts?.silent) setIsRefreshing(true);
      setError(null);
      try {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(
          userId,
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
              opportunities: Array.isArray(ws.opportunities)
                ? (ws.opportunities as typeof prev.opportunities)
                : prev.opportunities,
              applications: Array.isArray(ws.applications)
                ? (ws.applications as typeof prev.applications)
                : prev.applications,
            };
          });
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the applications."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId]
  );

  React.useEffect(() => runSoon(() => {
    void syncApplications({ forceFresh: false, silent: true });
  }), [syncApplications]);

  React.useEffect(() => {
    if (!user?.id) return;
    const socket = connectRealtimeSocket();
    const cancelFirst = runSoon(() => setSocketConnected(socket.connected));

    const onConnect = () => {
      setSocketConnected(true);
      void syncApplications({ forceFresh: true, silent: true });
    };
    const onDisconnect = () => setSocketConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((event) => {
      if (event.entity === "applications" || event.entity === "programs") {
        void syncApplications({ forceFresh: true, silent: true });
      }
    });

    return () => {
      cancelFirst();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, syncApplications]);

  const getApplicantName = React.useCallback(
    (app: Application) => {
      const u = state.db.users.find((x) => x.id === app.applicantId);
      const first = app.personal?.firstName || u?.firstName || "";
      const last = app.personal?.lastName || u?.lastName || "";
      return `${first} ${last}`.trim() || u?.email || "Applicant";
    },
    [state.db.users]
  );

  const getApplicantEmail = React.useCallback(
    (app: Application) => {
      const u = state.db.users.find((x) => x.id === app.applicantId);
      return app.personal?.email || u?.email || "";
    },
    [state.db.users]
  );

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setSubmittingDecision(true);
    try {
      await liveApplicationsApi.decide(
        decisionTarget.application.id,
        decisionTarget.decision,
        decisionNote.trim() || undefined
      );
      await invalidateEntityCache("applications");
      await invalidateEntityCache("programs");
      await syncApplications({ forceFresh: true, silent: true });
      toast.success(
        `${decisionTarget.applicantName} marked as ${decisionTarget.decision}.`
      );
      setDecisionTarget(null);
      setDecisionNote("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not record application decision."
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const counts = React.useMemo(() => {
    const all = scope.applications;
    return {
      total: all.length,
      pending: all.filter(
        (a) =>
          a.status === "submitted" ||
          a.status === "under_review" ||
          a.status === "information_required"
      ).length,
      accepted: all.filter((a) => a.status === "accepted").length,
      enrolled: all.filter((a) => a.status === "enrolled").length,
      rejected: all.filter((a) => a.status === "rejected").length,
    };
  }, [scope.applications]);

  const filtered = React.useMemo(() => {
    return scope.applications
      .filter((app) => {
        if (statusFilters.length > 0 && !statusFilters.includes(app.status)) {
          return false;
        }
        if (oppFilters.length > 0 && !oppFilters.includes(app.opportunityId)) {
          return false;
        }
        if (ageGroupFilters.length > 0) {
          const u = state.db.users.find((x) => x.id === app.applicantId);
          const dob = app.personal?.dateOfBirth || u?.dateOfBirth || "";
          const age = calculateAge(dob);
          const group = age !== null && age < 18 ? "minor" : "adult";
          if (!ageGroupFilters.includes(group)) return false;
        }
        if (fromDate && app.updatedAt.slice(0, 10) < fromDate) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [
    scope.applications,
    state.db.users,
    statusFilters,
    oppFilters,
    ageGroupFilters,
    fromDate,
  ]);

  const columns: ColumnDef<Application, unknown>[] = [
    {
      accessorKey: "reference",
      header: "Reference",
      cell: ({ row }) => (
        <Link
          href={`${portalBase}/applications/${row.original.id}`}
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          {row.original.reference}
        </Link>
      ),
    },
    {
      id: "applicant",
      header: "Applicant",
      accessorFn: (row) => getApplicantName(row),
      cell: ({ row }) => {
        const u = state.db.users.find((x) => x.id === row.original.applicantId);
        const fullName = getApplicantName(row.original);
        const email = getApplicantEmail(row.original);
        const dob = row.original.personal?.dateOfBirth || u?.dateOfBirth || "";
        const age = calculateAge(dob);
        const isMinor = age !== null && age < 18;
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[#14265B]">{fullName}</span>
              {isMinor && (
                <Badge variant="warning" className="text-[10px]">
                  Minor
                </Badge>
              )}
            </div>
            {email && <p className="text-[11px] text-[#64748B]">{email}</p>}
          </div>
        );
      },
    },
    {
      id: "opportunity",
      header: "Course / Opportunity",
      accessorFn: (row) =>
        scope.opportunities.find((o) => o.id === row.opportunityId)?.title ?? "—",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
    {
      id: "actions",
      header: "Decision & Actions",
      cell: ({ row }) => {
        const app = row.original;
        const isOpen = DECIDABLE_STATUSES.has(app.status);
        const canDecide =
          isOpen && can("applications:approve", { programId: app.programId });
        const name = getApplicantName(app);

        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {canDecide && (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setDecisionNote("");
                    setDecisionTarget({
                      application: app,
                      applicantName: name,
                      decision: "accepted",
                    });
                  }}
                  className="h-7 bg-[#047857] text-white hover:bg-[#065F46] px-2.5 text-xs gap-1"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Accept</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setDecisionNote("");
                    setDecisionTarget({
                      application: app,
                      applicantName: name,
                      decision: "rejected",
                    });
                  }}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Reject</span>
                </Button>
              </>
            )}
            <Button type="button" size="sm" variant="outline" asChild className="h-7 px-2.5 text-xs gap-1">
              <Link href={`${portalBase}/applications/${app.id}`}>
                <Eye className="h-3.5 w-3.5" />
                <span>{isOpen && !canDecide ? "Review & recommend" : "Review"}</span>
              </Link>
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Applications">
        {isLoading && scope.programs.length === 0 ? (
          <ApplicationsSkeleton />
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
                  onClick={() => void syncApplications({ forceFresh: true })}
                >
                  Retry
                </Button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#64748B]">
                Review all applicants and move their applications forward.
              </p>
            </div>

            {/* Real Counting-Number KPI Strip */}
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Applicants
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {counts.total}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <FileCheck className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Pending Review
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#C26227]">
                      {counts.pending}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Clock className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Accepted
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {counts.accepted}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Enrolled
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {counts.enrolled}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#B91C1C]">
                <CardContent className="p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Rejected
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
                      {counts.rejected}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FEF2F2] text-[#B91C1C]">
                    <XCircle className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Applications Table */}
            <DataTable
              data={filtered}
              columns={columns}
              compact={state.compactTables}
              searchPlaceholder="Search by reference or applicant name..."
              toolbarExtra={
                <div className="flex flex-wrap items-center gap-2">
                  <FilterDropdown
                    label="Status"
                    options={[
                      { value: "submitted", label: "Submitted" },
                      { value: "under_review", label: "Under Review" },
                      { value: "information_required", label: "Info Required" },
                      { value: "accepted", label: "Accepted" },
                      { value: "waitlisted", label: "Waitlisted" },
                      { value: "enrolled", label: "Enrolled" },
                      { value: "rejected", label: "Rejected" },
                    ]}
                    selected={statusFilters}
                    onChange={setStatusFilters}
                  />
                  <FilterDropdown
                    label="Opportunity"
                    options={scope.opportunities.map((o) => ({
                      value: o.id,
                      label: o.title,
                    }))}
                    selected={oppFilters}
                    onChange={setOppFilters}
                  />
                  <FilterDropdown
                    label="Age group"
                    options={[
                      { value: "minor", label: "Minor (15–17)" },
                      { value: "adult", label: "Adult (18–35)" },
                    ]}
                    selected={ageGroupFilters}
                    onChange={setAgeGroupFilters}
                  />
                  <Input
                    type="date"
                    aria-label="Filter from date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="h-9 w-[150px] text-xs"
                  />
                  {(statusFilters.length > 0 ||
                    oppFilters.length > 0 ||
                    ageGroupFilters.length > 0 ||
                    fromDate) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setStatusFilters([]);
                        setOppFilters([]);
                        setAgeGroupFilters([]);
                        setFromDate("");
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              }
              csvExport={{
                moduleName: "coordinator-applications",
                columns: [
                  { header: "Reference", accessor: (r) => r.reference },
                  { header: "Applicant", accessor: (r) => getApplicantName(r) },
                  { header: "Email", accessor: (r) => getApplicantEmail(r) },
                  { header: "Status", accessor: (r) => r.status },
                  { header: "Updated", accessor: (r) => r.updatedAt },
                ],
              }}
            />
          </div>
        )}

        {/* Accept / Reject Confirmation Modal */}
        <Dialog
          open={Boolean(decisionTarget)}
          onOpenChange={(open) => !open && setDecisionTarget(null)}
        >
          <DialogContent className="sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                {decisionTarget?.decision === "accepted"
                  ? `Accept ${decisionTarget.applicantName}?`
                  : `Reject ${decisionTarget?.applicantName}?`}
              </DialogTitle>
              <DialogDescription>
                This updates application{" "}
                <strong>{decisionTarget?.application.reference}</strong> and
                notifies the applicant.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleConfirmDecision} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="decision-note">
                  Decision Note / Message to Applicant (optional)
                </Label>
                <Textarea
                  id="decision-note"
                  rows={3}
                  placeholder={
                    decisionTarget?.decision === "accepted"
                      ? "Congratulations! You have been accepted..."
                      : "Thank you for applying. Here is feedback for next intake..."
                  }
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDecisionTarget(null)}
                >
                  Cancel
                </Button>
                {decisionTarget?.decision === "rejected" ? (
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={submittingDecision}
                  >
                    {submittingDecision ? "Saving..." : "Confirm Rejection"}
                  </Button>
                ) : (
                  <PrimaryButton type="submit" loading={submittingDecision}>
                    Confirm Acceptance
                  </PrimaryButton>
                )}
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
