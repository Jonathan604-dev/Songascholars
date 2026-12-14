"use client";

import * as React from "react";
import Link from "next/link";
import { Briefcase, Calendar, MapPin, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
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
import { Textarea } from "@/components/ui/textarea";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getCoordinatorPortalBaseRoute } from "@/lib/config/roles.config";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate, slugify } from "@/lib/utils/formatters";
import type { Program } from "@/types";

export default function CoordinatorProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, user?.id),
    [state.db, user?.id]
  );
  const portalBase = getCoordinatorPortalBaseRoute(user, state.db.programs);

  const [courseModalOpen, setCourseModalOpen] = React.useState(false);
  const [targetProgram, setTargetProgram] = React.useState<Program | null>(null);
  const [savingCourse, setSavingCourse] = React.useState(false);

  const [activityId, setActivityId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("Course / Training");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<"in_person" | "online" | "hybrid">("in_person");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [status, setStatus] = React.useState<"open" | "coming_soon" | "draft">("open");

  const openPostCourseModal = (program: Program) => {
    const acts = scope.activities.filter((a) => a.programId === program.id);
    setTargetProgram(program);
    setActivityId(acts[0]?.id ?? "");
    setTitle("");
    setCategory(
      program.slug === "girls-initiative" ? "Girls Initiative Course" : "Leadership Course"
    );
    setSummary("");
    setDescription("");
    setLocation("Kigali, Rwanda");
    setMode("in_person");
    setAgeMin("15");
    setAgeMax("35");
    setStatus("open");
    setCourseModalOpen(true);
  };

  const handlePostCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProgram || !activityId || !title.trim() || !summary.trim() || !description.trim()) {
      toast.error("Please fill in activity, title, summary, and full description.");
      return;
    }
    setSavingCourse(true);
    try {
      const slug = `${slugify(title)}-${Date.now().toString().slice(-5)}`;
      const nowIso = new Date().toISOString();
      const deadlineIso = new Date(`${deadline}T23:59:59.000Z`).toISOString();

      await liveCoordinatorApi.createOpportunity({
        slug,
        title: title.trim(),
        programId: targetProgram.id,
        activityId,
        category: category.trim() || "Course",
        summary: summary.trim(),
        description: description.trim(),
        eligibility: [
          `Open to applicants aged ${ageMin}–${ageMax}`,
          targetProgram.slug === "girls-initiative"
            ? "Young women and girls across Africa"
            : "Young African scholars committed to leadership",
        ],
        benefits: ["Hands-on mentorship", "Certificate of completion"],
        requirements: ["Completed Songa applicant profile"],
        ageMin: Math.max(15, Math.min(35, Number(ageMin) || 15)),
        ageMax: Math.max(15, Math.min(35, Number(ageMax) || 35)),
        genderFocus: targetProgram.slug === "girls-initiative" ? "female" : "all",
        location: location.trim() || "Kigali, Rwanda",
        mode,
        opensAt: nowIso,
        deadline: deadlineIso,
        status,
      });

      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");

      // Immediately refresh coordinator workspace in store
      if (user?.id) {
        const ws = await liveCoordinatorApi.getWorkspace<Record<string, unknown>>(user.id, true);
        if (ws && Array.isArray(ws.opportunities)) {
          useDemoStore.getState().updateDb((prev) => ({
            ...prev,
            opportunities: ws.opportunities as typeof prev.opportunities,
          }));
        }
      }

      toast.success(`Course posted under ${targetProgram.name}!`);
      setCourseModalOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not post course to database."
      );
    } finally {
      setSavingCourse(false);
    }
  };

  const targetActivities = targetProgram
    ? scope.activities.filter((a) => a.programId === targetProgram.id)
    : [];

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Assigned Programs">
        {scope.programs.length === 0 ? (
          <EmptyState
            title="No assigned programs"
            description="Programs assigned to your coordinator profile will appear here."
          />
        ) : (
          <div className="space-y-8">
            {scope.programs.map((program) => {
              const progActs = scope.activities.filter(
                (a) => a.programId === program.id
              );
              const progCohorts = scope.cohorts.filter((c) =>
                progActs.some((a) => a.id === c.activityId)
              );
              const progOpps = scope.opportunities.filter(
                (o) => o.programId === program.id
              );

              return (
                <Card
                  key={program.id}
                  className="border-t-4 border-t-[#EF863E]"
                >
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <CardTitle className="text-2xl">{program.name}</CardTitle>
                        <StatusBadge status={program.status} />
                      </div>
                      <PrimaryButton
                        size="sm"
                        onClick={() => openPostCourseModal(program)}
                        disabled={progActs.length === 0}
                        className="gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Post Course / Opportunity</span>
                      </PrimaryButton>
                    </div>
                    <p className="text-sm text-[#64748B]">{program.mission}</p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Posted Courses & Opportunities */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Posted Courses &amp; Opportunities ({progOpps.length})
                      </h3>
                      {progOpps.length === 0 ? (
                        <div className="rounded-[10px] border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                          No courses posted yet. Click{" "}
                          <strong>Post Course / Opportunity</strong> to publish one
                          under <strong>{program.name}</strong>.
                        </div>
                      ) : (
                        <div className="grid gap-3 md:grid-cols-2">
                          {progOpps.map((opp) => (
                            <div
                              key={opp.id}
                              className="rounded-[10px] border border-[#E5E7EB] bg-white p-4 space-y-1.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-serif text-sm font-bold text-[#14265B]">
                                  {opp.title}
                                </span>
                                <StatusBadge status={opp.status} />
                              </div>
                              <p className="text-[#64748B] line-clamp-2">
                                {opp.summary}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 pt-1 text-[#475569]">
                                <span className="inline-flex items-center gap-1">
                                  <Briefcase className="h-3.5 w-3.5 text-[#EF863E]" />
                                  {opp.category}
                                </span>
                                {opp.deadline && (
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                                    Due {formatDate(opp.deadline)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Program Activities */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Program Activities ({progActs.length})
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {progActs.map((act) => (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-3 text-sm"
                          >
                            <div>
                              <p className="font-bold text-[#14265B]">
                                {act.name}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {act.description}
                              </p>
                            </div>
                            <StatusBadge
                              status={
                                act.status === "planned"
                                  ? "planned"
                                  : act.status
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Cohorts */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                        Cohorts &amp; Key Dates ({progCohorts.length})
                      </h3>
                      <div className="grid gap-3 md:grid-cols-2">
                        {progCohorts.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-[10px] border border-[#E5E7EB] bg-white p-4 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif text-sm font-bold text-[#14265B]">
                                {c.name}
                              </span>
                              <StatusBadge status={c.status} />
                            </div>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                              {formatDate(c.startDate)} – {formatDate(c.endDate)}
                            </p>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                              {c.location}
                            </p>
                            <p className="flex items-center gap-1.5 text-[#64748B]">
                              <Users className="h-3.5 w-3.5 text-[#EF863E]" />
                              {c.participantIds.length} / {c.capacity} enrolled
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <SecondaryButton size="sm" asChild>
                        <Link href={`${portalBase}/applications`}>
                          Applications
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href={`${portalBase}/participants`}>
                          Participants
                        </Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href={`${portalBase}/reports`}>Program Reports</Link>
                      </SecondaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link
                          href={
                            program.slug === "girls-initiative"
                              ? "/programs/girls-initiative"
                              : "/programs/leadership-academy"
                          }
                        >
                          View Public Program Page
                        </Link>
                      </SecondaryButton>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Post Course / Opportunity Modal */}
        <Dialog open={courseModalOpen} onOpenChange={setCourseModalOpen}>
          <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-[#14265B]">
                Post Course / Opportunity
              </DialogTitle>
              <DialogDescription>
                Publishes directly to Neon PostgreSQL under{" "}
                <strong>{targetProgram?.name}</strong> and appears on its public
                program page and Opportunities feed.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handlePostCourse} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="opp-act" label="Program Activity" required>
                  <Select value={activityId} onValueChange={setActivityId}>
                    <SelectTrigger id="opp-act">
                      <SelectValue placeholder="Select activity" />
                    </SelectTrigger>
                    <SelectContent>
                      {targetActivities.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="opp-cat" label="Category" required>
                  <Input
                    id="opp-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <FormField id="opp-title" label="Course / Opportunity Title" required>
                <Input
                  id="opp-title"
                  placeholder="e.g. Executive Leadership & Public Speaking Cohort"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </FormField>

              <FormField id="opp-summary" label="Short Summary" required>
                <Input
                  id="opp-summary"
                  placeholder="One-sentence summary shown on cards"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  required
                />
              </FormField>

              <FormField id="opp-desc" label="Full Description" required>
                <Textarea
                  id="opp-desc"
                  rows={3}
                  placeholder="Describe curriculum, schedule, and expected outcomes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="opp-loc" label="Location" required>
                  <Input
                    id="opp-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    required
                  />
                </FormField>

                <FormField id="opp-mode" label="Delivery Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) =>
                      setMode(v as "in_person" | "online" | "hybrid")
                    }
                  >
                    <SelectTrigger id="opp-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_person">In-Person</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="opp-status" label="Status">
                  <Select
                    value={status}
                    onValueChange={(v) =>
                      setStatus(v as "open" | "coming_soon" | "draft")
                    }
                  >
                    <SelectTrigger id="opp-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="coming_soon">Coming Soon</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="opp-deadline" label="Deadline" required>
                  <Input
                    id="opp-deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="opp-min" label="Min Age">
                  <Input
                    id="opp-min"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMin}
                    onChange={(e) => setAgeMin(e.target.value)}
                  />
                </FormField>
                <FormField id="opp-max" label="Max Age">
                  <Input
                    id="opp-max"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMax}
                    onChange={(e) => setAgeMax(e.target.value)}
                  />
                </FormField>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCourseModalOpen(false)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingCourse}>
                  Publish Course
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
