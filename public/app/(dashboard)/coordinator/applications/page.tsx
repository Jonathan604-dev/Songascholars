"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Radio,
  RefreshCw,
  Send,
  XCircle,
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
import { Textarea } from "@/components/ui/textarea";
import {
  liveApplicationsApi,
  liveCoordinatorApi,
  type CoordinatorDashboardPayload,
  type LiveReviewApplication,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

function formatJsonSection(obj: Record<string, unknown> | undefined): string[] {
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

export default function CoordinatorApplicationsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [applications, setApplications] = React.useState<
    LiveReviewApplication[]
  >([]);
  const [cohorts, setCohorts] = React.useState<
    CoordinatorDashboardPayload["cohorts"]
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  // Inspect & decision modal state
  const [selected, setSelected] = React.useState<LiveReviewApplication | null>(
    null
  );
  const [decisionNote, setDecisionNote] = React.useState("");
  const [submittingDecision, setSubmittingDecision] = React.useState(false);

  // Enroll modal state
  const [enrollTarget, setEnrollTarget] =
    React.useState<LiveReviewApplication | null>(null);
  const [enrollCohortId, setEnrollCohortId] = React.useState("");
  const [enrolling, setEnrolling] = React.useState(false);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const [appsRes, dashRes] = await Promise.all([
          liveApplicationsApi.listForReview(
            user.id,
            "?pageSize=100",
            Boolean(opts?.forceRefresh)
          ),
          liveCoordinatorApi.getDashboard(user.id, Boolean(opts?.forceRefresh)),
        ]);
        setApplications(Array.isArray(appsRes?.items) ? appsRes.items : []);
        setCohorts(Array.isArray(dashRes?.cohorts) ? dashRes.cohorts : []);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load applications from Neon PostgreSQL."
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
      if (ev.entity === "applications" || ev.entity === "programs") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      const fullName = `${a.first_name} ${a.last_name}`.toLowerCase();
      return (
        fullName.includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.reference.toLowerCase().includes(q) ||
        a.opportunity_title.toLowerCase().includes(q)
      );
    });
  }, [applications, search, statusFilter]);

  const handleDecision = async (
    app: LiveReviewApplication,
    nextStatus:
      | "under_review"
      | "information_required"
      | "accepted"
      | "waitlisted"
      | "rejected",
    note?: string
  ) => {
    setSubmittingDecision(true);
    try {
      const res = await liveApplicationsApi.decide(
        app.id,
        nextStatus,
        note?.trim() || undefined
      );

      if (nextStatus === "accepted") {
        const emailInfo = res.emailNotification;
        if (emailInfo?.sent) {
          toast.success(
            `Accepted! Email sent to ${emailInfo.to} allowing them to start "${app.opportunity_title}".`
          );
        } else {
          toast.success(
            `Accepted! Notification sent to ${app.email} to start "${app.opportunity_title}" (add SMTP settings in bakend_api/.env for live inbox delivery).`
          );
        }
      } else {
        toast.success(
          `Application ${app.reference} updated to ${nextStatus.replace(/_/g, " ")}.`
        );
      }

      setSelected(null);
      setDecisionNote("");
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update application."
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTarget || !enrollCohortId) {
      toast.error("Please choose a cohort to enroll the applicant into.");
      return;
    }
    setEnrolling(true);
    try {
      await liveApplicationsApi.enroll(enrollTarget.id, enrollCohortId);
      toast.success(
        `${enrollTarget.first_name} ${enrollTarget.last_name} enrolled into cohort!`
      );
      setEnrollTarget(null);
      setEnrollCohortId("");
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not enroll applicant."
      );
    } finally {
      setEnrolling(false);
    }
  };

  const pendingCount = applications.filter(
    (a) => a.status === "submitted" || a.status === "under_review"
  ).length;
  const acceptedCount = applications.filter(
    (a) => a.status === "accepted"
  ).length;
  const enrolledCount = applications.filter(
    (a) => a.status === "enrolled"
  ).length;

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Applications Management">
        <div className="space-y-6">
          {/* Header Banner */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Incoming Course Applications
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
                  Review applications from Neon PostgreSQL. Accepting an
                  application notifies the applicant by email and in-app alert
                  that they are allowed to start studying their course online.
                </p>
              </div>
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
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Applications
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {applications.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Pending Review
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {pendingCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Accepted (Allowed to Study)
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {acceptedCount}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Enrolled in Cohorts
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {enrolledCount}
              </p>
            </Card>
          </div>

          {/* Search & Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by applicant name, email, ref, or course..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All" },
                { key: "submitted", label: "Submitted" },
                { key: "under_review", label: "Under Review" },
                { key: "accepted", label: "Accepted" },
                { key: "enrolled", label: "Enrolled" },
                { key: "waitlisted", label: "Waitlisted" },
                { key: "rejected", label: "Rejected" },
              ].map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={statusFilter === tab.key ? "default" : "outline"}
                  className={
                    statusFilter === tab.key
                      ? "bg-[#14265B] text-white hover:bg-[#0E1B42]"
                      : ""
                  }
                  onClick={() => setStatusFilter(tab.key)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Applications List / Skeleton */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="p-5 space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-6 w-24 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-72" />
                  <Skeleton className="h-8 w-64" />
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-2">
                <FileCheck className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No applications in this view
                </h3>
                <p className="text-sm text-[#64748B]">
                  New applications submitted by prospective scholars will appear
                  here in real time.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((app) => {
                const canDecide = [
                  "submitted",
                  "under_review",
                  "information_required",
                  "waitlisted",
                ].includes(app.status);
                const canEnroll = app.status === "accepted";

                return (
                  <Card
                    key={app.id}
                    className="border border-[#E2E8F0] bg-white"
                  >
                    <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#14265B]">
                            {app.first_name} {app.last_name}
                          </h3>
                          <StatusBadge status={app.status} />
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#475569]">
                            {app.reference}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#D9702A]">
                          Course: {app.opportunity_title} (
                          {app.program_short_name})
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
                            {app.email}
                          </span>
                          {app.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-[#EF863E]" />
                              {app.phone}
                            </span>
                          )}
                          {app.country && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                              {app.country}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#EF863E]" />
                            Submitted{" "}
                            {formatDate(app.submitted_at || app.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={() => {
                            setSelected(app);
                            setDecisionNote("");
                          }}
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Inspect
                        </SecondaryButton>

                        {canDecide && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={submittingDecision}
                              className="bg-[#15803D] text-white hover:bg-[#166534]"
                              onClick={() =>
                                void handleDecision(app, "accepted")
                              }
                            >
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                              Accept &amp; Email
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={submittingDecision}
                              className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                              onClick={() =>
                                void handleDecision(app, "rejected")
                              }
                            >
                              <XCircle className="mr-1.5 h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </>
                        )}

                        {canEnroll && (
                          <PrimaryButton
                            type="button"
                            size="sm"
                            onClick={() => {
                              setEnrollTarget(app);
                              setEnrollCohortId(cohorts[0]?.id ?? "");
                            }}
                          >
                            <GraduationCap className="mr-1.5 h-3.5 w-3.5" />
                            Enroll in Cohort
                          </PrimaryButton>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Full Application Review & Decision Dialog */}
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
                    <div className="flex items-center gap-2">
                      <StatusBadge status={selected.status} />
                      <span className="text-xs font-mono text-[#64748B]">
                        {selected.reference}
                      </span>
                    </div>
                    <DialogTitle className="text-xl text-[#14265B]">
                      {selected.first_name} {selected.last_name}
                    </DialogTitle>
                    <DialogDescription>
                      Applied for <strong>{selected.opportunity_title}</strong>{" "}
                      ({selected.program_name})
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4 text-xs text-[#334155]">
                    <div className="grid gap-2 sm:grid-cols-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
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
                    </div>

                    {[
                      {
                        label: "Education Background",
                        items: formatJsonSection(selected.education_info),
                      },
                      {
                        label: "Motivation",
                        items: formatJsonSection(selected.motivation),
                      },
                      {
                        label: "Experience",
                        items: formatJsonSection(selected.experience_info),
                      },
                    ].map(
                      (section) =>
                        section.items.length > 0 && (
                          <div
                            key={section.label}
                            className="rounded-[10px] border border-[#E2E8F0] bg-white p-3.5 space-y-1.5"
                          >
                            <p className="font-bold text-[#14265B]">
                              {section.label}
                            </p>
                            {section.items.map((line, i) => (
                              <p key={i} className="leading-relaxed">
                                {line}
                              </p>
                            ))}
                          </div>
                        )
                    )}

                    {/* Decision Message + Action Buttons */}
                    {[
                      "submitted",
                      "under_review",
                      "information_required",
                      "waitlisted",
                    ].includes(selected.status) && (
                      <div className="space-y-3 rounded-[12px] border border-[#14265B]/15 bg-[#F8FAFC] p-4">
                        <FormField
                          id="decision-note"
                          label="Message to Applicant (included in acceptance email)"
                        >
                          <Textarea
                            id="decision-note"
                            rows={3}
                            value={decisionNote}
                            onChange={(e) => setDecisionNote(e.target.value)}
                            placeholder="e.g. Welcome to Songa! Please start Module 1 in your online study portal this week."
                          />
                        </FormField>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {selected.status === "submitted" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={submittingDecision}
                              onClick={() =>
                                void handleDecision(
                                  selected,
                                  "under_review",
                                  decisionNote
                                )
                              }
                            >
                              Mark Under Review
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submittingDecision}
                            onClick={() =>
                              void handleDecision(
                                selected,
                                "waitlisted",
                                decisionNote
                              )
                            }
                          >
                            Waitlist
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submittingDecision}
                            className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                            onClick={() =>
                              void handleDecision(
                                selected,
                                "rejected",
                                decisionNote
                              )
                            }
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Reject
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={submittingDecision}
                            className="bg-[#15803D] text-white hover:bg-[#166534]"
                            onClick={() =>
                              void handleDecision(
                                selected,
                                "accepted",
                                decisionNote
                              )
                            }
                          >
                            <Send className="mr-1.5 h-3.5 w-3.5" />
                            Accept &amp; Send Course Access Email
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Enroll Accepted Applicant into Cohort Dialog */}
          <Dialog
            open={Boolean(enrollTarget)}
            onOpenChange={(v) => {
              if (!v) setEnrollTarget(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Enroll Applicant in Cohort</DialogTitle>
                <DialogDescription>
                  Enroll{" "}
                  <strong>
                    {enrollTarget?.first_name} {enrollTarget?.last_name}
                  </strong>{" "}
                  into an active cohort (promotes account to Participant).
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEnroll} className="space-y-4">
                <FormField id="enroll-cohort" label="Select Cohort" required>
                  <Select
                    value={enrollCohortId}
                    onValueChange={setEnrollCohortId}
                  >
                    <SelectTrigger id="enroll-cohort">
                      <SelectValue placeholder="Choose a cohort" />
                    </SelectTrigger>
                    <SelectContent>
                      {cohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} ({c.enrolledCount}/{c.capacity})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEnrollTarget(null)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton
                    type="submit"
                    loading={enrolling}
                    disabled={!enrollCohortId}
                  >
                    Confirm Enrollment
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
