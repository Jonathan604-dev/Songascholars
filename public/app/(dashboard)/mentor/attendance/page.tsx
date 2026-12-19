"use client";

import * as React from "react";
import { CheckCheck, Save } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/States";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { AttendanceRecord } from "@/types";

const STATUS_BUTTONS: {
  key: AttendanceRecord["status"];
  shortcut: string;
  label: string;
}[] = [
  { key: "present", shortcut: "P", label: "Present" },
  { key: "late", shortcut: "L", label: "Late" },
  { key: "absent", shortcut: "A", label: "Absent" },
  { key: "excused", shortcut: "E", label: "Excused" },
];

export default function MentorAttendancePage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [selectedSessionId, setSelectedSessionId] = React.useState(
    scope.sessions[0]?.id ?? ""
  );
  const [focusedParticipantId, setFocusedParticipantId] = React.useState<
    string | null
  >(null);
  const [draftStatuses, setDraftStatuses] = React.useState<
    Record<string, { status: AttendanceRecord["status"]; note?: string }>
  >({});
  const [saving, setSaving] = React.useState(false);

  const activeSession =
    scope.sessions.find((s) => s.id === selectedSessionId) ?? scope.sessions[0];
  const activeCohort = scope.cohorts.find(
    (c) => c.id === activeSession?.cohortId
  );

  const roster = React.useMemo(() => {
    if (!activeCohort) return [];
    const ids = new Set([
      ...activeCohort.participantIds,
      ...state.db.enrollments
        .filter((e) => e.cohortId === activeCohort.id)
        .map((e) => e.participantId),
    ]);
    return state.db.users.filter((u) => ids.has(u.id));
  }, [activeCohort, state.db.enrollments, state.db.users]);

  const getEntry = (participantId: string) => {
    if (draftStatuses[participantId]) return draftStatuses[participantId];
    const existing = state.db.attendanceRecords.find(
      (r) =>
        r.sessionId === activeSession?.id && r.participantId === participantId
    );
    return {
      status: existing?.status ?? ("present" as AttendanceRecord["status"]),
      note: existing?.note ?? "",
    };
  };

  const setStatus = React.useCallback(
    (participantId: string, status: AttendanceRecord["status"]) => {
      setDraftStatuses((prev) => ({
        ...prev,
        [participantId]: {
          status,
          note: prev[participantId]?.note ?? "",
        },
      }));
    },
    []
  );

  // Keyboard shortcuts P/A/L/E when a roster row is focused
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!focusedParticipantId) return;
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      const key = e.key.toUpperCase();
      if (key === "P") setStatus(focusedParticipantId, "present");
      else if (key === "A") setStatus(focusedParticipantId, "absent");
      else if (key === "L") setStatus(focusedParticipantId, "late");
      else if (key === "E") setStatus(focusedParticipantId, "excused");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusedParticipantId, setStatus]);

  const handleMarkAllPresent = () => {
    const next: Record<
      string,
      { status: AttendanceRecord["status"]; note?: string }
    > = {};
    roster.forEach((p) => {
      next[p.id] = { status: "present", note: getEntry(p.id).note };
    });
    setDraftStatuses(next);
    toast.info("Marked all roster participants present (save to apply).");
  };

  const handleSave = async () => {
    if (!user || !activeSession) return;
    setSaving(true);
    try {
      const entries = roster.map((p) => {
        const entry = getEntry(p.id);
        return {
          participantId: p.id,
          status: entry.status,
          note: entry.note?.trim() || undefined,
        };
      });
      await learningService.saveAttendanceBatch(
        activeSession.id,
        entries,
        user.id
      );
      setDraftStatuses({});
      toast.success("Attendance saved and reflected in participant views.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Attendance">
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <CardTitle>Session Roster Attendance</CardTitle>
                <p className="text-xs text-[#64748B]">
                  Click a participant row and press{" "}
                  <kbd className="rounded bg-[#F5F6FA] px-1.5 py-0.5 font-bold text-[#14265B]">
                    P
                  </kbd>{" "}
                  /{" "}
                  <kbd className="rounded bg-[#F5F6FA] px-1.5 py-0.5 font-bold text-[#14265B]">
                    L
                  </kbd>{" "}
                  /{" "}
                  <kbd className="rounded bg-[#F5F6FA] px-1.5 py-0.5 font-bold text-[#14265B]">
                    A
                  </kbd>{" "}
                  /{" "}
                  <kbd className="rounded bg-[#F5F6FA] px-1.5 py-0.5 font-bold text-[#14265B]">
                    E
                  </kbd>{" "}
                  for quick keyboard entry.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton size="sm" onClick={handleMarkAllPresent}>
                  <CheckCheck className="h-4 w-4" />
                  <span>Mark all present</span>
                </SecondaryButton>
                <PrimaryButton
                  size="sm"
                  loading={saving}
                  onClick={() => void handleSave()}
                >
                  <Save className="h-4 w-4" />
                  <span>Save Attendance</span>
                </PrimaryButton>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="max-w-md space-y-1.5">
                <label
                  htmlFor="att-session"
                  className="text-xs font-bold text-[#14265B]"
                >
                  Select training session
                </label>
                <Select
                  value={activeSession?.id ?? ""}
                  onValueChange={(v) => {
                    setSelectedSessionId(v);
                    setDraftStatuses({});
                  }}
                >
                  <SelectTrigger id="att-session">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scope.sessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {formatDate(s.date)} · {s.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {roster.length === 0 ? (
                <EmptyState
                  title="No participants in this cohort roster"
                  description="Enroll participants into this cohort to record attendance."
                />
              ) : (
                <div className="space-y-2.5">
                  {roster.map((participant) => {
                    const entry = getEntry(participant.id);
                    const isFocused = focusedParticipantId === participant.id;
                    return (
                      <div
                        key={participant.id}
                        tabIndex={0}
                        onFocus={() => setFocusedParticipantId(participant.id)}
                        onClick={() => setFocusedParticipantId(participant.id)}
                        className={cn(
                          "flex flex-col gap-3 rounded-[10px] border p-3.5 transition-colors lg:flex-row lg:items-center lg:justify-between",
                          isFocused
                            ? "border-[#EF863E] bg-[#FDEEE3]/35"
                            : "border-[#E5E7EB] bg-white"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-[#14265B]">
                            {participant.firstName} {participant.lastName}
                          </span>
                          <StatusBadge status={entry.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {STATUS_BUTTONS.map((btn) => (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => setStatus(participant.id, btn.key)}
                              className={cn(
                                "rounded-[8px] border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                                entry.status === btn.key
                                  ? "border-[#14265B] bg-[#14265B] text-white"
                                  : "border-[#E5E7EB] bg-[#F5F6FA] text-[#1E293B] hover:bg-[#E6EAF4]"
                              )}
                            >
                              {btn.label} ({btn.shortcut})
                            </button>
                          ))}
                          <Input
                            value={entry.note ?? ""}
                            onChange={(e) =>
                              setDraftStatuses((prev) => ({
                                ...prev,
                                [participant.id]: {
                                  status: entry.status,
                                  note: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional note..."
                            aria-label={`Attendance note for ${participant.firstName}`}
                            className="h-8 w-44 text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
