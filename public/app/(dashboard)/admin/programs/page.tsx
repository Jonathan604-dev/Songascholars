"use client";

import { kigaliEndOfDayIso } from "@/lib/utils/formatters";
import * as React from "react";
import { BookOpen, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { DEFAULT_COVER_FLYER } from "@/components/shared/CoverFlyerBanner";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { cmsService, operationsService } from "@/lib/services";
import { useDepartmentDb } from "@/features/departments/useDepartment";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { Opportunity, Program } from "@/types";

export default function AdminProgramsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const { programs, activities, cohorts, enrollments, users } = useDepartmentDb();

  const programIdByCohortId = React.useMemo(() => {
    const actMap = new Map(activities.map((a) => [a.id, a.programId]));
    return new Map(
      cohorts.map((c) => [c.id, actMap.get(c.activityId) ?? ""])
    );
  }, [activities, cohorts]);

  const [editOpen, setEditOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Program | null>(null);
  const [name, setName] = React.useState("");
  const [shortName, setShortName] = React.useState("");
  const [audience, setAudience] = React.useState("Young Africans aged 15–35");
  const [mission, setMission] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<Program["status"]>("active");
  const [saving, setSaving] = React.useState(false);

  const [participantsModalProg, setParticipantsModalProg] =
    React.useState<Program | null>(null);

  const [courseOpen, setCourseOpen] = React.useState(false);
  const [courseProgramId, setCourseProgramId] = React.useState(
    programs[0]?.id ?? "prg_leadership_academy"
  );
  const [courseTitle, setCourseTitle] = React.useState("");
  const [courseCategory, setCourseCategory] =
    React.useState<Opportunity["category"]>("Course");
  const [courseStatus, setCourseStatus] =
    React.useState<Opportunity["status"]>("draft");
  const [courseMode, setCourseMode] =
    React.useState<Opportunity["mode"]>("in_person");
  const [courseLocation, setCourseLocation] = React.useState("Kigali, Rwanda");
  const [courseDeadline, setCourseDeadline] = React.useState(() =>
    new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)
  );
  const [courseStartDate, setCourseStartDate] = React.useState("");
  const [courseAgeMin, setCourseAgeMin] = React.useState("15");
  const [courseAgeMax, setCourseAgeMax] = React.useState("35");
  const [courseSummary, setCourseSummary] = React.useState("");
  const [courseCoverImage, setCourseCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [courseDescription, setCourseDescription] = React.useState("");
  const [courseEligibility, setCourseEligibility] = React.useState(
    "Young Africans aged 15–35 committed to active preparation."
  );
  const [courseBenefits, setCourseBenefits] = React.useState(
    "Structured mentorship\nPractical skills workshops\nPeer community and networking"
  );
  const [courseRequirements, setCourseRequirements] = React.useState(
    "Completed online application\nMotivation statement\nValid ID or student card"
  );
  const [savingCourse, setSavingCourse] = React.useState(false);

  const openNewCourse = (targetProgramId?: string) => {
    setCourseProgramId(targetProgramId ?? programs[0]?.id ?? "prg_leadership_academy");
    setCourseTitle("");
    setCourseCategory("Course");
    setCourseStatus("draft");
    setCourseMode("in_person");
    setCourseLocation("Kigali, Rwanda");
    setCourseDeadline(new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10));
    setCourseStartDate("");
    setCourseAgeMin("15");
    setCourseAgeMax("35");
    setCourseSummary("");
    setCourseCoverImage(DEFAULT_COVER_FLYER);
    setCourseDescription("");
    setCourseEligibility("Young Africans aged 15–35 committed to active preparation.");
    setCourseBenefits(
      "Structured mentorship\nPractical skills workshops\nPeer community and networking"
    );
    setCourseRequirements(
      "Completed online application\nMotivation statement\nValid ID or student card"
    );
    setCourseOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !courseProgramId || !courseTitle.trim() || !courseSummary.trim()) {
      toast.error("Program, course title, and summary are required.");
      return;
    }
    const splitLines = (text: string, fallback: string[]) => {
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      return lines.length > 0 ? lines : fallback;
    };

    setSavingCourse(true);
    try {
      const activityType =
        courseCategory === "Bootcamp"
          ? "bootcamp"
          : courseCategory === "Training"
            ? "training"
            : courseCategory === "School Session"
              ? "school_sessions"
              : "course";

      const createdAct = await operationsService.createActivity(
        {
          programId: courseProgramId,
          name: courseTitle.trim(),
          description: courseSummary.trim(),
          status: courseStatus === "coming_soon" ? "planned" : "active",
          plannedYear: courseStatus === "coming_soon" ? 2027 : undefined,
          type: activityType,
        },
        actor.id
      );

      await cmsService.saveOpportunity(
        {
          title: courseTitle.trim(),
          programId: courseProgramId,
          activityId: createdAct.id,
          category: courseCategory,
          status: courseStatus,
          mode: courseMode,
          location: courseLocation.trim() || "Kigali, Rwanda",
          opensAt: new Date().toISOString(),
          deadline: kigaliEndOfDayIso(courseDeadline),
          startDate: courseStartDate ? `${courseStartDate}T09:00:00Z` : undefined,
          ageMin: Math.max(15, Number(courseAgeMin) || 15),
          ageMax: Math.min(35, Math.max(15, Number(courseAgeMax) || 35)),
          genderFocus:
            courseProgramId === "prg_girls_initiative" ? "female" : "all",
          summary: courseSummary.trim(),
          coverImage: courseCoverImage || DEFAULT_COVER_FLYER,
          description: courseDescription.trim() || courseSummary.trim(),
          eligibility: splitLines(courseEligibility, [
            "Young Africans aged 15–35 committed to active preparation.",
          ]),
          benefits: splitLines(courseBenefits, [
            "Structured mentorship",
            "Practical skills workshops",
          ]),
          requirements: splitLines(courseRequirements, [
            "Completed online application",
            "Motivation statement",
          ]),
        },
        actor.id
      );

      const prog = programs.find((p) => p.id === courseProgramId);
      toast.success(
        courseStatus === "coming_soon"
          ? `Announced as coming soon under ${prog?.shortName ?? "the program"}.`
          : `Draft saved under ${prog?.shortName ?? "the program"}. Add its class and lessons under Courses, then publish it.`
      );
      setCourseOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSavingCourse(false);
    }
  };

  const openNew = () => {
    setEditing(null);
    setName("");
    setShortName("");
    setAudience("Young Africans aged 15–35");
    setMission("");
    setDescription("");
    setStatus("active");
    setEditOpen(true);
  };

  const openEdit = (p: Program) => {
    setEditing(p);
    setName(p.name);
    setShortName(p.shortName);
    setAudience(p.audience);
    setMission(p.mission);
    setDescription(p.description);
    setStatus(p.status);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !name.trim() || !mission.trim()) {
      toast.error("Program name and mission are required.");
      return;
    }
    setSaving(true);
    try {
      await operationsService.saveProgram(
        {
          id: editing?.id,
          name: name.trim(),
          shortName: shortName.trim() || name.trim(),
          audience: audience.trim(),
          mission: mission.trim(),
          description: description.trim(),
          status,
        },
        actor.id
      );
      // A new program belongs to no chosen department, so show all of them again.
      if (!editing) state.setDepartmentId(null);
      toast.success(
        editing
          ? "Program updated across public and staff portals."
          : "New program created across platform."
      );
      setEditOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const modalParticipants = React.useMemo(() => {
    if (!participantsModalProg) return [];
    const ids = new Set(
      enrollments
        .filter((e) => programIdByCohortId.get(e.cohortId) === participantsModalProg.id)
        .map((e) => e.participantId)
    );
    return users.filter((u) => ids.has(u.id));
  }, [enrollments, participantsModalProg, programIdByCohortId, users]);

  return (
    <DashboardRouteGuard allowedRole="admin">
      <DashboardShell role="admin" pageTitle="Program Management">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Create and manage Songa Scholars Foundation programs, courses,
              descriptions, status, and enrolled participant rosters.
            </p>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton
                type="button"
                tone="dark"
                onClick={() => openNewCourse()}
              >
                <BookOpen className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Post Course
              </SecondaryButton>
              <PrimaryButton type="button" onClick={openNew}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Create Program
              </PrimaryButton>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {programs.map((prog) => {
              const progActivities = activities.filter(
                (a) => a.programId === prog.id
              );
              const enrolledCount = enrollments.filter(
                (e) => programIdByCohortId.get(e.cohortId) === prog.id
              ).length;
              return (
                <Card key={prog.id} className="border-t-4 border-t-[#14265B]">
                  <CardHeader className="flex flex-row items-start justify-between gap-2">
                    <div>
                      <CardTitle>{prog.name}</CardTitle>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Audience: {prog.audience}
                      </p>
                    </div>
                    <StatusBadge status={prog.status} />
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <p className="font-medium text-[#14265B]">{prog.mission}</p>
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      {prog.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {progActivities.map((act) => (
                        <Badge
                          key={act.id}
                          variant={
                            act.status === "planned" ? "orange" : "neutral"
                          }
                        >
                          {act.name}
                          {act.status === "planned" ? " (2027)" : ""}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <span className="text-xs font-semibold text-[#64748B]">
                        {enrolledCount} enrolled participant(s)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openNewCourse(prog.id)}
                        >
                          <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                          Post Course
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setParticipantsModalProg(prog)}
                        >
                          <Users className="mr-1.5 h-3.5 w-3.5" />
                          Participants
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEdit(prog)}
                        >
                          Edit Program
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editing ? "Edit Program" : "Create New Program"}
                </DialogTitle>
                <DialogDescription>
                  Updates immediately propagate to public pages, opportunity
                  filters, and coordinator views.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-prg-name" label="Program Name" required>
                    <Input
                      id="adm-prg-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-prg-short" label="Short Name">
                    <Input
                      id="adm-prg-short"
                      value={shortName}
                      onChange={(e) => setShortName(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="adm-prg-aud" label="Target Audience" required>
                    <Input
                      id="adm-prg-aud"
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      required
                    />
                  </FormField>
                  <FormField id="adm-prg-stat" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as Program["status"])}
                    >
                      <SelectTrigger id="adm-prg-stat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="planned">
                          Planned (2027)
                        </SelectItem>
                        <SelectItem value="archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField id="adm-prg-mis" label="Mission Statement" required>
                  <Input
                    id="adm-prg-mis"
                    value={mission}
                    onChange={(e) => setMission(e.target.value)}
                    required
                  />
                </FormField>

                <FormField id="adm-prg-desc" label="Description" required>
                  <Textarea
                    id="adm-prg-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </FormField>

                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setEditOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Program"}
                  </PrimaryButton>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog
            open={Boolean(participantsModalProg)}
            onOpenChange={(next) => !next && setParticipantsModalProg(null)}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  Enrolled Participants — {participantsModalProg?.name}
                </DialogTitle>
                <DialogDescription>
                  Participants enrolled across cohorts of this program.
                </DialogDescription>
              </DialogHeader>
              {modalParticipants.length === 0 ? (
                <p className="py-4 text-sm text-[#64748B]">
                  No participants enrolled yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5E7EB] text-sm">
                  {modalParticipants.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="font-medium text-[#14265B]">
                        {p.firstName} {p.lastName}
                      </span>
                      <span className="text-xs text-[#64748B]">{p.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={courseOpen} onOpenChange={setCourseOpen}>
            <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Post Course to Program</DialogTitle>
                <DialogDescription>
                  Publish a course with full curriculum, eligibility, schedule,
                  and benefits. It immediately appears on the program page and
                  public opportunities directory with Apply access.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveCourse} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="adm-crs-prog" label="Program" required>
                    <Select
                      value={courseProgramId}
                      onValueChange={setCourseProgramId}
                    >
                      <SelectTrigger id="adm-crs-prog">
                        <SelectValue />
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
                  <FormField id="adm-crs-title" label="Course Title" required>
                    <Input
                      id="adm-crs-title"
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      placeholder="e.g. Ethical Leadership Foundations"
                      required
                    />
                  </FormField>
                </div>

                <CoverFlyerPicker
                  id="adm-crs-cover"
                  label="Course Cover / Flyer Image"
                  value={courseCoverImage}
                  onChange={setCourseCoverImage}
                  previewTitle={courseTitle || "Course flyer preview"}
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="adm-crs-cat" label="Category">
                    <Select
                      value={courseCategory}
                      onValueChange={(v) =>
                        setCourseCategory(v as Opportunity["category"])
                      }
                    >
                      <SelectTrigger id="adm-crs-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "Course",
                          "Bootcamp",
                          "Training",
                          "Mentorship",
                          "School Session",
                        ].map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="adm-crs-stat" label="Status">
                    <Select
                      value={courseStatus}
                      onValueChange={(v) =>
                        setCourseStatus(v as Opportunity["status"])
                      }
                    >
                      <SelectTrigger id="adm-crs-stat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">Draft (hidden)</SelectItem>
                        <SelectItem value="coming_soon">Coming soon (public)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="adm-crs-mode" label="Delivery Mode">
                    <Select
                      value={courseMode}
                      onValueChange={(v) =>
                        setCourseMode(v as Opportunity["mode"])
                      }
                    >
                      <SelectTrigger id="adm-crs-mode">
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
                  <FormField id="adm-crs-loc" label="Location">
                    <Input
                      id="adm-crs-loc"
                      value={courseLocation}
                      onChange={(e) => setCourseLocation(e.target.value)}
                    />
                  </FormField>
                  <FormField id="adm-crs-dl" label="Application Deadline">
                    <Input
                      id="adm-crs-dl"
                      type="date"
                      value={courseDeadline}
                      onChange={(e) => setCourseDeadline(e.target.value)}
                    />
                  </FormField>
                  <FormField id="adm-crs-sd" label="Course Start Date">
                    <Input
                      id="adm-crs-sd"
                      type="date"
                      value={courseStartDate}
                      onChange={(e) => setCourseStartDate(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="adm-crs-amin" label="Min Age">
                    <Input
                      id="adm-crs-amin"
                      type="number"
                      min={15}
                      max={35}
                      value={courseAgeMin}
                      onChange={(e) => setCourseAgeMin(e.target.value)}
                    />
                  </FormField>
                  <FormField id="adm-crs-amax" label="Max Age">
                    <Input
                      id="adm-crs-amax"
                      type="number"
                      min={15}
                      max={35}
                      value={courseAgeMax}
                      onChange={(e) => setCourseAgeMax(e.target.value)}
                    />
                  </FormField>
                </div>

                <FormField id="adm-crs-sum" label="Course Summary" required>
                  <Input
                    id="adm-crs-sum"
                    value={courseSummary}
                    onChange={(e) => setCourseSummary(e.target.value)}
                    placeholder="Short overview shown on course cards"
                    required
                  />
                </FormField>

                <FormField
                  id="adm-crs-desc"
                  label="Full Course Description & Modules"
                  required
                >
                  <Textarea
                    id="adm-crs-desc"
                    rows={3}
                    value={courseDescription}
                    onChange={(e) => setCourseDescription(e.target.value)}
                    placeholder="Detailed syllabus, topics covered, and learning format"
                    required
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField
                    id="adm-crs-elig"
                    label="Eligibility (one per line)"
                  >
                    <Textarea
                      id="adm-crs-elig"
                      rows={3}
                      value={courseEligibility}
                      onChange={(e) => setCourseEligibility(e.target.value)}
                    />
                  </FormField>
                  <FormField id="adm-crs-ben" label="Benefits (one per line)">
                    <Textarea
                      id="adm-crs-ben"
                      rows={3}
                      value={courseBenefits}
                      onChange={(e) => setCourseBenefits(e.target.value)}
                    />
                  </FormField>
                  <FormField
                    id="adm-crs-req"
                    label="Requirements (one per line)"
                  >
                    <Textarea
                      id="adm-crs-req"
                      rows={3}
                      value={courseRequirements}
                      onChange={(e) => setCourseRequirements(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => setCourseOpen(false)}
                  >
                    Cancel
                  </SecondaryButton>
                  <PrimaryButton type="submit" disabled={savingCourse}>
                    {savingCourse ? "Publishing..." : "Publish Course"}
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
