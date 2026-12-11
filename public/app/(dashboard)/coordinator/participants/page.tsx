"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { DataTable } from "@/components/shared/DataTable";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { auditService, operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge } from "@/lib/utils/formatters";
import type { Enrollment, User } from "@/types";

interface CoordParticipantRow {
  id: string;
  user: User;
  fullName: string;
  cohortName: string;
  enrollment?: Enrollment;
  attendancePct: number;
  progressPct: number;
  isMinor: boolean;
  guardianConsentReceived: boolean;
}

export default function CoordinatorParticipantsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, actor?.id),
    [state.db, actor?.id]
  );

  const [revealedIds, setRevealedIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const [editTarget, setEditTarget] = React.useState<CoordParticipantRow | null>(
    null
  );
  const [editStatus, setEditStatus] =
    React.useState<Enrollment["status"]>("active");
  const [editProgress, setEditProgress] = React.useState(0);

  const [enrollOpen, setEnrollOpen] = React.useState(false);
  const [acceptedAppId, setAcceptedAppId] = React.useState("");
  const [targetCohortId, setTargetCohortId] = React.useState(
    scope.cohorts[0]?.id ?? ""
  );
  const [confirmEnrollOpen, setConfirmEnrollOpen] = React.useState(false);

  const acceptedApps = scope.applications.filter(
    (a) => a.status === "accepted"
  );

  const rows: CoordParticipantRow[] = React.useMemo(() => {
    return scope.participants.map((u) => {
      const enrollment = scope.enrollments.find(
        (e) => e.participantId === u.id
      );
      const cohort =
        scope.cohorts.find((c) => c.id === enrollment?.cohortId) ??
        scope.cohorts.find((c) => c.participantIds.includes(u.id));
      const records = state.db.attendanceRecords.filter(
        (r) => r.participantId === u.id
      );
      const present = records.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const attendancePct =
        records.length > 0 ? Math.round((present / records.length) * 100) : 100;
      const age = calculateAge(u.dateOfBirth);
      const isMinor = age !== null && age < 18;

      return {
        id: u.id,
        user: u,
        fullName: `${u.firstName} ${u.lastName}`,
        cohortName: cohort?.name ?? "Cohort",
        enrollment,
        attendancePct,
        progressPct: enrollment?.progressPercent ?? 0,
        isMinor,
        guardianConsentReceived: Boolean(u.guardian?.consentGiven),
      };
    });
  }, [
    scope.participants,
    scope.enrollments,
    scope.cohorts,
    state.db.attendanceRecords,
  ]);

  const revealMinorInfo = (participantId: string, fullName: string) => {
    if (!actor) return;
    setRevealedIds((prev) => new Set(prev).add(participantId));
    auditService.log({
      userId: actor.id,
      action: "reveal_minor_data",
      module: "participants",
      description: `Revealed minor DOB & phone for ${fullName}`,
      status: "success",
    });
    toast.info("Minor contact details revealed and written to audit log.");
  };

  const columns: ColumnDef<CoordParticipantRow, unknown>[] = [
    {
      accessorKey: "fullName",
      header: "Participant",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[#14265B]">
            {row.original.fullName}
          </span>
          {row.original.isMinor && (
            <Badge variant="warning" className="text-[10px]">
              Minor
            </Badge>
          )}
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
      cell: ({ row }) => `${row.original.progressPct}%`,
    },
    {
      id: "contact",
      header: "Contact / Minor Safeguard",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.isMinor) {
          return <span className="text-xs">{r.user.phone ?? "—"}</span>;
        }
        if (revealedIds.has(r.id)) {
          return (
            <div className="text-xs">
              <p>{r.user.phone ?? "—"}</p>
              <p className="text-[#64748B]">DOB: {r.user.dateOfBirth}</p>
            </div>
          );
        }
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => revealMinorInfo(r.id, r.fullName)}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Reveal (Audited)</span>
          </Button>
        );
      },
    },
  ];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Program Participants">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Monitor participants across assigned cohorts. Revealing minor
              DOB/phone writes an audit log entry.
            </p>
            <PrimaryButton
              size="sm"
              disabled={acceptedApps.length === 0}
              onClick={() => {
                setAcceptedAppId(acceptedApps[0]?.id ?? "");
                setTargetCohortId(scope.cohorts[0]?.id ?? "");
                setEnrollOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              <span>Enroll Accepted Applicant ({acceptedApps.length})</span>
            </PrimaryButton>
          </div>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search participants or cohorts..."
            rowActions={(r) =>
              r.enrollment ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditTarget(r);
                    setEditStatus(r.enrollment!.status);
                    setEditProgress(r.enrollment!.progressPercent);
                  }}
                >
                  Update
                </Button>
              ) : null
            }
          />
        </div>

        {/* Update Enrollment */}
        <Dialog
          open={Boolean(editTarget)}
          onOpenChange={(open) => !open && setEditTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Update {editTarget?.fullName}</DialogTitle>
              <DialogDescription>{editTarget?.cohortName}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <FormField id="ce-status" label="Enrollment status">
                <Select
                  value={editStatus}
                  onValueChange={(v) =>
                    setEditStatus(v as Enrollment["status"])
                  }
                >
                  <SelectTrigger id="ce-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="withdrawn">Withdrawn</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="ce-prog" label="Progress %">
                <Input
                  id="ce-prog"
                  type="number"
                  min={0}
                  max={100}
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value) || 0)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  size="sm"
                  onClick={() => setEditTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton
                  size="sm"
                  onClick={async () => {
                    if (!actor || !editTarget?.enrollment) return;
                    await operationsService.updateEnrollment(
                      editTarget.enrollment.id,
                      { status: editStatus, progressPercent: editProgress },
                      actor.id
                    );
                    toast.success("Participant enrollment updated.");
                    setEditTarget(null);
                  }}
                >
                  Save
                </PrimaryButton>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Enroll Accepted Applicant */}
        <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Enroll Accepted Applicant</DialogTitle>
              <DialogDescription>
                Select an accepted applicant and target cohort.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <FormField id="enr-app" label="Accepted applicant">
                <Select value={acceptedAppId} onValueChange={setAcceptedAppId}>
                  <SelectTrigger id="enr-app">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {acceptedApps.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.reference} · {a.personal.firstName}{" "}
                        {a.personal.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="enr-c" label="Target cohort">
                <Select
                  value={targetCohortId}
                  onValueChange={setTargetCohortId}
                >
                  <SelectTrigger id="enr-c">
                    <SelectValue />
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
            await operationsService.enrollApplicantIntoCohort({
              applicationId: acceptedAppId,
              cohortId: targetCohortId,
              actorId: actor.id,
            });
            setEnrollOpen(false);
            toast.success("Applicant enrolled into cohort.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
