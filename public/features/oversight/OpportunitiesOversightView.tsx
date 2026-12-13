"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DataTable } from "@/components/shared/DataTable";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { DEFAULT_COVER_FLYER } from "@/components/shared/CoverFlyerBanner";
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
import { Textarea } from "@/components/ui/textarea";
import { cmsService } from "@/lib/services";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Opportunity, RoleKey } from "@/types";

const DEFAULT_ELIGIBILITY =
  "Young Africans aged 15–35 committed to active preparation.";
const DEFAULT_BENEFITS =
  "Structured mentorship\nPractical skills workshops\nPeer community and networking";
const DEFAULT_REQUIREMENTS =
  "Completed online application\nMotivation statement\nValid ID or student card";

function parseLines(text: string, fallback: string[]): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : fallback;
}

export function OpportunitiesOversightView({
  role,
}: {
  role: Extract<RoleKey, "coordinator" | "admin" | "super_admin">;
}) {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { opportunities, programs, activities } = state.db;

  const coordinatorScope = React.useMemo(
    () =>
      role === "coordinator"
        ? getCoordinatorScope(state.db, actor?.id)
        : null,
    [role, state.db, actor?.id]
  );

  const availablePrograms =
    role === "coordinator" &&
    coordinatorScope &&
    coordinatorScope.programs.length > 0
      ? coordinatorScope.programs
      : programs;

  const visibleOpportunities =
    role === "coordinator" &&
    coordinatorScope &&
    coordinatorScope.programs.length > 0
      ? coordinatorScope.opportunities
      : opportunities;

  const pageTitle =
    role === "coordinator"
      ? availablePrograms.length === 1
        ? `${availablePrograms[0].shortName} Courses`
        : "Program Courses"
      : "Courses & Opportunities";

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Opportunity | null>(null);

  const [title, setTitle] = React.useState("");
  const [programId, setProgramId] = React.useState(
    availablePrograms[0]?.id ?? programs[0]?.id ?? ""
  );
  const [activityId, setActivityId] = React.useState(
    activities[0]?.id ?? "act_bootcamp"
  );
  const [category, setCategory] =
    React.useState<Opportunity["category"]>("Course");
  const [status, setStatus] = React.useState<Opportunity["status"]>("open");
  const [mode, setMode] = React.useState<Opportunity["mode"]>("in_person");
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)
  );
  const [startDate, setStartDate] = React.useState("");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [genderFocus, setGenderFocus] = React.useState<"all" | "female">("all");
  const [summary, setSummary] = React.useState("");
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [description, setDescription] = React.useState("");
  const [eligibilityText, setEligibilityText] =
    React.useState(DEFAULT_ELIGIBILITY);
  const [benefitsText, setBenefitsText] = React.useState(DEFAULT_BENEFITS);
  const [requirementsText, setRequirementsText] =
    React.useState(DEFAULT_REQUIREMENTS);
  const [saving, setSaving] = React.useState(false);

  const programActivities = React.useMemo(
    () => activities.filter((a) => a.programId === programId),
    [activities, programId]
  );

  const openNew = () => {
    const defaultProg = availablePrograms[0]?.id ?? programs[0]?.id ?? "";
    const firstAct =
      activities.find((a) => a.programId === defaultProg)?.id ??
      activities[0]?.id ??
      "act_bootcamp";
    setEditing(null);
    setTitle("");
    setProgramId(defaultProg);
    setActivityId(firstAct);
    setCategory("Course");
    setStatus("open");
    setMode("in_person");
    setLocation("Kigali, Rwanda");
    setDeadline(new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10));
    setStartDate("");
    setAgeMin("15");
    setAgeMax("35");
    setGenderFocus(defaultProg === "prg_girls_initiative" ? "female" : "all");
    setSummary("");
    setCoverImage(DEFAULT_COVER_FLYER);
    setDescription("");
    setEligibilityText(DEFAULT_ELIGIBILITY);
    setBenefitsText(DEFAULT_BENEFITS);
    setRequirementsText(DEFAULT_REQUIREMENTS);
    setOpen(true);
  };

  const openEdit = (opp: Opportunity) => {
    setEditing(opp);
    setTitle(opp.title);
    setProgramId(opp.programId);
    setActivityId(opp.activityId);
    setCategory(opp.category);
    setStatus(opp.status);
    setMode(opp.mode);
    setLocation(opp.location);
    setDeadline(opp.deadline.slice(0, 10));
    setStartDate(opp.startDate ? opp.startDate.slice(0, 10) : "");
    setAgeMin(String(opp.ageMin));
    setAgeMax(String(opp.ageMax));
    setGenderFocus(opp.genderFocus ?? "all");
    setSummary(opp.summary);
    setCoverImage(opp.coverImage ?? DEFAULT_COVER_FLYER);
    setDescription(opp.description);
    setEligibilityText(opp.eligibility.join("\n"));
    setBenefitsText(opp.benefits.join("\n"));
    setRequirementsText(opp.requirements.join("\n"));
    setOpen(true);
  };

  const handleProgramChange = (nextProgId: string) => {
    setProgramId(nextProgId);
    const matchedAct = activities.find((a) => a.programId === nextProgId);
    if (matchedAct) setActivityId(matchedAct.id);
    if (nextProgId === "prg_girls_initiative") {
      setGenderFocus("female");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !title.trim() || !summary.trim()) {
      toast.error("Title and summary are required.");
      return;
    }
    const matchingAct =
      activityId ||
      activities.find((a) => a.programId === programId)?.id ||
      "act_bootcamp";
    setSaving(true);
    try {
      await cmsService.saveOpportunity(
        {
          id: editing?.id,
          slug: editing?.slug,
          title: title.trim(),
          programId,
          activityId: matchingAct,
          category,
          status,
          mode,
          location: location.trim() || "Kigali, Rwanda",
          deadline: `${deadline}T23:59:59Z`,
          startDate: startDate ? `${startDate}T09:00:00Z` : undefined,
          summary: summary.trim(),
          coverImage: coverImage || DEFAULT_COVER_FLYER,
          description: description.trim() || summary.trim(),
          eligibility: parseLines(eligibilityText, [DEFAULT_ELIGIBILITY]),
          benefits: parseLines(benefitsText, DEFAULT_BENEFITS.split("\n")),
          requirements: parseLines(
            requirementsText,
            DEFAULT_REQUIREMENTS.split("\n")
          ),
          ageMin: Math.max(15, Number(ageMin) || 15),
          ageMax: Math.min(35, Math.max(15, Number(ageMax) || 35)),
          genderFocus,
          opensAt: editing?.opensAt ?? new Date().toISOString(),
        },
        actor.id
      );
      toast.success(
        editing
          ? "Course updated and synced to public program & opportunities pages."
          : "Course posted! Now live on public program & opportunities pages."
      );
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Opportunity>[] = [
    { accessorKey: "title", header: "Title" },
    {
      id: "program",
      header: "Program",
      accessorFn: (o) =>
        programs.find((p) => p.id === o.programId)?.shortName ?? "Songa",
    },
    { accessorKey: "category", header: "Category" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "deadline",
      header: "Deadline",
      cell: ({ row }) => formatDate(row.original.deadline),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => openEdit(row.original)}
          >
            Edit
          </Button>
          {row.original.status !== "draft" && (
            <Button type="button" variant="outline" size="sm" asChild>
              <Link
                href={`/opportunities/${row.original.slug}`}
                target="_blank"
              >
                <ExternalLink className="mr-1 h-3.5 w-3.5" />
                Public View
              </Link>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardRouteGuard allowedRole={role}>
      <DashboardShell role={role} pageTitle={pageTitle}>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Courses and opportunities published here (non-Draft) immediately
              appear on the public program catalog and /opportunities pages with
              their cover image and full details.
            </p>
            <PrimaryButton type="button" size="sm" onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" />
              Post New Course
            </PrimaryButton>
          </div>

          <DataTable
            data={visibleOpportunities}
            columns={columns}
            compact={state.compactTables}
            searchPlaceholder="Search courses & opportunities..."
          />

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Course / Opportunity" : "Post New Course"}
                </DialogTitle>
                <DialogDescription>
                  Fill in all course details — cover image, dates, location,
                  eligibility, benefits, and requirements — shown to applicants.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <FormField id="ov-opp-title" label="Course / Opportunity Title" required>
                  <Input
                    id="ov-opp-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Songa Tech Sisters Cohort 2027"
                    required
                  />
                </FormField>

                <CoverFlyerPicker
                  id="ov-opp-cover"
                  label="Opportunity / Course Cover Image"
                  value={coverImage}
                  onChange={setCoverImage}
                  previewTitle={title || "Course or opportunity flyer"}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="ov-opp-prog" label="Program">
                    <Select
                      value={programId}
                      onValueChange={handleProgramChange}
                    >
                      <SelectTrigger id="ov-opp-prog">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availablePrograms.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="ov-opp-act" label="Program Activity">
                    <Select value={activityId} onValueChange={setActivityId}>
                      <SelectTrigger id="ov-opp-act">
                        <SelectValue />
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
                  <FormField id="ov-opp-cat" label="Category">
                    <Select
                      value={category}
                      onValueChange={(v) =>
                        setCategory(v as Opportunity["category"])
                      }
                    >
                      <SelectTrigger id="ov-opp-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "Course",
                          "Bootcamp",
                          "Training",
                          "School Session",
                          "Mentorship",
                          "Volunteer",
                          "Course",
                        ].map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="ov-opp-stat" label="Publication Status">
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        setStatus(v as Opportunity["status"])
                      }
                    >
                      <SelectTrigger id="ov-opp-stat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open (Public)</SelectItem>
                        <SelectItem value="closing_soon">
                          Closing Soon (Public)
                        </SelectItem>
                        <SelectItem value="coming_soon">
                          Coming in 2027 (Public)
                        </SelectItem>
                        <SelectItem value="closed">Closed (Public)</SelectItem>
                        <SelectItem value="draft">Draft (Hidden)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="ov-opp-mode" label="Delivery Mode">
                    <Select
                      value={mode}
                      onValueChange={(v) => setMode(v as Opportunity["mode"])}
                    >
                      <SelectTrigger id="ov-opp-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in_person">In person</SelectItem>
                        <SelectItem value="online">Online</SelectItem>
                        <SelectItem value="hybrid">Hybrid</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="ov-opp-loc" label="Location">
                    <Input
                      id="ov-opp-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ov-opp-dl" label="Application Deadline">
                    <Input
                      id="ov-opp-dl"
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ov-opp-sd" label="Start Date (Optional)">
                    <Input
                      id="ov-opp-sd"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="ov-opp-amin" label="Min Age">
                    <Input
                      id="ov-opp-amin"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ov-opp-amax" label="Max Age">
                    <Input
                      id="ov-opp-amax"
                      type="number"
                      min={15}
                      max={35}
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ov-opp-gf" label="Participant Focus">
                    <Select
                      value={genderFocus}
                      onValueChange={(v) =>
                        setGenderFocus(v as "all" | "female")
                      }
                    >
                      <SelectTrigger id="ov-opp-gf">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Young Men & Women</SelectItem>
                        <SelectItem value="female">
                          Girls & Young Women
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="ov-opp-sum" label="Short Summary" required>
                  <Input
                    id="ov-opp-sum"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Concise summary shown on cards..."
                    required
                  />
                </FormField>

                <FormField id="ov-opp-desc" label="Full Description" required>
                  <Textarea
                    id="ov-opp-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Detailed explanation of this opportunity, schedule, and goals..."
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField
                    id="ov-opp-elig"
                    label="Eligibility"
                    hint="One point per line"
                  >
                    <Textarea
                      id="ov-opp-elig"
                      rows={4}
                      value={eligibilityText}
                      onChange={(e) => setEligibilityText(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="ov-opp-ben"
                    label="Benefits"
                    hint="One point per line"
                  >
                    <Textarea
                      id="ov-opp-ben"
                      rows={4}
                      value={benefitsText}
                      onChange={(e) => setBenefitsText(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="ov-opp-req"
                    label="Requirements"
                    hint="One point per line"
                  >
                    <Textarea
                      id="ov-opp-req"
                      rows={4}
                      value={requirementsText}
                      onChange={(e) => setRequirementsText(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save & Publish Opportunity"}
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
