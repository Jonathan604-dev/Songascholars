"use client";

import * as React from "react";
import {
  BookOpen,
  Plus,
  Settings,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { CoverFlyerPicker } from "@/components/forms/CoverFlyerPicker";
import { DEFAULT_COVER_FLYER } from "@/components/shared/CoverFlyerBanner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { slugify } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import type { Program, ProgramActivity, Cohort } from "@/types";

export interface ManagedCourseRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  programId: string;
  programName: string;
  activityId: string;
  activityName: string;
  category: string;
  summary: string;
  description: string;
  location: string;
  mode: string;
  ageMin: number;
  ageMax: number;
  deadline: string;
  startDate: string;
  status: string;
  publishStatus: string;
  coverImage: string | null;
  requirements: string[];
  courseMeta: Record<string, unknown>;
  applicationsCount: number;
  enrolledLearners: number;
  averageCompletionPercent: number;
  createdAt: string;
  updatedAt: string;
}

interface DraftChapterLesson {
  tempId: string;
  moduleName: string;
  title: string;
  type: "video" | "pdf" | "slides" | "document" | "link";
  url: string;
  durationMinutes: string;
  description: string;
}

function splitLines(val: string): string[] {
  return val
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface CourseEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  program: Program | null;
  activities: ProgramActivity[];
  cohorts: Cohort[];
  editingCourse: ManagedCourseRecord | null;
  onSaved: () => Promise<void>;
}

export function CourseEditorModal({
  open,
  onOpenChange,
  program,
  activities,
  cohorts,
  editingCourse,
  onSaved,
}: CourseEditorModalProps) {
  const [tab, setTab] = React.useState<"basic" | "settings" | "chapters">("basic");
  const [saving, setSaving] = React.useState(false);

  // Basic Info
  const [activityId, setActivityId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [category, setCategory] = React.useState("Course");
  const [summary, setSummary] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [coverImage, setCoverImage] = React.useState(DEFAULT_COVER_FLYER);
  const [level, setLevel] = React.useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [language, setLanguage] = React.useState("English");
  const [durationLabel, setDurationLabel] = React.useState("6 weeks");
  const [estimatedHours, setEstimatedHours] = React.useState("18");
  const [instructorName, setInstructorName] = React.useState("");
  const [targetAudience, setTargetAudience] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [objectivesText, setObjectivesText] = React.useState("");
  const [skillsText, setSkillsText] = React.useState("");
  const [prerequisitesText, setPrerequisitesText] = React.useState("");
  const [requirementsText, setRequirementsText] = React.useState("");

  // Settings
  const [location, setLocation] = React.useState("Kigali, Rwanda");
  const [mode, setMode] = React.useState<"in_person" | "online" | "hybrid">("online");
  const [isFree, setIsFree] = React.useState(true);
  const [priceAmount, setPriceAmount] = React.useState("0");
  const [maxLearners, setMaxLearners] = React.useState("60");
  const [startDate, setStartDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = React.useState(() =>
    new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
  );
  const [deadline, setDeadline] = React.useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [accessDurationDays, setAccessDurationDays] = React.useState("180");
  const [ageMin, setAgeMin] = React.useState("15");
  const [ageMax, setAgeMax] = React.useState("35");
  const [certificateEnabled, setCertificateEnabled] = React.useState(true);
  const [allowDownloads, setAllowDownloads] = React.useState(true);
  const [allowQuizRetakes, setAllowQuizRetakes] = React.useState(true);
  const [requireAllLessons, setRequireAllLessons] = React.useState(true);
  const [requireQuizzes, setRequireQuizzes] = React.useState(true);
  const [requireAssignments, setRequireAssignments] = React.useState(true);
  const [minOverallScore, setMinOverallScore] = React.useState("70");
  const [publishStatus, setPublishStatus] = React.useState<
    "draft" | "under_review" | "published" | "unpublished" | "archived"
  >("published");

  // Initial Chapters & Videos (for new courses)
  const [draftLessons, setDraftLessons] = React.useState<DraftChapterLesson[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setTab("basic");
    if (editingCourse) {
      const meta = editingCourse.courseMeta ?? {};
      const rules = (meta.completionRules as Record<string, unknown>) ?? {};
      setActivityId(editingCourse.activityId || activities[0]?.id || "");
      setTitle(editingCourse.title);
      setSubtitle(editingCourse.subtitle || String(meta.subtitle ?? ""));
      setCategory(editingCourse.category);
      setSummary(editingCourse.summary);
      setDescription(editingCourse.description);
      setCoverImage(editingCourse.coverImage || DEFAULT_COVER_FLYER);
      setLevel(
        (meta.level as "beginner" | "intermediate" | "advanced") || "beginner"
      );
      setLanguage(String(meta.language ?? "English"));
      setDurationLabel(String(meta.durationLabel ?? "6 weeks"));
      setEstimatedHours(String(meta.estimatedHours ?? 12));
      setInstructorName(String(meta.instructorName ?? ""));
      setTargetAudience(String(meta.targetAudience ?? ""));
      setTagsText(Array.isArray(meta.tags) ? meta.tags.join(", ") : "");
      setObjectivesText(
        Array.isArray(meta.learningObjectives)
          ? meta.learningObjectives.join("\n")
          : ""
      );
      setSkillsText(Array.isArray(meta.skills) ? meta.skills.join(", ") : "");
      setPrerequisitesText(
        Array.isArray(meta.prerequisites) ? meta.prerequisites.join("\n") : ""
      );
      setRequirementsText(
        Array.isArray(editingCourse.requirements)
          ? editingCourse.requirements.join("\n")
          : ""
      );
      setLocation(editingCourse.location || "Kigali, Rwanda");
      setMode(
        (editingCourse.mode as "in_person" | "online" | "hybrid") || "online"
      );
      setIsFree(meta.isFree !== false);
      setPriceAmount(String(meta.priceAmount ?? 0));
      setMaxLearners(meta.maxLearners ? String(meta.maxLearners) : "60");
      setStartDate(
        editingCourse.startDate
          ? editingCourse.startDate.slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setEndDate(
        typeof meta.endDate === "string" && meta.endDate
          ? meta.endDate.slice(0, 10)
          : new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
      );
      setDeadline(
        editingCourse.deadline
          ? editingCourse.deadline.slice(0, 10)
          : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
      );
      setAccessDurationDays(
        meta.accessDurationDays ? String(meta.accessDurationDays) : "180"
      );
      setAgeMin(String(editingCourse.ageMin ?? 15));
      setAgeMax(String(editingCourse.ageMax ?? 35));
      setCertificateEnabled(meta.certificateEnabled !== false);
      setAllowDownloads(meta.allowDownloads !== false);
      setAllowQuizRetakes(meta.allowQuizRetakes !== false);
      setRequireAllLessons(rules.requireAllLessons !== false);
      setRequireQuizzes(rules.requireQuizzes !== false);
      setRequireAssignments(rules.requireAssignments !== false);
      setMinOverallScore(String(rules.minOverallScore ?? 70));
      setPublishStatus(
        (editingCourse.publishStatus as
          | "draft"
          | "under_review"
          | "published"
          | "unpublished"
          | "archived") || "published"
      );
      setDraftLessons([]);
    } else {
      setActivityId(activities[0]?.id ?? "");
      setTitle("");
      setSubtitle("");
      setCategory(
        program?.slug === "girls-initiative"
          ? "Girls Initiative Course"
          : "Leadership Course"
      );
      setSummary("");
      setDescription("");
      setCoverImage(DEFAULT_COVER_FLYER);
      setLevel("beginner");
      setLanguage("English");
      setDurationLabel("6 weeks");
      setEstimatedHours("18");
      setInstructorName("");
      setTargetAudience(
        program?.slug === "girls-initiative"
          ? "Young women and girls across Africa"
          : "Young African scholars & emerging leaders"
      );
      setTagsText("");
      setObjectivesText("");
      setSkillsText("");
      setPrerequisitesText("");
      setRequirementsText("Completed Songa applicant profile");
      setLocation("Kigali, Rwanda");
      setMode("online");
      setIsFree(true);
      setPriceAmount("0");
      setMaxLearners("60");
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate(new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10));
      setDeadline(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
      setAccessDurationDays("180");
      setAgeMin("15");
      setAgeMax("35");
      setCertificateEnabled(true);
      setAllowDownloads(true);
      setAllowQuizRetakes(true);
      setRequireAllLessons(true);
      setRequireQuizzes(true);
      setRequireAssignments(true);
      setMinOverallScore("70");
      setPublishStatus("published");
      setDraftLessons([
        {
          tempId: `ch-${Date.now()}`,
          moduleName: "Chapter 1: Introduction",
          title: "",
          type: "video",
          url: "",
          durationMinutes: "20",
          description: "",
        },
      ]);
    }
  }, [open, editingCourse, activities, program?.slug]);

  const submitCourse = async (
    overridePublishStatus?: "draft" | "published"
  ) => {
    if (!program || !activityId || !title.trim() || !summary.trim() || !description.trim()) {
      toast.error(
        "Please fill in Program Activity, Course Title, Short Summary, and Full Description."
      );
      setTab("basic");
      return;
    }

    const finalPublish = overridePublishStatus ?? publishStatus;
    const mappedStatus =
      finalPublish === "draft" || finalPublish === "under_review"
        ? "draft"
        : finalPublish === "unpublished" || finalPublish === "archived"
          ? "closed"
          : "open";

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        category: category.trim() || "Course",
        summary: summary.trim(),
        description: description.trim(),
        location: location.trim() || "Kigali, Rwanda",
        mode,
        ageMin: Math.max(15, Math.min(35, Number(ageMin) || 15)),
        ageMax: Math.max(15, Math.min(35, Number(ageMax) || 35)),
        deadline: new Date(`${deadline}T23:59:59.000Z`).toISOString(),
        startDate: startDate ? new Date(`${startDate}T08:00:00.000Z`).toISOString() : undefined,
        endDate: endDate ? new Date(`${endDate}T18:00:00.000Z`).toISOString() : null,
        status: mappedStatus,
        publishStatus: finalPublish,
        level,
        language: language.trim() || "English",
        durationLabel: durationLabel.trim() || undefined,
        estimatedHours: Math.max(0, Number(estimatedHours) || 0),
        instructorName: instructorName.trim() || undefined,
        targetAudience: targetAudience.trim() || undefined,
        tags: splitLines(tagsText),
        learningObjectives: splitLines(objectivesText),
        skills: splitLines(skillsText),
        prerequisites: splitLines(prerequisitesText),
        requirements: splitLines(requirementsText),
        isFree,
        priceAmount: isFree ? 0 : Math.max(0, Number(priceAmount) || 0),
        maxLearners: maxLearners.trim() ? Math.max(1, Number(maxLearners) || 60) : null,
        accessDurationDays: accessDurationDays.trim()
          ? Math.max(1, Number(accessDurationDays) || 180)
          : null,
        certificateEnabled,
        allowDownloads,
        allowQuizRetakes,
        completionRules: {
          requireAllLessons,
          requireQuizzes,
          requireAssignments,
          minOverallScore: Math.max(0, Math.min(100, Number(minOverallScore) || 70)),
        },
        ...(coverImage.trim() ? { coverImageUrl: coverImage.trim() } : {}),
      };

      if (editingCourse) {
        await liveCoordinatorApi.updateOpportunity(editingCourse.id, payload);
      } else {
        await liveCoordinatorApi.createOpportunity({
          ...payload,
          slug: `${slugify(title)}-${Date.now().toString().slice(-5)}`,
          programId: program.id,
          activityId,
          eligibility: [
            `Open to learners aged ${ageMin}–${ageMax}`,
            targetAudience.trim() ||
              (program.slug === "girls-initiative"
                ? "Young women and girls across Africa"
                : "Young African scholars committed to leadership"),
          ],
          benefits: ["Structured video chapters", "Hands-on mentorship", "Certificate of completion"],
          genderFocus: program.slug === "girls-initiative" ? "female" : "all",
          opensAt: nowIso,
        });

        // Save initial chapters/videos if provided
        const validLessons = draftLessons.filter((l) => l.title.trim().length >= 2);
        if (validLessons.length > 0) {
          let targetCohortId =
            cohorts.find((c) => c.activityId === activityId)?.id ?? "";
          if (!targetCohortId) {
            const createdCohort = (await liveCoordinatorApi.createCohort({
              activityId,
              name: `${title.trim()} Cohort`,
              startDate: startDate
                ? new Date(`${startDate}T08:00:00.000Z`).toISOString()
                : nowIso,
              endDate: endDate
                ? new Date(`${endDate}T18:00:00.000Z`).toISOString()
                : new Date(Date.now() + 90 * 86400000).toISOString(),
              location: location.trim() || "Kigali, Rwanda",
              capacity: Math.max(1, Number(maxLearners) || 50),
              status: "in_progress",
            })) as { id?: string };
            targetCohortId = createdCohort?.id ?? "";
          }
          if (targetCohortId) {
            for (let i = 0; i < validLessons.length; i += 1) {
              const l = validLessons[i];
              let validUrl: string | undefined;
              if (l.url.trim()) {
                try {
                  new URL(l.url.trim());
                  validUrl = l.url.trim();
                } catch {
                  validUrl = undefined;
                }
              }
              const mins = Number.parseInt(l.durationMinutes, 10);
              await liveCoordinatorApi.createMaterial({
                cohortId: targetCohortId,
                title: l.title.trim(),
                type: l.type,
                category: l.type === "video" ? "Video Lesson" : "Course Material",
                ...(validUrl ? { url: validUrl } : {}),
                moduleName: l.moduleName.trim() || `Chapter ${i + 1}`,
                lessonOrder: i + 1,
                ...(l.description.trim() ? { description: l.description.trim() } : {}),
                ...(Number.isFinite(mins) && mins > 0 ? { durationMinutes: mins } : {}),
              });
            }
          }
        }
      }

      await invalidateEntityCache("opportunities");
      await invalidateEntityCache("programs");
      await invalidateEntityCache("learning");
      await onSaved();
      toast.success(
        editingCourse
          ? "Course updated in database."
          : finalPublish === "draft"
            ? "Course saved as draft."
            : "Course published to database!"
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save course.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[740px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[#14265B]">
            {editingCourse ? `Edit Course — ${editingCourse.title}` : "Create New Course"}
          </DialogTitle>
          <DialogDescription>
            Program: <strong>{program?.name}</strong>. Configure basic course
            info, completion settings, and chapters/videos.
          </DialogDescription>
        </DialogHeader>

        {/* Modal Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
          {(
            [
              { key: "basic", label: "1. Basic Information", icon: BookOpen },
              { key: "settings", label: "2. Settings & Rules", icon: Settings },
              ...(!editingCourse
                ? [{ key: "chapters" as const, label: `3. Chapters & Videos (${draftLessons.length})`, icon: Video }]
                : []),
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                  tab === item.key
                    ? "bg-[#14265B] text-white"
                    : "border border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#F5F6FA]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCourse();
          }}
          className="space-y-4"
        >
          {/* TAB 1: BASIC INFO */}
          {tab === "basic" && (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-act" label="Program Activity" required>
                  <Select value={activityId} onValueChange={setActivityId}>
                    <SelectTrigger id="c-act">
                      <SelectValue placeholder="Select activity" />
                    </SelectTrigger>
                    <SelectContent>
                      {activities.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="c-cat" label="Course Category" required>
                  <Input
                    id="c-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Technology, Leadership, Entrepreneurship"
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-title" label="Course Title" required>
                  <Input
                    id="c-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Frontend Web Development Bootcamp"
                  />
                </FormField>
                <FormField id="c-sub" label="Course Subtitle">
                  <Input
                    id="c-sub"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Short tagline for learners"
                  />
                </FormField>
              </div>

              <CoverFlyerPicker
                id="c-cover"
                label="Course Thumbnail / Cover Flyer"
                value={coverImage}
                onChange={setCoverImage}
                previewTitle={title || "Course cover preview"}
              />

              <FormField id="c-sum" label="Short Summary" required>
                <Input
                  id="c-sum"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="One-sentence overview displayed on course cards"
                />
              </FormField>

              <FormField id="c-desc" label="Full Course Description" required>
                <Textarea
                  id="c-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed description of curriculum, approach, and outcomes..."
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-4">
                <FormField id="c-lvl" label="Level">
                  <Select
                    value={level}
                    onValueChange={(v) =>
                      setLevel(v as "beginner" | "intermediate" | "advanced")
                    }
                  >
                    <SelectTrigger id="c-lvl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="beginner">Beginner</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                      <SelectItem value="advanced">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="c-lang" label="Language">
                  <Input
                    id="c-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  />
                </FormField>
                <FormField id="c-dur" label="Duration">
                  <Input
                    id="c-dur"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="e.g. 6 weeks"
                  />
                </FormField>
                <FormField id="c-hrs" label="Est. Hours">
                  <Input
                    id="c-hrs"
                    type="number"
                    min={0}
                    max={2000}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-inst" label="Course Instructor">
                  <Input
                    id="c-inst"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="Lead trainer or instructor name"
                  />
                </FormField>
                <FormField id="c-aud" label="Target Audience">
                  <Input
                    id="c-aud"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="c-tags" label="Tags (comma-separated)">
                  <Input
                    id="c-tags"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="HTML, CSS, JavaScript, Leadership"
                  />
                </FormField>
                <FormField id="c-skills" label="Skills Gained (comma-separated)">
                  <Input
                    id="c-skills"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="Public Speaking, Teamwork, Web Design"
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  id="c-obj"
                  label="Learning Objectives (one per line)"
                >
                  <Textarea
                    id="c-obj"
                    rows={3}
                    value={objectivesText}
                    onChange={(e) => setObjectivesText(e.target.value)}
                    placeholder="Build responsive websites&#10;Deliver confident presentations"
                  />
                </FormField>
                <FormField
                  id="c-pre"
                  label="Prerequisites & Requirements (one per line)"
                >
                  <Textarea
                    id="c-pre"
                    rows={3}
                    value={prerequisitesText}
                    onChange={(e) => setPrerequisitesText(e.target.value)}
                    placeholder="Basic computer literacy&#10;Commitment to attend weekly sessions"
                  />
                </FormField>
              </div>
            </div>
          )}

          {/* TAB 2: SETTINGS & COMPLETION RULES */}
          {tab === "settings" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="s-mode" label="Delivery Mode">
                  <Select
                    value={mode}
                    onValueChange={(v) =>
                      setMode(v as "in_person" | "online" | "hybrid")
                    }
                  >
                    <SelectTrigger id="s-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="in_person">In-Person</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="s-loc" label="Location / Venue">
                  <Input
                    id="s-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </FormField>
                <FormField id="s-vis" label="Publication Status">
                  <Select
                    value={publishStatus}
                    onValueChange={(v) =>
                      setPublishStatus(
                        v as
                          | "draft"
                          | "under_review"
                          | "published"
                          | "unpublished"
                          | "archived"
                      )
                    }
                  >
                    <SelectTrigger id="s-vis">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="under_review">Under Review</SelectItem>
                      <SelectItem value="unpublished">Unpublished</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="s-start" label="Course Start Date">
                  <Input
                    id="s-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </FormField>
                <FormField id="s-end" label="Course End Date">
                  <Input
                    id="s-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </FormField>
                <FormField id="s-dead" label="Enrollment Deadline" required>
                  <Input
                    id="s-dead"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <FormField id="s-max" label="Max Learners">
                  <Input
                    id="s-max"
                    type="number"
                    min={1}
                    value={maxLearners}
                    onChange={(e) => setMaxLearners(e.target.value)}
                  />
                </FormField>
                <FormField id="s-acc" label="Access (Days)">
                  <Input
                    id="s-acc"
                    type="number"
                    min={1}
                    value={accessDurationDays}
                    onChange={(e) => setAccessDurationDays(e.target.value)}
                  />
                </FormField>
                <FormField id="s-amin" label="Min Age">
                  <Input
                    id="s-amin"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMin}
                    onChange={(e) => setAgeMin(e.target.value)}
                  />
                </FormField>
                <FormField id="s-amax" label="Max Age">
                  <Input
                    id="s-amax"
                    type="number"
                    min={15}
                    max={35}
                    value={ageMax}
                    onChange={(e) => setAgeMax(e.target.value)}
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#14265B]">Free Course</p>
                    <p className="text-[11px] text-[#64748B]">
                      Disable to configure future paid fee
                    </p>
                  </div>
                  <Switch checked={isFree} onCheckedChange={setIsFree} />
                </div>
                {!isFree && (
                  <FormField id="s-price" label="Course Fee (RWF)">
                    <Input
                      id="s-price"
                      type="number"
                      min={0}
                      value={priceAmount}
                      onChange={(e) => setPriceAmount(e.target.value)}
                    />
                  </FormField>
                )}
              </div>

              <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#14265B]">
                  Learner Permissions &amp; Completion Rules
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Certificate Available
                    </span>
                    <Switch
                      checked={certificateEnabled}
                      onCheckedChange={setCertificateEnabled}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Allow Material Downloads
                    </span>
                    <Switch
                      checked={allowDownloads}
                      onCheckedChange={setAllowDownloads}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Allow Quiz Retakes
                    </span>
                    <Switch
                      checked={allowQuizRetakes}
                      onCheckedChange={setAllowQuizRetakes}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Require All Lessons Completed
                    </span>
                    <Switch
                      checked={requireAllLessons}
                      onCheckedChange={setRequireAllLessons}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Require Passing Quizzes
                    </span>
                    <Switch
                      checked={requireQuizzes}
                      onCheckedChange={setRequireQuizzes}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14265B]">
                      Require Submitted Assignments
                    </span>
                    <Switch
                      checked={requireAssignments}
                      onCheckedChange={setRequireAssignments}
                    />
                  </div>
                </div>
                <div className="max-w-[200px]">
                  <FormField id="s-minscore" label="Minimum Overall Score (%)">
                    <Input
                      id="s-minscore"
                      type="number"
                      min={0}
                      max={100}
                      value={minOverallScore}
                      onChange={(e) => setMinOverallScore(e.target.value)}
                      className="bg-white"
                    />
                  </FormField>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INITIAL CHAPTERS & VIDEOS */}
          {tab === "chapters" && !editingCourse && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B]">
                  Add chapters and video sessions now, or add more anytime from{" "}
                  <strong>Manage Chapters &amp; Videos</strong>.
                </p>
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    const n = draftLessons.length + 1;
                    setDraftLessons((prev) => [
                      ...prev,
                      {
                        tempId: `ch-${Date.now()}-${n}`,
                        moduleName: `Chapter ${n}`,
                        title: "",
                        type: "video",
                        url: "",
                        durationMinutes: "20",
                        description: "",
                      },
                    ]);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Chapter / Video</span>
                </SecondaryButton>
              </div>

              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {draftLessons.map((lesson, idx) => (
                  <div
                    key={lesson.tempId}
                    className="space-y-2 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#14265B]">
                        Session #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftLessons((prev) =>
                            prev.filter((x) => x.tempId !== lesson.tempId)
                          )
                        }
                        className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Chapter name (e.g. Chapter 1: Intro)"
                        value={lesson.moduleName}
                        onChange={(e) =>
                          setDraftLessons((prev) =>
                            prev.map((x) =>
                              x.tempId === lesson.tempId
                                ? { ...x, moduleName: e.target.value }
                                : x
                            )
                          )
                        }
                        className="h-8 bg-white text-xs"
                      />
                      <Input
                        placeholder="Lesson / Video title"
                        value={lesson.title}
                        onChange={(e) =>
                          setDraftLessons((prev) =>
                            prev.map((x) =>
                              x.tempId === lesson.tempId
                                ? { ...x, title: e.target.value }
                                : x
                            )
                          )
                        }
                        className="h-8 bg-white text-xs"
                      />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <Select
                        value={lesson.type}
                        onValueChange={(v) =>
                          setDraftLessons((prev) =>
                            prev.map((x) =>
                              x.tempId === lesson.tempId
                                ? {
                                    ...x,
                                    type: v as DraftChapterLesson["type"],
                                  }
                                : x
                            )
                          )
                        }
                      >
                        <SelectTrigger className="h-8 bg-white text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="pdf">PDF</SelectItem>
                          <SelectItem value="slides">Slides</SelectItem>
                          <SelectItem value="document">Document</SelectItem>
                          <SelectItem value="link">Link</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Video / Resource URL (https://...)"
                        value={lesson.url}
                        onChange={(e) =>
                          setDraftLessons((prev) =>
                            prev.map((x) =>
                              x.tempId === lesson.tempId
                                ? { ...x, url: e.target.value }
                                : x
                            )
                          )
                        }
                        className="h-8 bg-white text-xs sm:col-span-2"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {!editingCourse && (
                <SecondaryButton
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={() => void submitCourse("draft")}
                >
                  Save as Draft
                </SecondaryButton>
              )}
              <PrimaryButton type="submit" size="sm" loading={saving}>
                {editingCourse ? "Save Course Changes" : "Publish Course"}
              </PrimaryButton>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
