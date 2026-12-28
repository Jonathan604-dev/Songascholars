"use client";

import * as React from "react";
import {
  Clock,
  Globe,
  Megaphone,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import {
  PrimaryButton,
  SecondaryButton,
} from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

type AudienceOption = "all_participants" | "cohort" | "staff";

function AnnouncementsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 pt-5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 pt-5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CoordinatorAnnouncementsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);

  // Composer state
  const [programId, setProgramId] = React.useState(scope.programs[0]?.id ?? "");
  const [audience, setAudience] = React.useState<AudienceOption>("all_participants");
  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Feed filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [audienceFilter, setAudienceFilter] = React.useState("all");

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
            announcements: Array.isArray(ws.announcements)
              ? (ws.announcements as typeof prev.announcements)
              : prev.announcements,
            users: Array.isArray(ws.users)
              ? (ws.users as typeof prev.users)
              : prev.users,
          }));
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (skipCache) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Failed to refresh announcements."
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
      if (payload.entity === "learning" || payload.entity === "programs") {
        void syncWorkspace(true);
      }
    });
    return unsubscribe;
  }, [syncWorkspace]);

  React.useEffect(() => runSoon(() => {
    if (!programId && scope.programs[0]?.id) {
      setProgramId(scope.programs[0].id);
    }
    if (!cohortId && scope.cohorts[0]?.id) {
      setCohortId(scope.cohorts[0].id);
    }
  }), [programId, cohortId, scope.programs, scope.cohorts]);

  const userNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const u of state.db.users) {
      map.set(u.id, `${u.firstName} ${u.lastName}`.trim());
    }
    return map;
  }, [state.db.users]);

  const cohortNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of scope.cohorts) {
      map.set(c.id, c.name);
    }
    return map;
  }, [scope.cohorts]);

  const stats = React.useMemo(() => {
    const all = scope.announcements;
    return {
      total: all.length,
      programWide: all.filter((a) => a.audience === "all_participants").length,
      cohortScoped: all.filter((a) => a.audience === "cohort").length,
      staffOnly: all.filter((a) => a.audience === "staff").length,
    };
  }, [scope.announcements]);

  const filteredAnnouncements = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...scope.announcements]
      .filter((a) =>
        audienceFilter === "all" ? true : a.audience === audienceFilter
      )
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  }, [scope.announcements, audienceFilter, searchQuery]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !body.trim()) {
      toast.error("Title and message body are required.");
      return;
    }
    if (title.trim().length < 3) {
      toast.error("Title must be at least 3 characters.");
      return;
    }
    if (body.trim().length < 5) {
      toast.error("Message body must be at least 5 characters.");
      return;
    }
    if (audience === "cohort" && !cohortId) {
      toast.error("Please select a target cohort.");
      return;
    }

    setSaving(true);
    try {
      const resolvedProgramId = programId || scope.programs[0]?.id;
      await liveCoordinatorApi.createAnnouncement({
        ...(resolvedProgramId ? { programId: resolvedProgramId } : {}),
        ...(audience === "cohort" && cohortId ? { cohortId } : {}),
        title: title.trim(),
        body: body.trim(),
        audience,
      });
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await syncWorkspace(true);

      setTitle("");
      setBody("");
      toast.success("Announcement published.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not publish announcement."
      );
    } finally {
      setSaving(false);
    }
  };

  const audienceLabel = (aud: string) => {
    if (aud === "all_participants") return "All Participants";
    if (aud === "cohort") return "Cohort";
    if (aud === "staff") return "Staff & Mentors";
    return aud;
  };

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Announcements">
        {loading && scope.announcements.length === 0 ? (
          <AnnouncementsSkeleton />
        ) : (
          <div className="space-y-6">
            {/* 4 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Announcements
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Published updates
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <Megaphone className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Program-Wide
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.programWide}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Sent to all participants
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <Globe className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Cohort-Specific
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {stats.cohortScoped}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Targeted to cohorts
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Users className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Staff &amp; Mentors
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats.staffOnly}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Internal notices
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <Shield className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              {/* Composer */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
                    <Megaphone className="h-5 w-5 text-[#EF863E]" />
                    <span>Publish Announcement</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handlePublish} className="space-y-4">
                    {scope.programs.length > 0 && (
                      <FormField id="an-prog" label="Program" required>
                        <Select value={programId} onValueChange={setProgramId}>
                          <SelectTrigger id="an-prog">
                            <SelectValue placeholder="Select program" />
                          </SelectTrigger>
                          <SelectContent>
                            {scope.programs.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormField>
                    )}

                    <FormField id="an-aud" label="Target Audience" required>
                      <Select
                        value={audience}
                        onValueChange={(v) => setAudience(v as AudienceOption)}
                      >
                        <SelectTrigger id="an-aud">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all_participants">
                            All participants in program
                          </SelectItem>
                          <SelectItem value="cohort">
                            Specific cohort
                          </SelectItem>
                          <SelectItem value="staff">
                            Staff &amp; Mentors only
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </FormField>

                    {audience === "cohort" && (
                      <FormField id="an-coh" label="Cohort" required>
                        <Select value={cohortId} onValueChange={setCohortId}>
                          <SelectTrigger id="an-coh">
                            <SelectValue placeholder="Select cohort" />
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
                    )}

                    <FormField id="an-title" label="Announcement Title" required>
                      <Input
                        id="an-title"
                        placeholder="e.g. Week 3 Workshop Schedule Update"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </FormField>

                    <FormField id="an-body" label="Message" required>
                      <Textarea
                        id="an-body"
                        rows={5}
                        placeholder="Write the full announcement message for participants or staff..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                      />
                    </FormField>

                    <PrimaryButton
                      type="submit"
                      loading={saving}
                      className="w-full"
                    >
                      <Send className="h-4 w-4" />
                      <span>Publish Announcement</span>
                    </PrimaryButton>
                  </form>
                </CardContent>
              </Card>

              {/* Published Announcements Feed */}
              <Card className="lg:col-span-3">
                <CardHeader className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-lg text-[#14265B]">
                      Published Announcements ({filteredAnnouncements.length})
                    </CardTitle>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search announcements..."
                        className="pl-9"
                      />
                    </div>
                    <Select
                      value={audienceFilter}
                      onValueChange={setAudienceFilter}
                    >
                      <SelectTrigger className="w-[175px]">
                        <SelectValue placeholder="All audiences" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All audiences</SelectItem>
                        <SelectItem value="all_participants">
                          All Participants
                        </SelectItem>
                        <SelectItem value="cohort">Cohort</SelectItem>
                        <SelectItem value="staff">Staff &amp; Mentors</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent>
                  {filteredAnnouncements.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#CBD5E1] py-10 text-center">
                      <Megaphone className="mb-2 h-8 w-8 text-[#94A3B8]" />
                      <p className="text-sm font-semibold text-[#14265B]">
                        No announcements yet
                      </p>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Publish your first announcement using the form on the left.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredAnnouncements.map((a) => {
                        const cohortName = a.cohortId
                          ? cohortNameMap.get(a.cohortId)
                          : null;
                        const authorName = userNameMap.get(a.authorId);
                        return (
                          <div
                            key={a.id}
                            className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="default">
                                  {audienceLabel(a.audience)}
                                </Badge>
                                {cohortName && (
                                  <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-[#14265B] border border-[#E2E8F0]">
                                    {cohortName}
                                  </span>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                                <Clock className="h-3.5 w-3.5" />
                                {formatDate(a.publishedAt)}
                              </span>
                            </div>
                            <h3 className="font-serif text-base font-bold text-[#14265B]">
                              {a.title}
                            </h3>
                            <p className="whitespace-pre-line text-sm text-[#475569]">
                              {a.body}
                            </p>
                            {authorName && (
                              <p className="text-xs text-[#64748B]">
                                Posted by {authorName}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
