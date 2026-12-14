"use client";

import * as React from "react";
import {
  AlertCircle,
  Calendar,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { ALL_COUNTRIES } from "@/lib/utils/countries";

interface LiveMentorCohort {
  id: string;
  name: string;
  status: string;
  programName: string;
  activityName: string;
  enrolledCount: number;
  capacity: number;
}

interface LiveMentorItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string;
  status: string;
  createdAt: string;
  assignedCohorts: LiveMentorCohort[];
  participantLoad: number;
  sessionsCount: number;
}

interface LiveMentorsResponse {
  programs: { id: string; name: string }[];
  stats: {
    totalMentors: number;
    assignedMentors: number;
    unassignedMentors: number;
    totalCohorts: number;
    totalParticipantsCovered: number;
  };
  cohorts: {
    id: string;
    name: string;
    status: string;
    location: string;
    capacity: number;
    enrolledCount: number;
    programName: string;
    activityName: string;
  }[];
  mentors: LiveMentorItem[];
}

function MentorsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading mentors">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-3">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-60" />
              <Skeleton className="h-12 w-full rounded-[8px]" />
              <Skeleton className="h-9 w-full rounded-[8px]" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function CoordinatorMentorsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);

  const [data, setData] = React.useState<LiveMentorsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [socketConnected, setSocketConnected] = React.useState(false);

  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<"all" | "assigned" | "unassigned">("all");
  const [selectedCohortByMentor, setSelectedCohortByMentor] = React.useState<
    Record<string, string>
  >({});
  const [confirmAction, setConfirmAction] = React.useState<{
    cohortId: string;
    mentorId: string;
    mentorName: string;
    cohortName: string;
    assign: boolean;
  } | null>(null);

  // Add Mentor modal state
  const [addOpen, setAddOpen] = React.useState(false);
  const [savingMentor, setSavingMentor] = React.useState(false);
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [country, setCountry] = React.useState("Rwanda");
  const [password, setPassword] = React.useState("");
  const [initialCohortId, setInitialCohortId] = React.useState("none");

  const fetchMentors = React.useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean }) => {
      if (!actor?.id) {
        setIsLoading(false);
        return;
      }
      if (!opts?.silent) setIsRefreshing(true);
      setError(null);
      try {
        const res = await liveCoordinatorApi.getMentors<LiveMentorsResponse>(
          actor.id,
          Boolean(opts?.forceFresh)
        );
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load mentors from database."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [actor?.id]
  );

  React.useEffect(() => {
    void fetchMentors({ forceFresh: false, silent: true });
  }, [fetchMentors]);

  // Real-time Socket.IO sync
  React.useEffect(() => {
    if (!actor?.id) return;
    const socket = connectRealtimeSocket();
    setSocketConnected(socket.connected);

    const onConnect = () => {
      setSocketConnected(true);
      void fetchMentors({ forceFresh: true, silent: true });
    };
    const onDisconnect = () => setSocketConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const unsub = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning" || event.entity === "programs") {
        void fetchMentors({ forceFresh: true, silent: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [actor?.id, fetchMentors]);

  const filteredMentors = React.useMemo(() => {
    const list = data?.mentors ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((m) => {
      if (filterMode === "assigned" && m.assignedCohorts.length === 0) return false;
      if (filterMode === "unassigned" && m.assignedCohorts.length > 0) return false;
      if (!q) return true;
      return (
        `${m.firstName} ${m.lastName}`.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q)
      );
    });
  }, [data?.mentors, search, filterMode]);

  const handleAddMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim() || password.length < 8) {
      toast.error("Please enter name, email, and a password of at least 8 characters.");
      return;
    }
    setSavingMentor(true);
    try {
      await liveCoordinatorApi.createMentor({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        country,
        password,
        ...(initialCohortId !== "none" ? { cohortId: initialCohortId } : {}),
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      toast.success(`Mentor ${firstName.trim()} ${lastName.trim()} created in database.`);
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setInitialCohortId("none");
      setAddOpen(false);
      await fetchMentors({ forceFresh: true, silent: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create mentor.");
    } finally {
      setSavingMentor(false);
    }
  };

  const programNames =
    data?.programs.map((p) => p.name).join(", ") || "Assigned Program";

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Mentors & Trainers">
        {isLoading && !data ? (
          <MentorsSkeleton />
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
                  onClick={() => void fetchMentors({ forceFresh: true })}
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Top Action & Real-Time Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-[#64748B]">
                  Managing mentors and trainers for{" "}
                  <strong className="text-[#14265B]">{programNames}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    socketConnected
                      ? "bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]"
                      : "bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]"
                  }`}
                >
                  {socketConnected ? (
                    <Radio className="h-3.5 w-3.5" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" />
                  )}
                  <span>{socketConnected ? "Live · Real-time" : "Syncing"}</span>
                </span>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRefreshing}
                  onClick={() => void fetchMentors({ forceFresh: true })}
                  className="gap-1.5"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </Button>

                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Mentor</span>
                </PrimaryButton>
              </div>
            </div>

            {/* Real Counting-Number KPI Strip */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Mentors
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#14265B]">
                      {data?.stats.totalMentors ?? 0}
                    </p>
                    <p className="text-xs text-[#64748B]">Active directory</p>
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
                      Assigned Mentors
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#047857]">
                      {data?.stats.assignedMentors ?? 0}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Across {data?.stats.totalCohorts ?? 0} cohorts
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <UserCheck className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Available Mentors
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#C26227]">
                      {data?.stats.unassignedMentors ?? 0}
                    </p>
                    <p className="text-xs text-[#64748B]">Ready to assign</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <UserPlus className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Participants Covered
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D4ED8]">
                      {data?.stats.totalParticipantsCovered ?? 0}
                    </p>
                    <p className="text-xs text-[#64748B]">In mentored cohorts</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search mentor name, email, country..."
                  className="pl-9 bg-white"
                />
              </div>

              <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-white p-0.5">
                {(["all", "assigned", "unassigned"] as const).map((mode) => (
                  <Button
                    key={mode}
                    type="button"
                    size="sm"
                    variant={filterMode === mode ? "primaryDark" : "ghost"}
                    onClick={() => setFilterMode(mode)}
                    className="capitalize text-xs"
                  >
                    {mode}
                  </Button>
                ))}
              </div>
            </div>

            {/* Mentors Grid */}
            {filteredMentors.length === 0 ? (
              <EmptyState
                title="No mentors found"
                description="Add a mentor or adjust your search filter to assign trainers to your cohorts."
              />
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {filteredMentors.map((mentor) => {
                  const assignedIds = new Set(mentor.assignedCohorts.map((c) => c.id));
                  const candidateCohorts = (data?.cohorts ?? []).filter(
                    (c) => !assignedIds.has(c.id)
                  );
                  const chosenCohortId =
                    selectedCohortByMentor[mentor.id] ?? candidateCohorts[0]?.id ?? "";

                  return (
                    <Card key={mentor.id} className="border-t-4 border-t-[#14265B]">
                      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                        <div className="min-w-0 space-y-1">
                          <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
                            <UserCheck className="h-4 w-4 shrink-0 text-[#EF863E]" />
                            <span className="truncate">
                              {mentor.firstName} {mentor.lastName}
                            </span>
                          </CardTitle>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
                              {mentor.email}
                            </span>
                            {mentor.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3.5 w-3.5 text-[#EF863E]" />
                                {mentor.phone}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                              {mentor.country}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <Badge variant="orange" className="tabular-nums">
                            {mentor.participantLoad} participants
                          </Badge>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                            <Calendar className="h-3 w-3 text-[#14265B]" />
                            {mentor.sessionsCount} sessions
                          </span>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4 text-xs">
                        <div className="space-y-2">
                          <p className="font-bold text-[#14265B]">
                            Assigned Cohorts ({mentor.assignedCohorts.length})
                          </p>
                          {mentor.assignedCohorts.length === 0 ? (
                            <p className="text-[#64748B]">
                              Not assigned to cohorts in your program yet.
                            </p>
                          ) : (
                            <ul className="space-y-1.5">
                              {mentor.assignedCohorts.map((c) => (
                                <li
                                  key={c.id}
                                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="font-bold text-[#14265B] truncate">
                                      {c.name}
                                    </p>
                                    <p className="text-[11px] text-[#64748B]">
                                      {c.activityName} · {c.enrolledCount}/{c.capacity} enrolled
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmAction({
                                        cohortId: c.id,
                                        mentorId: mentor.id,
                                        mentorName: `${mentor.firstName} ${mentor.lastName}`,
                                        cohortName: c.name,
                                        assign: false,
                                      })
                                    }
                                    className="font-bold text-[#B91C1C] hover:underline shrink-0 cursor-pointer"
                                  >
                                    Unassign
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {candidateCohorts.length > 0 && (
                          <div className="flex items-center gap-2 border-t border-[#E5E7EB] pt-3">
                            <Select
                              value={chosenCohortId}
                              onValueChange={(v) =>
                                setSelectedCohortByMentor((prev) => ({
                                  ...prev,
                                  [mentor.id]: v,
                                }))
                              }
                            >
                              <SelectTrigger className="h-9 flex-1 text-xs">
                                <SelectValue placeholder="Choose cohort" />
                              </SelectTrigger>
                              <SelectContent>
                                {candidateCohorts.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    {c.name} ({c.enrolledCount}/{c.capacity})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <SecondaryButton
                              size="sm"
                              onClick={() => {
                                const target = candidateCohorts.find(
                                  (c) => c.id === chosenCohortId
                                );
                                if (!target) return;
                                setConfirmAction({
                                  cohortId: target.id,
                                  mentorId: mentor.id,
                                  mentorName: `${mentor.firstName} ${mentor.lastName}`,
                                  cohortName: target.name,
                                  assign: true,
                                });
                              }}
                            >
                              Assign
                            </SecondaryButton>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Assign / Unassign Confirmation Dialog */}
        <ConfirmationDialog
          open={Boolean(confirmAction)}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          variant={confirmAction?.assign ? "default" : "destructive"}
          title={
            confirmAction?.assign
              ? `Assign ${confirmAction.mentorName}?`
              : `Unassign ${confirmAction?.mentorName}?`
          }
          description={`${confirmAction?.assign ? "Assigning to" : "Removing from"} ${confirmAction?.cohortName} in Neon PostgreSQL.`}
          confirmLabel={confirmAction?.assign ? "Assign" : "Unassign"}
          onConfirm={async () => {
            if (!confirmAction) return;
            try {
              await liveCoordinatorApi.toggleMentorAssignment({
                cohortId: confirmAction.cohortId,
                mentorId: confirmAction.mentorId,
                assign: confirmAction.assign,
              });
              await invalidateEntityCache("learning");
              await invalidateEntityCache("programs");
              toast.success(
                confirmAction.assign
                  ? `${confirmAction.mentorName} assigned to ${confirmAction.cohortName}.`
                  : `${confirmAction.mentorName} unassigned from ${confirmAction.cohortName}.`
              );
              await fetchMentors({ forceFresh: true, silent: true });
            } catch (err) {
              toast.error(
                err instanceof Error
                  ? err.message
                  : "Could not update mentor assignment."
              );
            }
          }}
        />

        {/* Add Mentor Modal (Live POST /api/v1/programs/coordinator/mentors) */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                Add Mentor / Trainer
              </DialogTitle>
              <DialogDescription>
                Creates a real active mentor account in Neon PostgreSQL and
                optionally assigns them to a cohort.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleAddMentor} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="m-first" label="First name" required>
                  <Input
                    id="m-first"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Jean"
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
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+250 788 000 000"
                  />
                </FormField>
                <FormField id="m-country" label="Country">
                  <Select value={country} onValueChange={setCountry}>
                    <SelectTrigger id="m-country">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ALL_COUNTRIES.map((c) => (
                        <SelectItem key={c.iso2} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField id="m-pass" label="Initial password" required>
                <PasswordInput
                  id="m-pass"
                  showStrengthMeter
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </FormField>

              <FormField id="m-cohort" label="Assign to Cohort (optional)">
                <Select value={initialCohortId} onValueChange={setInitialCohortId}>
                  <SelectTrigger id="m-cohort">
                    <SelectValue placeholder="None (assign later)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (assign later)</SelectItem>
                    {(data?.cohorts ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingMentor}>
                  Create Mentor
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
