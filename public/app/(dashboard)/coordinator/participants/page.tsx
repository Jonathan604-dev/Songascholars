"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  Eye,
  FileCheck,
  GraduationCap,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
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
import {
  liveCoordinatorApi,
  type CoordinatorParticipantItem,
  type CoordinatorParticipantsPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function formatKeyValues(obj: Record<string, unknown> | undefined): string[] {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
    .map(([k, v]) => {
      const label = k
        .replace(/([A-Z])/g, " $1")
        .replace(/_/g, " ")
        .replace(/^\w/, (c) => c.toUpperCase());
      return `${label}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`;
    });
}

export default function CoordinatorParticipantsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [payload, setPayload] =
    React.useState<CoordinatorParticipantsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [filterTab, setFilterTab] = React.useState<
    "all" | "enrolled" | "applicants" | "completed"
  >("all");

  // Inspect profile modal
  const [selected, setSelected] =
    React.useState<CoordinatorParticipantItem | null>(null);

  // Update enrollment progress/status modal
  const [editEnrollment, setEditEnrollment] = React.useState<{
    participantName: string;
    enrollmentId: string;
    cohortName: string;
    progressPercent: string;
    status: string;
  } | null>(null);
  const [savingEnrollment, setSavingEnrollment] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const res = await liveCoordinatorApi.getParticipants(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setPayload(res);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load participants & applicants from Neon PostgreSQL."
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

  React.useEffect(() => {
    if (!user?.id) return;
    const socket = connectRealtimeSocket();
    setRealtimeConnected(socket.connected);

    const onConnect = () => setRealtimeConnected(true);
    const onDisconnect = () => setRealtimeConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((ev) => {
      if (
        ev.entity === "learning" ||
        ev.entity === "applications" ||
        ev.entity === "programs" ||
        ev.entity === "users"
      ) {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const items = payload?.items ?? [];
  const stats = payload?.stats;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterTab === "enrolled" && item.enrollments.length === 0) {
        return false;
      }
      if (filterTab === "applicants" && item.enrollments.length > 0) {
        return false;
      }
      if (
        filterTab === "completed" &&
        !item.enrollments.some((e) => e.status === "completed")
      ) {
        return false;
      }
      if (!q) return true;
      const fullName = `${item.firstName} ${item.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.phone ?? "").toLowerCase().includes(q) ||
        (item.country ?? "").toLowerCase().includes(q) ||
        (item.primaryEnrollment?.cohortName ?? "").toLowerCase().includes(q) ||
        (item.latestApplication?.opportunityTitle ?? "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [items, search, filterTab]);

  const handleSaveEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEnrollment) return;
    setSavingEnrollment(true);
    try {
      await liveCoordinatorApi.updateEnrollment(editEnrollment.enrollmentId, {
        progressPercent: Math.min(
          100,
          Math.max(0, Number(editEnrollment.progressPercent) || 0)
        ),
        status: editEnrollment.status,
      });
      toast.success(
        `Updated progress for ${editEnrollment.participantName} in Neon PostgreSQL.`
      );
      setEditEnrollment(null);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update enrollment."
      );
    } finally {
      setSavingEnrollment(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Participants & Learners">
        <div className="space-y-6">
          {/* Header Banner */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Manage Participants &amp; Applicants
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
                  View every registered applicant and enrolled participant from
                  Neon PostgreSQL, inspect all required profile &amp; guardian
                  information, and manage live learning progress.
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
                  <Link href="/coordinator/applications">
                    <FileCheck className="mr-1.5 h-4 w-4" />
                    Review Applications
                  </Link>
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Learners
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.totalUsers ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Enrolled Participants
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {stats?.enrolledParticipants ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Active Applicants
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {stats?.activeApplicants ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Avg Course Progress
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.avgProgressPct ?? 0}%
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Avg Attendance
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.avgAttendancePct ?? 0}%
              </p>
            </Card>
          </div>

          {/* Search & Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, phone, country, or cohort..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All Users" },
                { key: "enrolled", label: "Enrolled Participants" },
                { key: "applicants", label: "Applicants" },
                { key: "completed", label: "Completed" },
              ].map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={filterTab === tab.key ? "default" : "outline"}
                  className={
                    filterTab === tab.key
                      ? "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                      : ""
                  }
                  onClick={() =>
                    setFilterTab(
                      tab.key as "all" | "enrolled" | "applicants" | "completed"
                    )
                  }
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Users List / Skeleton */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="p-5 space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-6 w-24 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-80" />
                  <Skeleton className="h-3 w-full max-w-md" />
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-2">
                <Users className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No participants or applicants found
                </h3>
                <p className="text-sm text-[#64748B]">
                  Newly registered applicants and enrolled cohort learners will
                  appear here in real time.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((person) => (
                <Card
                  key={person.id}
                  className="border border-[#E2E8F0] bg-white"
                >
                  <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#14265B]">
                          {person.firstName} {person.lastName}
                        </h3>
                        <Badge
                          variant="outline"
                          className="capitalize text-[11px]"
                        >
                          {person.role}
                        </Badge>
                        <StatusBadge status={person.status} />
                        {person.guardian && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3EB] px-2 py-0.5 text-[10px] font-bold text-[#D9702A]">
                            <ShieldCheck className="h-3 w-3" />
                            Minor · Guardian Verified
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
                          {person.email}
                        </span>
                        {person.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-[#EF863E]" />
                            {person.phone}
                          </span>
                        )}
                        {person.country && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                            {person.country}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          Joined {formatDate(person.createdAt)}
                        </span>
                      </div>

                      {/* Live Progress & Metrics Row */}
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                        {person.primaryEnrollment ? (
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#14265B]">
                              Cohort: {person.primaryEnrollment.cohortName}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <div className="h-2 w-24 rounded-full bg-[#E2E8F0] overflow-hidden">
                                <div
                                  className="h-full bg-[#EF863E]"
                                  style={{
                                    width: `${person.progressPercent}%`,
                                  }}
                                />
                              </div>
                              <span className="font-bold text-[#14265B]">
                                {person.progressPercent}%
                              </span>
                            </div>
                          </div>
                        ) : person.latestApplication ? (
                          <span className="inline-flex items-center gap-1.5 text-[#475569]">
                            <BookOpen className="h-3.5 w-3.5 text-[#EF863E]" />
                            Latest Application:{" "}
                            <strong className="text-[#14265B]">
                              {person.latestApplication.opportunityTitle}
                            </strong>{" "}
                            ({person.latestApplication.status.replace(/_/g, " ")}
                            )
                          </span>
                        ) : (
                          <span className="text-[#64748B]">
                            Registered applicant — ready to study courses online
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 text-[#475569]">
                          <CheckSquare className="h-3.5 w-3.5 text-[#EF863E]" />
                          Attendance: {person.attendanceRatePct}% (
                          {person.attendancePresent}/{person.attendanceTotal})
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#475569]">
                          <Award className="h-3.5 w-3.5 text-[#EF863E]" />
                          {person.assignmentsSubmitted} assignments ·{" "}
                          {person.certificatesCount} certificates
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => setSelected(person)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Full Profile &amp; Progress
                      </SecondaryButton>

                      {person.primaryEnrollment && (
                        <PrimaryButton
                          type="button"
                          size="sm"
                          onClick={() =>
                            setEditEnrollment({
                              participantName: `${person.firstName} ${person.lastName}`,
                              enrollmentId:
                                person.primaryEnrollment!.enrollmentId,
                              cohortName: person.primaryEnrollment!.cohortName,
                              progressPercent: String(
                                person.primaryEnrollment!.progressPercent
                              ),
                              status: person.primaryEnrollment!.status,
                            })
                          }
                        >
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Update Progress
                        </PrimaryButton>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Full Applicant / Participant Profile & Progress Modal */}
          <Dialog
            open={Boolean(selected)}
            onOpenChange={(v) => {
              if (!v) setSelected(null);
            }}
          >
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              {selected && (
                <>
                  <DialogHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="capitalize">
                        {selected.role}
                      </Badge>
                      <StatusBadge status={selected.status} />
                    </div>
                    <DialogTitle className="text-xl text-[#14265B]">
                      {selected.firstName} {selected.lastName}
                    </DialogTitle>
                    <DialogDescription>
                      Complete applicant profile, safeguarding records,
                      applications, and learning progress from Neon PostgreSQL.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4 text-xs text-[#334155]">
                    {/* Personal & Contact Info */}
                    <div className="grid gap-3 sm:grid-cols-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                      <div>
                        <p className="font-bold text-[#64748B]">Email</p>
                        <p className="font-semibold text-[#14265B] break-all">
                          {selected.email}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Phone</p>
                        <p className="font-semibold text-[#14265B]">
                          {selected.phone || "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Country</p>
                        <p className="font-semibold text-[#14265B]">
                          {selected.country || "Rwanda"}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">
                          Date of Birth
                        </p>
                        <p className="font-semibold text-[#14265B]">
                          {selected.dateOfBirth
                            ? formatDate(selected.dateOfBirth)
                            : "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Joined</p>
                        <p className="font-semibold text-[#14265B]">
                          {formatDate(selected.createdAt)}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Last Login</p>
                        <p className="font-semibold text-[#14265B]">
                          {selected.lastLoginAt
                            ? formatDate(selected.lastLoginAt)
                            : "Never"}
                        </p>
                      </div>
                    </div>

                    {/* Minor Guardian Safeguarding Details */}
                    {selected.guardian && (
                      <div className="rounded-[10px] border-2 border-[#EF863E] bg-[#FFF7F0] p-3.5 space-y-1.5">
                        <p className="font-bold text-[#D9702A] uppercase tracking-wider text-[11px]">
                          Parent / Guardian Safeguarding Consent
                        </p>
                        <p>
                          <strong>Guardian:</strong>{" "}
                          {selected.guardian.guardianName} (
                          {selected.guardian.relationship})
                        </p>
                        <p>
                          <strong>Phone:</strong>{" "}
                          {selected.guardian.guardianPhone}
                          {selected.guardian.guardianEmail
                            ? ` · Email: ${selected.guardian.guardianEmail}`
                            : ""}
                        </p>
                        <p>
                          <strong>Consent Recorded:</strong>{" "}
                          {selected.guardian.consentGiven ? "Yes" : "No"}
                        </p>
                      </div>
                    )}

                    {/* Progress & Attendance Summary */}
                    <div className="grid gap-3 sm:grid-cols-4 rounded-[10px] border border-[#E2E8F0] bg-white p-3.5">
                      <div>
                        <p className="font-bold text-[#64748B]">Progress</p>
                        <p className="text-base font-bold text-[#14265B]">
                          {selected.progressPercent}%
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Attendance</p>
                        <p className="text-base font-bold text-[#14265B]">
                          {selected.attendanceRatePct}%
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Assignments</p>
                        <p className="text-base font-bold text-[#14265B]">
                          {selected.assignmentsSubmitted}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Certificates</p>
                        <p className="text-base font-bold text-[#14265B]">
                          {selected.certificatesCount}
                        </p>
                      </div>
                    </div>

                    {/* Cohort Enrollments */}
                    <div className="space-y-2">
                      <p className="font-bold text-[#14265B]">
                        Enrolled Cohorts ({selected.enrollments.length})
                      </p>
                      {selected.enrollments.length === 0 ? (
                        <p className="text-[#64748B]">
                          Not enrolled in a cohort yet.
                        </p>
                      ) : (
                        selected.enrollments.map((enr) => (
                          <div
                            key={enr.enrollmentId}
                            className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                          >
                            <div>
                              <p className="font-bold text-[#14265B]">
                                {enr.cohortName} ({enr.programName})
                              </p>
                              <p className="text-[#64748B]">
                                Progress: {enr.progressPercent}%
                              </p>
                            </div>
                            <StatusBadge status={enr.status} />
                          </div>
                        ))
                      )}
                    </div>

                    {/* Applications History */}
                    <div className="space-y-2">
                      <p className="font-bold text-[#14265B]">
                        Course Applications ({selected.applications.length})
                      </p>
                      {selected.applications.length === 0 ? (
                        <p className="text-[#64748B]">
                          No formal course applications submitted yet.
                        </p>
                      ) : (
                        selected.applications.map((app) => {
                          const eduLines = formatKeyValues(app.educationInfo);
                          const motLines = formatKeyValues(app.motivation);
                          return (
                            <div
                              key={app.id}
                              className="rounded-[10px] border border-[#E2E8F0] bg-white p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-[#14265B]">
                                  {app.opportunityTitle} ({app.reference})
                                </p>
                                <StatusBadge status={app.status} />
                              </div>
                              {eduLines.map((l, idx) => (
                                <p key={`e-${idx}`}>{l}</p>
                              ))}
                              {motLines.map((l, idx) => (
                                <p key={`m-${idx}`}>{l}</p>
                              ))}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Update Participant Progress / Status Dialog */}
          <Dialog
            open={Boolean(editEnrollment)}
            onOpenChange={(v) => {
              if (!v) setEditEnrollment(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Update Learner Progress</DialogTitle>
                <DialogDescription>
                  Update progress and enrollment status for{" "}
                  <strong>{editEnrollment?.participantName}</strong> (
                  {editEnrollment?.cohortName}).
                </DialogDescription>
              </DialogHeader>
              {editEnrollment && (
                <form onSubmit={handleSaveEnrollment} className="space-y-4">
                  <FormField
                    id="enr-progress"
                    label="Progress Percentage (0–100%)"
                    required
                  >
                    <Input
                      id="enr-progress"
                      type="number"
                      min={0}
                      max={100}
                      value={editEnrollment.progressPercent}
                      onChange={(e) =>
                        setEditEnrollment({
                          ...editEnrollment,
                          progressPercent: e.target.value,
                        })
                      }
                      required
                    />
                  </FormField>

                  <FormField id="enr-status" label="Enrollment Status">
                    <Select
                      value={editEnrollment.status}
                      onValueChange={(v) =>
                        setEditEnrollment({ ...editEnrollment, status: v })
                      }
                    >
                      <SelectTrigger id="enr-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="withdrawn">Withdrawn</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditEnrollment(null)}
                    >
                      Cancel
                    </Button>
                    <PrimaryButton type="submit" loading={savingEnrollment}>
                      <GraduationCap className="mr-1.5 h-4 w-4" />
                      Save Progress
                    </PrimaryButton>
                  </div>
                </form>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
