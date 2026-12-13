"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  UserCheck,
  UserPlus,
  X,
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
import {
  liveCoordinatorApi,
  type CoordinatorMentorItem,
  type CoordinatorMentorsPayload,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

export default function CoordinatorMentorsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [payload, setPayload] = React.useState<CoordinatorMentorsPayload | null>(
    null
  );
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [filterTab, setFilterTab] = React.useState<
    "all" | "assigned" | "unassigned"
  >("all");

  // Add Mentor modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [country, setCountry] = React.useState("Rwanda");
  const [password, setPassword] = React.useState("");
  const [initialCohortId, setInitialCohortId] = React.useState<string>("none");

  // Assign Cohort modal state
  const [assignTarget, setAssignTarget] =
    React.useState<CoordinatorMentorItem | null>(null);
  const [assignCohortId, setAssignCohortId] = React.useState("");
  const [assigning, setAssigning] = React.useState(false);

  // Inspect profile modal state
  const [inspectTarget, setInspectTarget] =
    React.useState<CoordinatorMentorItem | null>(null);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const res = await liveCoordinatorApi.getMentors(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setPayload(res);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not load mentors from Neon PostgreSQL."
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
      if (ev.entity === "programs" || ev.entity === "learning") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const mentors = payload?.items ?? [];
  const cohorts = payload?.cohorts ?? [];
  const stats = payload?.stats;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return mentors.filter((m) => {
      if (filterTab === "assigned" && !m.isAssignedToMyProgram) return false;
      if (filterTab === "unassigned" && m.isAssignedToMyProgram) return false;
      if (!q) return true;
      const fullName = `${m.firstName} ${m.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.phone ?? "").toLowerCase().includes(q) ||
        m.assignedCohorts.some((c) => c.cohortName.toLowerCase().includes(q))
      );
    });
  }, [mentors, search, filterTab]);

  const handleCreateMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim() || password.length < 8) {
      toast.error("Name, email, and password (min 8 characters) are required.");
      return;
    }
    setCreating(true);
    try {
      await liveCoordinatorApi.createMentor({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        ...(phone.trim().length >= 7 ? { phone: phone.trim() } : {}),
        country: country.trim() || "Rwanda",
        password,
        ...(initialCohortId && initialCohortId !== "none"
          ? { cohortId: initialCohortId }
          : {}),
      });
      toast.success("Mentor account created in Neon PostgreSQL!");
      setCreateOpen(false);
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setInitialCohortId("none");
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create mentor account."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleAssignCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignCohortId) {
      toast.error("Please select a cohort.");
      return;
    }
    setAssigning(true);
    try {
      await liveCoordinatorApi.assignMentorToCohort(
        assignCohortId,
        assignTarget.id
      );
      toast.success(
        `Assigned ${assignTarget.firstName} ${assignTarget.lastName} to cohort.`
      );
      setAssignTarget(null);
      setAssignCohortId("");
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not assign mentor."
      );
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveFromCohort = async (
    cohortId: string,
    mentor: CoordinatorMentorItem
  ) => {
    try {
      await liveCoordinatorApi.unassignMentorFromCohort(cohortId, mentor.id);
      toast.success(
        `Removed ${mentor.firstName} ${mentor.lastName} from cohort.`
      );
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not unassign mentor."
      );
    }
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Mentors & Trainers">
        <div className="space-y-6">
          {/* Header Banner */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    Program Mentors &amp; Trainers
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
                  Add real mentor accounts directly in Neon PostgreSQL, assign
                  trainers to cohorts, and track their live session workload.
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
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <UserPlus className="mr-1.5 h-4 w-4" />
                  Add New Mentor
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Mentors
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.totalMentors ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Active Trainers
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {stats?.activeMentors ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Assigned to Your Cohorts
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {stats?.assignedToProgramCohorts ?? 0}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Mentor Sessions
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {stats?.totalMentorSessions ?? 0}
              </p>
            </Card>
          </div>

          {/* Search & Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mentors by name, email, or cohort..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All Mentors" },
                { key: "assigned", label: "Assigned to Cohorts" },
                { key: "unassigned", label: "Unassigned" },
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
                    setFilterTab(tab.key as "all" | "assigned" | "unassigned")
                  }
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Mentors List / Skeleton */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="p-5 space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-72" />
                  <Skeleton className="h-8 w-56" />
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <UserCheck className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No mentors found
                </h3>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  Add a mentor or trainer account to assign them to your program
                  cohorts and training sessions.
                </p>
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <UserPlus className="mr-1.5 h-4 w-4" />
                  Add First Mentor
                </PrimaryButton>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((m) => (
                <Card key={m.id} className="border border-[#E2E8F0] bg-white">
                  <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#14265B]">
                          {m.firstName} {m.lastName}
                        </h3>
                        <StatusBadge status={m.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
                          {m.email}
                        </span>
                        {m.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-[#EF863E]" />
                            {m.phone}
                          </span>
                        )}
                        {m.country && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                            {m.country}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#14265B]">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          {m.totalSessions} sessions ({m.upcomingSessions}{" "}
                          upcoming)
                        </span>
                      </div>

                      {/* Assigned Cohorts Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {m.assignedCohorts.length === 0 ? (
                          <span className="text-xs text-[#64748B]">
                            Not assigned to any cohort yet
                          </span>
                        ) : (
                          m.assignedCohorts.map((c) => (
                            <span
                              key={c.cohortId}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] border border-[#14265B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#14265B]"
                            >
                              {c.cohortName}
                              <button
                                type="button"
                                aria-label={`Remove from ${c.cohortName}`}
                                onClick={() =>
                                  void handleRemoveFromCohort(c.cohortId, m)
                                }
                                className="rounded-full p-0.5 hover:bg-[#14265B]/15 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => setInspectTarget(m)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Profile
                      </SecondaryButton>
                      <PrimaryButton
                        type="button"
                        size="sm"
                        disabled={cohorts.length === 0}
                        onClick={() => {
                          setAssignTarget(m);
                          setAssignCohortId(cohorts[0]?.id ?? "");
                        }}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Assign Cohort
                      </PrimaryButton>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Create Mentor Dialog */}
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add New Mentor / Trainer</DialogTitle>
                <DialogDescription>
                  Creates an active Mentor account in Neon PostgreSQL that can
                  sign in at /login and lead training sessions.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateMentor} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="m-first" label="First name" required>
                    <Input
                      id="m-first"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Eric"
                      required
                    />
                  </FormField>
                  <FormField id="m-last" label="Last name" required>
                    <Input
                      id="m-last"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Mugisha"
                      required
                    />
                  </FormField>
                </div>

                <FormField id="m-email" label="Email address" required>
                  <Input
                    id="m-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="mentor@songascholars.org"
                    required
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="m-phone" label="Phone (optional)">
                    <Input
                      id="m-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+250788123456"
                    />
                  </FormField>
                  <FormField id="m-country" label="Country">
                    <Input
                      id="m-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                    />
                  </FormField>
                </div>

                <FormField
                  id="m-pass"
                  label="Initial Password (min 8 chars)"
                  required
                >
                  <Input
                    id="m-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a secure password"
                    required
                  />
                </FormField>

                {cohorts.length > 0 && (
                  <FormField
                    id="m-cohort"
                    label="Assign to Cohort (optional)"
                  >
                    <Select
                      value={initialCohortId}
                      onValueChange={setInitialCohortId}
                    >
                      <SelectTrigger id="m-cohort">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          Do not assign yet
                        </SelectItem>
                        {cohorts.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name} ({c.activityName})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton type="submit" loading={creating}>
                    Create Mentor Account
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          {/* Assign to Cohort Dialog */}
          <Dialog
            open={Boolean(assignTarget)}
            onOpenChange={(v) => {
              if (!v) setAssignTarget(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Assign Mentor to Cohort</DialogTitle>
                <DialogDescription>
                  Select a cohort for{" "}
                  <strong>
                    {assignTarget?.firstName} {assignTarget?.lastName}
                  </strong>
                  .
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAssignCohort} className="space-y-4">
                <FormField id="assign-cohort" label="Cohort" required>
                  <Select
                    value={assignCohortId}
                    onValueChange={setAssignCohortId}
                  >
                    <SelectTrigger id="assign-cohort">
                      <SelectValue placeholder="Choose a cohort" />
                    </SelectTrigger>
                    <SelectContent>
                      {cohorts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} ({c.activityName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                {cohorts.length === 0 && (
                  <p className="text-xs text-[#64748B]">
                    Create a cohort under{" "}
                    <Link
                      href="/coordinator/programs"
                      className="font-bold text-[#14265B] underline"
                    >
                      Assigned Programs
                    </Link>{" "}
                    first.
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAssignTarget(null)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton
                    type="submit"
                    loading={assigning}
                    disabled={!assignCohortId}
                  >
                    Assign Mentor
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          {/* Inspect Mentor Profile Modal */}
          <Dialog
            open={Boolean(inspectTarget)}
            onOpenChange={(v) => {
              if (!v) setInspectTarget(null);
            }}
          >
            <DialogContent className="max-w-lg">
              {inspectTarget && (
                <>
                  <DialogHeader>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={inspectTarget.status} />
                    </div>
                    <DialogTitle className="text-xl text-[#14265B]">
                      {inspectTarget.firstName} {inspectTarget.lastName}
                    </DialogTitle>
                    <DialogDescription>
                      Mentor &amp; Trainer Profile from Neon PostgreSQL
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3 text-xs text-[#334155]">
                    <div className="grid gap-3 sm:grid-cols-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                      <div>
                        <p className="font-bold text-[#64748B]">Email</p>
                        <p className="font-semibold text-[#14265B] break-all">
                          {inspectTarget.email}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Phone</p>
                        <p className="font-semibold text-[#14265B]">
                          {inspectTarget.phone || "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Country</p>
                        <p className="font-semibold text-[#14265B]">
                          {inspectTarget.country || "Rwanda"}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Joined</p>
                        <p className="font-semibold text-[#14265B]">
                          {formatDate(inspectTarget.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-[10px] border border-[#E2E8F0] bg-white p-3.5 space-y-1">
                      <p className="font-bold text-[#14265B]">
                        Training Workload
                      </p>
                      <p>
                        Total sessions led:{" "}
                        <strong>{inspectTarget.totalSessions}</strong> (
                        {inspectTarget.upcomingSessions} upcoming)
                      </p>
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
