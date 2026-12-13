"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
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
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import {
  CoverFlyerBanner,
  DEFAULT_COVER_FLYER,
} from "@/components/shared/CoverFlyerBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  liveCoordinatorApi,
  type CoordinatorDashboardPayload,
  type CourseLessonItem,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { RoleKey } from "@/types";

type LiveOpportunity = CoordinatorDashboardPayload["opportunities"][number];

const DEFAULT_ELIGIBILITY =
  "Young Africans aged 15–35 committed to active preparation.";
const DEFAULT_BENEFITS =
  "Structured mentorship\nPractical skills workshops\nPeer community and networking";
const DEFAULT_REQUIREMENTS =
  "Completed online application\nMotivation statement\nValid ID or student card";

function slugifyTitle(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return base || `course-${Date.now()}`;
}

function parseLines(text: string, fallback: string[]): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : fallback;
}

export function LiveCoursesManager({
  role,
}: {
  role: Extract<RoleKey, "coordinator" | "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);

  const [dashboard, setDashboard] =
    React.useState<CoordinatorDashboardPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [programFilter, setProgramFilter] = React.useState<string>("all");

  // Inspect & Delete dialogs state
  const [inspectCourse, setInspectCourse] =
    React.useState<LiveOpportunity | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<LiveOpportunity | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  // Create / Edit dialog state
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LiveOpportunity | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [programId, setProgramId] = React.useState("");
  const [activityId, setActivityId] = React.useState("");
  const [category, setCategory] = React.useState("Course");
  const [status, setStatus] = React.useState<
    "draft" | "open" | "closing_soon" | "closed" | "coming_soon"
  >("open");
  const [mode, setMode] = React.useState<"in_person" | "online" | "hybrid">(
    "in_person"
  );
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)
  );
  const [startDate, setStartDate] = React.useState("");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [genderFocus, setGenderFocus] = React.useState<"all" | "female">("all");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [lessons, setLessons] = React.useState<CourseLessonItem[]>([]);
  const [eligibilityText, setEligibilityText] =
    React.useState(DEFAULT_ELIGIBILITY);
  const [benefitsText, setBenefitsText] = React.useState(DEFAULT_BENEFITS);
  const [requirementsText, setRequirementsText] =
    React.useState(DEFAULT_REQUIREMENTS);

  const loadData = React.useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!user?.id) return;
      if (!opts?.silent) setRefreshing(true);
      try {
        const data = await liveCoordinatorApi.getDashboard(
          user.id,
          Boolean(opts?.forceRefresh)
        );
        setDashboard(data);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to load courses."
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

    const unsub = subscribeCacheInvalidation((event) => {
      if (event.entity === "opportunities" || event.entity === "programs") {
        void loadData({ silent: true, forceRefresh: true });
      }
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      unsub();
    };
  }, [user?.id, loadData]);

  const programs = dashboard?.programs ?? [];
  const activities = dashboard?.activities ?? [];
  const opportunities = dashboard?.opportunities ?? [];

  const filteredCourses = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (programFilter !== "all" && o.programSlug !== programFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        o.programName.toLowerCase().includes(q)
      );
    });
  }, [opportunities, search, statusFilter, programFilter]);

  const programActivities = React.useMemo(
    () => activities.filter((a) => a.programId === programId),
    [activities, programId]
  );

  const openNew = () => {
    const defaultProgram = programs[0];
    const defaultProgId = defaultProgram?.id ?? "";
    const defaultAct = activities.find((a) => a.programId === defaultProgId);
    setEditing(null);
    setTitle("");
    setProgramId(defaultProgId);
    setActivityId(defaultAct?.id ?? "");
    setCategory("Course");
    setStatus("open");
    setMode("in_person");
    setLocation("Kigali, Rwanda");
    setDeadline(new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10));
    setStartDate("");
    setAgeMin("15");
    setAgeMax("35");
    setGenderFocus(
      defaultProgram?.slug === "girls-initiative" ? "female" : "all"
    );
    setSummary("");
    setDescription("");
    setCoverImage(DEFAULT_COVER_FLYER);
    setLessons([
      {
        id: `lesson-${Date.now()}-1`,
        title: "Module 1: Introduction & Foundations",
        duration: "20 min",
        content:
          "Welcome to the course. Review the core objectives, preparation mindset, and key expectations for this learning track.",
        resourceUrl: "",
      },
    ]);
    setEligibilityText(DEFAULT_ELIGIBILITY);
    setBenefitsText(DEFAULT_BENEFITS);
    setRequirementsText(DEFAULT_REQUIREMENTS);
    setOpen(true);
  };

  const openEdit = (opp: LiveOpportunity) => {
    setEditing(opp);
    setTitle(opp.title);
    setProgramId(opp.programId);
    setActivityId(opp.activityId);
    setCategory(opp.category);
    setStatus(
      (opp.status as
        | "draft"
        | "open"
        | "closing_soon"
        | "closed"
        | "coming_soon") || "open"
    );
    setMode(opp.mode);
    setLocation(opp.location);
    setDeadline(opp.deadline.slice(0, 10));
    setStartDate(opp.startDate ? opp.startDate.slice(0, 10) : "");
    setAgeMin(String(opp.ageMin));
    setAgeMax(String(opp.ageMax));
    setGenderFocus(opp.genderFocus);
    setSummary(opp.summary);
    setDescription(opp.description);
    setCoverImage(opp.coverImageUrl || DEFAULT_COVER_FLYER);
    setLessons(Array.isArray(opp.lessons) ? opp.lessons : []);
    setEligibilityText(
      Array.isArray(opp.eligibility)
        ? opp.eligibility.join("\n")
        : DEFAULT_ELIGIBILITY
    );
    setBenefitsText(
      Array.isArray(opp.benefits) ? opp.benefits.join("\n") : DEFAULT_BENEFITS
    );
    setRequirementsText(
      Array.isArray(opp.requirements)
        ? opp.requirements.join("\n")
        : DEFAULT_REQUIREMENTS
    );
    setOpen(true);
  };

  const openDuplicate = (opp: LiveOpportunity) => {
    setEditing(null);
    setTitle(`${opp.title} (Copy)`);
    setProgramId(opp.programId);
    setActivityId(opp.activityId);
    setCategory(opp.category);
    setStatus("draft");
    setMode(opp.mode);
    setLocation(opp.location);
    setDeadline(new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10));
    setStartDate(opp.startDate ? opp.startDate.slice(0, 10) : "");
    setAgeMin(String(opp.ageMin));
    setAgeMax(String(opp.ageMax));
    setGenderFocus(opp.genderFocus);
    setSummary(opp.summary);
    setDescription(opp.description);
    setCoverImage(opp.coverImageUrl || DEFAULT_COVER_FLYER);
    setLessons(
      Array.isArray(opp.lessons)
        ? opp.lessons.map((l, idx) => ({
            ...l,
            id: `lesson-${Date.now()}-${idx + 1}`,
          }))
        : []
    );
    setEligibilityText(
      Array.isArray(opp.eligibility)
        ? opp.eligibility.join("\n")
        : DEFAULT_ELIGIBILITY
    );
    setBenefitsText(
      Array.isArray(opp.benefits) ? opp.benefits.join("\n") : DEFAULT_BENEFITS
    );
    setRequirementsText(
      Array.isArray(opp.requirements)
        ? opp.requirements.join("\n")
        : DEFAULT_REQUIREMENTS
    );
    setOpen(true);
  };

  const handleQuickStatus = async (
    opp: LiveOpportunity,
    nextStatus: "open" | "closed" | "draft"
  ) => {
    setTogglingId(opp.id);
    try {
      await liveCoordinatorApi.updateOpportunity(opp.id, {
        status: nextStatus,
      });
      toast.success(`Course status updated to ${nextStatus}.`);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update course status."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await liveCoordinatorApi.deleteOpportunity(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}" from Neon PostgreSQL.`);
      setDeleteTarget(null);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete course."
      );
    } finally {
      setDeleting(false);
    }
  };

  const addLesson = () => {
    setLessons((prev) => [
      ...prev,
      {
        id: `lesson-${Date.now()}-${prev.length + 1}`,
        title: `Module ${prev.length + 1}: `,
        duration: "25 min",
        content: "",
        resourceUrl: "",
      },
    ]);
  };

  const updateLesson = (idx: number, patch: Partial<CourseLessonItem>) => {
    setLessons((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const removeLesson = (idx: number) => {
    setLessons((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) {
      toast.error("Course title and summary are required.");
      return;
    }
    if (!programId || !activityId) {
      toast.error("Please select a Program and Activity track.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        slug:
          editing?.slug ?? `${slugifyTitle(title)}-${Date.now().toString(36)}`,
        title: title.trim(),
        programId,
        activityId,
        category,
        summary: summary.trim(),
        description:
          description.trim().length >= 10
            ? description.trim()
            : `${summary.trim()} — Offered by Songa Scholars Foundation.`,
        eligibility: parseLines(eligibilityText, [DEFAULT_ELIGIBILITY]),
        benefits: parseLines(benefitsText, DEFAULT_BENEFITS.split("\n")),
        requirements: parseLines(
          requirementsText,
          DEFAULT_REQUIREMENTS.split("\n")
        ),
        ageMin: Math.max(15, Number(ageMin) || 15),
        ageMax: Math.min(35, Math.max(15, Number(ageMax) || 35)),
        genderFocus,
        location: location.trim() || "Kigali, Rwanda",
        mode,
        opensAt: editing?.opensAt ?? new Date().toISOString(),
        deadline: `${deadline}T23:59:59.000Z`,
        ...(startDate ? { startDate: `${startDate}T09:00:00.000Z` } : {}),
        status,
        coverImageUrl: coverImage || DEFAULT_COVER_FLYER,
        lessons: lessons
          .filter(
            (l) => l.title.trim().length >= 2 && l.content.trim().length >= 2
          )
          .map((l, idx) => ({
            id: l.id || `lesson-${idx + 1}`,
            title: l.title.trim(),
            ...(l.duration?.trim() ? { duration: l.duration.trim() } : {}),
            content: l.content.trim(),
            ...(l.resourceUrl?.trim()
              ? { resourceUrl: l.resourceUrl.trim() }
              : {}),
          })),
      };

      if (editing) {
        await liveCoordinatorApi.updateOpportunity(editing.id, payload);
        toast.success("Course updated in Neon PostgreSQL.");
      } else {
        await liveCoordinatorApi.createOpportunity(payload);
        toast.success("Course published to Neon PostgreSQL and synced live!");
      }
      setOpen(false);
      await loadData({ silent: true, forceRefresh: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not save course to database."
      );
    } finally {
      setSaving(false);
    }
  };

  const pageTitle =
    role === "coordinator" && programs.length === 1
      ? `${programs[0].shortName} Courses`
      : "Courses & Opportunities";

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={pageTitle}>
        <div className="space-y-6">
          {/* Header Action Bar */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-serif text-xl font-bold text-[#14265B]">
                    {pageTitle}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      realtimeConnected
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : "bg-[#FEF3C7] text-[#B45309]"
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    {realtimeConnected ? "Real-Time Sync" : "Reconnecting"}
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Every course created, updated, or deleted here syncs directly
                  with Neon PostgreSQL, the landing page, and the applicant
                  study portal.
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
                <PrimaryButton type="button" size="sm" onClick={openNew}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Post New Course
                </PrimaryButton>
              </div>
            </CardContent>
          </Card>

          {/* Live KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Courses
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {opportunities.length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Published / Open
              </p>
              <p className="mt-1 text-2xl font-bold text-[#15803D]">
                {
                  opportunities.filter(
                    (o) => o.status === "open" || o.status === "closing_soon"
                  ).length
                }
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Drafts
              </p>
              <p className="mt-1 text-2xl font-bold text-[#D9702A]">
                {opportunities.filter((o) => o.status === "draft").length}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Total Applications
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14265B]">
                {opportunities.reduce(
                  (sum, o) => sum + Number(o.applicationCount ?? 0),
                  0
                )}
              </p>
            </Card>
          </div>

          {/* Search, Program & Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses by title, program, or location..."
              className="max-w-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {programs.length > 1 && (
                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger className="h-8 w-[180px] bg-white text-xs">
                    <SelectValue placeholder="All Programs" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Programs</SelectItem>
                    {programs.map((p) => (
                      <SelectItem key={p.id} value={p.slug}>
                        {p.shortName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {[
                { key: "all", label: "All" },
                { key: "open", label: "Open" },
                { key: "draft", label: "Draft" },
                { key: "closed", label: "Closed" },
                { key: "coming_soon", label: "Coming Soon" },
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

          {/* Courses Grid / Skeleton */}
          {loading && !dashboard ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card key={idx} className="p-5 space-y-3">
                  <Skeleton className="h-28 w-full rounded-[8px]" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-9 w-full" />
                </Card>
              ))}
            </div>
          ) : filteredCourses.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <BookOpen className="mx-auto h-10 w-10 text-[#EF863E]" />
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  No courses found
                </h3>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  Click &ldquo;Post New Course&rdquo; to publish a real course
                  with cover flyer, eligibility, online study modules, and
                  deadline.
                </p>
                <PrimaryButton type="button" size="sm" onClick={openNew}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Post New Course
                </PrimaryButton>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCourses.map((opp) => (
                <Card
                  key={opp.id}
                  className="flex flex-col justify-between overflow-hidden border border-[#E2E8F0] bg-white"
                >
                  <div>
                    <CoverFlyerBanner
                      src={opp.coverImageUrl}
                      alt={opp.title}
                      size="thumb"
                      topLeftSlot={
                        <span className="rounded-full bg-[#14265B] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {opp.category}
                        </span>
                      }
                    />
                    <CardHeader className="pb-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#D9702A]">
                          {opp.programShortName}
                        </span>
                        <StatusBadge status={opp.status} />
                      </div>
                      <CardTitle className="text-base leading-snug text-[#14265B]">
                        {opp.title}
                      </CardTitle>
                    </CardHeader>
                  </div>
                  <CardContent className="space-y-4 text-xs text-[#64748B]">
                    <p className="line-clamp-2 text-[#334155]">{opp.summary}</p>
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                        {opp.location} ({opp.mode.replace("_", " ")})
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                        Deadline: {formatDate(opp.deadline)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                        {Array.isArray(opp.lessons) ? opp.lessons.length : 0}{" "}
                        online study modules
                      </p>
                      <p className="font-bold text-[#14265B]">
                        {opp.applicationCount} live applications
                      </p>
                    </div>

                    {/* Full CRUD Action Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#E5E7EB]">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setInspectCourse(opp)}
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        Details
                      </Button>
                      <SecondaryButton
                        type="button"
                        size="sm"
                        onClick={() => openEdit(opp)}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </SecondaryButton>
                      {opp.status === "open" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={togglingId === opp.id}
                          onClick={() => void handleQuickStatus(opp, "closed")}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5 text-[#D9702A]" />
                          Close
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={togglingId === opp.id}
                          onClick={() => void handleQuickStatus(opp, "open")}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-[#15803D]" />
                          Publish
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDuplicate(opp)}
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Duplicate
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-[#B91C1C]/30 text-[#B91C1C] hover:bg-[#FEF2F2]"
                        onClick={() => setDeleteTarget(opp)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                      {opp.status !== "draft" && (
                        <Button type="button" variant="ghost" size="sm" asChild>
                          <Link
                            href={`/opportunities/${opp.slug}`}
                            target="_blank"
                          >
                            <ExternalLink className="mr-1 h-3.5 w-3.5" />
                            Public
                          </Link>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Create / Edit Course Dialog */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Course" : "Post New Course"}
                </DialogTitle>
                <DialogDescription>
                  Complete all course details — saved directly to Neon
                  PostgreSQL and pushed live in real time.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField id="coord-course-title" label="Course Title" required>
                  <Input
                    id="coord-course-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Tech Sisters Full-Stack Bootcamp 2026"
                    required
                  />
                </FormField>

                <CoverFlyerPicker
                  id="coord-course-cover"
                  label="Course Cover Image"
                  value={coverImage}
                  onChange={setCoverImage}
                  previewTitle={title || "Course cover flyer"}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="coord-course-prog" label="Program" required>
                    <Select
                      value={programId}
                      onValueChange={(nextProgId) => {
                        setProgramId(nextProgId);
                        const firstAct = activities.find(
                          (a) => a.programId === nextProgId
                        );
                        if (firstAct) setActivityId(firstAct.id);
                      }}
                    >
                      <SelectTrigger id="coord-course-prog">
                        <SelectValue placeholder="Select program" />
                      </SelectTrigger>
                      <SelectContent>
                        {programs.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField
                    id="coord-course-act"
                    label="Program Activity / Track"
                    required
                  >
                    <Select value={activityId} onValueChange={setActivityId}>
                      <SelectTrigger id="coord-course-act">
                        <SelectValue placeholder="Select activity track" />
                      </SelectTrigger>
                      <SelectContent>
                        {programActivities.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="coord-course-cat" label="Category">
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="coord-course-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "Course",
                          "Bootcamp",
                          "Training",
                          "Workshop",
                          "School Session",
                          "Mentorship",
                        ].map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="coord-course-status" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        setStatus(
                          v as
                            | "draft"
                            | "open"
                            | "closing_soon"
                            | "closed"
                            | "coming_soon"
                        )
                      }
                    >
                      <SelectTrigger id="coord-course-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="closing_soon">
                          Closing Soon
                        </SelectItem>
                        <SelectItem value="coming_soon">Coming Soon</SelectItem>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField id="coord-course-mode" label="Delivery Mode">
                    <Select
                      value={mode}
                      onValueChange={(v) =>
                        setMode(v as "in_person" | "online" | "hybrid")
                      }
                    >
                      <SelectTrigger id="coord-course-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in_person">In-Person</SelectItem>
                        <SelectItem value="online">Online</SelectItem>
                        <SelectItem value="hybrid">Hybrid</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="coord-course-loc" label="Location">
                    <Input
                      id="coord-course-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="coord-course-deadline"
                    label="Application Deadline"
                    required
                  >
                    <Input
                      id="coord-course-deadline"
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="coord-course-start" label="Start Date">
                    <Input
                      id="coord-course-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="coord-course-agemin" label="Min Age">
                    <Input
                      id="coord-course-agemin"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                    />
                  </FormField>
                  <FormField id="coord-course-agemax" label="Max Age">
                    <Input
                      id="coord-course-agemax"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value)}
                    />
                  </FormField>
                  <FormField id="coord-course-gender" label="Gender Focus">
                    <Select
                      value={genderFocus}
                      onValueChange={(v) =>
                        setGenderFocus(v as "all" | "female")
                      }
                    >
                      <SelectTrigger id="coord-course-gender">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Youth (15–35)</SelectItem>
                        <SelectItem value="female">
                          Girls &amp; Young Women
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField
                  id="coord-course-summary"
                  label="Short Summary"
                  required
                >
                  <Textarea
                    id="coord-course-summary"
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Concise overview shown on course cards..."
                    required
                  />
                </FormField>

                <FormField
                  id="coord-course-desc"
                  label="Full Course Description & Curriculum"
                >
                  <Textarea
                    id="coord-course-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Detailed syllabus, learning outcomes, and schedule..."
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField
                    id="coord-course-elig"
                    label="Eligibility (1 per line)"
                  >
                    <Textarea
                      id="coord-course-elig"
                      rows={3}
                      value={eligibilityText}
                      onChange={(e) => setEligibilityText(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="coord-course-ben"
                    label="Benefits (1 per line)"
                  >
                    <Textarea
                      id="coord-course-ben"
                      rows={3}
                      value={benefitsText}
                      onChange={(e) => setBenefitsText(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="coord-course-req"
                    label="Requirements (1 per line)"
                  >
                    <Textarea
                      id="coord-course-req"
                      rows={3}
                      value={requirementsText}
                      onChange={(e) => setRequirementsText(e.target.value)}
                    />
                  </FormField>
                </div>

                {/* Online Self-Paced Course Lessons Builder */}
                <div className="space-y-3 rounded-[12px] border border-[#14265B]/15 bg-[#F8FAFC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#14265B]">
                        Online Course Lessons ({lessons.length})
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Applicants who create an account will study these
                        lessons directly in their online portal.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addLesson}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Add Lesson
                    </Button>
                  </div>

                  {lessons.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No lessons added yet. Click &ldquo;Add Lesson&rdquo; to
                      build online study modules.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {lessons.map((lesson, idx) => (
                        <div
                          key={lesson.id}
                          className="rounded-[10px] border border-[#E2E8F0] bg-white p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#D9702A] uppercase">
                              Lesson {idx + 1}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[#B91C1C] hover:bg-[#FEF2F2]"
                              onClick={() => removeLesson(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                              <Input
                                value={lesson.title}
                                onChange={(e) =>
                                  updateLesson(idx, { title: e.target.value })
                                }
                                placeholder="Lesson title"
                                className="h-9 text-xs"
                              />
                            </div>
                            <Input
                              value={lesson.duration ?? ""}
                              onChange={(e) =>
                                updateLesson(idx, { duration: e.target.value })
                              }
                              placeholder="Duration (e.g. 20 min)"
                              className="h-9 text-xs"
                            />
                          </div>
                          <Textarea
                            rows={3}
                            value={lesson.content}
                            onChange={(e) =>
                              updateLesson(idx, { content: e.target.value })
                            }
                            placeholder="Write the full lesson notes, reading material, or exercise instructions..."
                            className="text-xs"
                          />
                          <Input
                            value={lesson.resourceUrl ?? ""}
                            onChange={(e) =>
                              updateLesson(idx, {
                                resourceUrl: e.target.value,
                              })
                            }
                            placeholder="Optional video or reading URL (https://...)"
                            className="h-9 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton type="submit" loading={saving}>
                    {editing ? "Save Changes" : "Publish Course"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          {/* Inspect Course Details Dialog */}
          <Dialog
            open={Boolean(inspectCourse)}
            onOpenChange={(v) => {
              if (!v) setInspectCourse(null);
            }}
          >
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              {inspectCourse && (
                <>
                  <DialogHeader>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={inspectCourse.status} />
                      <span className="text-xs font-bold text-[#D9702A]">
                        {inspectCourse.programName}
                      </span>
                    </div>
                    <DialogTitle className="text-xl text-[#14265B]">
                      {inspectCourse.title}
                    </DialogTitle>
                    <DialogDescription>
                      {inspectCourse.summary}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 text-xs text-[#334155]">
                    <CoverFlyerBanner
                      src={inspectCourse.coverImageUrl}
                      alt={inspectCourse.title}
                      size="modal"
                    />
                    <div className="grid gap-2 sm:grid-cols-3 rounded-[10px] bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                      <div>
                        <p className="font-bold text-[#64748B]">Location</p>
                        <p className="font-semibold text-[#14265B]">
                          {inspectCourse.location}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Deadline</p>
                        <p className="font-semibold text-[#14265B]">
                          {formatDate(inspectCourse.deadline)}
                        </p>
                      </div>
                      <div>
                        <p className="font-bold text-[#64748B]">Applications</p>
                        <p className="font-semibold text-[#14265B]">
                          {inspectCourse.applicationCount}
                        </p>
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-[#14265B] mb-1">
                        Description
                      </p>
                      <p className="whitespace-pre-line leading-relaxed">
                        {inspectCourse.description}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-[#14265B] mb-1.5">
                        Online Study Modules (
                        {Array.isArray(inspectCourse.lessons)
                          ? inspectCourse.lessons.length
                          : 0}
                        )
                      </p>
                      {Array.isArray(inspectCourse.lessons) &&
                      inspectCourse.lessons.length > 0 ? (
                        <ul className="space-y-1.5">
                          {inspectCourse.lessons.map((l, idx) => (
                            <li
                              key={l.id}
                              className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                            >
                              <span className="font-bold text-[#14265B]">
                                {idx + 1}. {l.title}
                              </span>
                              {l.duration && (
                                <span className="ml-2 text-[#64748B]">
                                  ({l.duration})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[#64748B]">No modules added yet.</p>
                      )}
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setInspectCourse(null)}
                      >
                        Close
                      </Button>
                      <PrimaryButton
                        type="button"
                        size="sm"
                        onClick={() => {
                          const target = inspectCourse;
                          setInspectCourse(null);
                          openEdit(target);
                        }}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Edit Course
                      </PrimaryButton>
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>

          {/* Delete Confirmation Dialog */}
          <Dialog
            open={Boolean(deleteTarget)}
            onOpenChange={(v) => {
              if (!v) setDeleteTarget(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-[#B91C1C]">
                  Delete Course?
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to permanently delete{" "}
                  <strong>{deleteTarget?.title}</strong> from Neon PostgreSQL?
                  This will also remove it from the landing page and applicant
                  course portal immediately.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={deleting}
                  className="bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? "Deleting..." : "Delete Permanently"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
