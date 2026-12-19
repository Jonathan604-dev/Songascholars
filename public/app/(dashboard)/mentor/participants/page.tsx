"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Mail, ShieldCheck, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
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
import { Textarea } from "@/components/ui/textarea";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { canAccessMinorSensitiveData } from "@/lib/permissions/can";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { calculateAge } from "@/lib/utils/formatters";
import type { User } from "@/types";

interface ParticipantRow {
  id: string;
  user: User;
  fullName: string;
  programName: string;
  cohortName: string;
  enrollmentStatus: string;
  attendancePct: number;
  progressPct: number;
  isMinor: boolean;
  guardianConsentReceived: boolean;
}

export default function MentorParticipantsPage() {
  const state = useDemoStore();
  const mentorUser = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, mentorUser?.id),
    [state.db, mentorUser?.id]
  );

  const [profileTarget, setProfileTarget] = React.useState<ParticipantRow | null>(
    null
  );
  const [messageTarget, setMessageTarget] = React.useState<ParticipantRow | null>(
    null
  );
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const canRevealMinor = canAccessMinorSensitiveData(mentorUser);

  const rows: ParticipantRow[] = React.useMemo(() => {
    return scope.participants.map((p) => {
      const enrollment = state.db.enrollments.find(
        (e) => e.participantId === p.id && scope.cohortIds.has(e.cohortId)
      );
      const cohort = scope.cohorts.find((c) => c.id === enrollment?.cohortId) ??
        scope.cohorts.find((c) => c.participantIds.includes(p.id));
      const activity = state.db.activities.find(
        (a) => a.id === cohort?.activityId
      );
      const program = state.db.programs.find(
        (pr) => pr.id === activity?.programId
      );

      const records = state.db.attendanceRecords.filter(
        (r) => r.participantId === p.id
      );
      const present = records.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      const attendancePct =
        records.length > 0 ? Math.round((present / records.length) * 100) : 100;

      const age = calculateAge(p.dateOfBirth);
      const isMinor = age !== null && age < 18;

      return {
        id: p.id,
        user: p,
        fullName: `${p.firstName} ${p.lastName}`,
        programName: program?.shortName ?? "Songa",
        cohortName: cohort?.name ?? "Cohort",
        enrollmentStatus: enrollment?.status ?? "active",
        attendancePct,
        progressPct: enrollment?.progressPercent ?? 0,
        isMinor,
        guardianConsentReceived: Boolean(p.guardian?.consentGiven),
      };
    });
  }, [
    scope.participants,
    scope.cohortIds,
    scope.cohorts,
    state.db.enrollments,
    state.db.activities,
    state.db.programs,
    state.db.attendanceRecords,
  ]);

  const columns: ColumnDef<ParticipantRow, unknown>[] = [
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
    { accessorKey: "programName", header: "Program" },
    { accessorKey: "cohortName", header: "Cohort" },
    {
      accessorKey: "enrollmentStatus",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.enrollmentStatus} />,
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
      id: "safeguarding",
      header: "Safeguarding",
      cell: ({ row }) =>
        row.original.isMinor ? (
          <Badge
            variant={row.original.guardianConsentReceived ? "success" : "danger"}
          >
            {row.original.guardianConsentReceived
              ? "Guardian consent: received"
              : "Guardian consent: missing"}
          </Badge>
        ) : (
          <span className="text-xs text-[#64748B]">Adult (18+)</span>
        ),
    },
  ];

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorUser || !messageTarget || !subject.trim() || !body.trim()) {
      toast.error("Subject and message are required.");
      return;
    }
    setSending(true);
    try {
      await learningService.sendMessage({
        senderId: mentorUser.id,
        recipientId: messageTarget.id,
        subject: subject.trim(),
        body: body.trim(),
      });
      toast.success(`In-app message sent to ${messageTarget.fullName}.`);
      setSubject("");
      setBody("");
      setMessageTarget(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="My Participants">
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-[10px] border border-[#EF863E]/50 bg-[#FDEEE3] px-4 py-2.5 text-xs text-[#14265B]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#D9702A]" />
            <span>
              <strong>Safeguarding data minimization:</strong> Phone numbers and
              dates of birth of minors (15–17) are hidden for mentor views and
              restricted to authorized coordinators and administrators.
            </span>
          </div>

          <DataTable
            data={rows}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search participants or cohorts..."
            rowActions={(row) => (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setProfileTarget(row)}
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  <span>Profile</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setMessageTarget(row)}
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Message</span>
                </Button>
              </div>
            )}
          />
        </div>

        {/* Participant Profile Dialog */}
        <Dialog
          open={Boolean(profileTarget)}
          onOpenChange={(open) => !open && setProfileTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span>{profileTarget?.fullName}</span>
                {profileTarget?.isMinor && <Badge variant="warning">Minor</Badge>}
              </DialogTitle>
              <DialogDescription>
                {profileTarget?.programName} · {profileTarget?.cohortName}
              </DialogDescription>
            </DialogHeader>
            {profileTarget && (
              <div className="space-y-3 text-sm text-[#1E293B]">
                <p>
                  <strong>Country:</strong> {profileTarget.user.country}
                </p>
                <p>
                  <strong>Education:</strong>{" "}
                  {profileTarget.user.educationLevel ?? "—"} (
                  {profileTarget.user.schoolOrInstitution ?? "—"})
                </p>
                <p>
                  <strong>Phone:</strong>{" "}
                  {profileTarget.isMinor && !canRevealMinor
                    ? "Protected (Minor – Coordinator/Admin access only)"
                    : profileTarget.user.phone ?? "—"}
                </p>
                <p>
                  <strong>Date of birth:</strong>{" "}
                  {profileTarget.isMinor && !canRevealMinor
                    ? "Protected (Minor – Coordinator/Admin access only)"
                    : profileTarget.user.dateOfBirth ?? "—"}
                </p>
                {profileTarget.isMinor && (
                  <p>
                    <strong>Guardian consent:</strong>{" "}
                    {profileTarget.guardianConsentReceived
                      ? "Received on file"
                      : "Missing"}
                  </p>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Message Dialog */}
        <Dialog
          open={Boolean(messageTarget)}
          onOpenChange={(open) => !open && setMessageTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Message {messageTarget?.fullName}</DialogTitle>
              <DialogDescription>
                In-app simulated mentorship message (stored locally locally).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSendMessage} className="space-y-3">
              <FormField id="mp-subj" label="Subject" required>
                <Input
                  id="mp-subj"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Check-in on weekly preparation"
                />
              </FormField>
              <FormField id="mp-body" label="Message" required>
                <Textarea
                  id="mp-body"
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setMessageTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={sending}>
                  Send Message
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
