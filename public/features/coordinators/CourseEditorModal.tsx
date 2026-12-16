"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Link2,
  Plus,
  Settings,
  Upload,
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
  mediaId?: string;
  uploadedFileName?: string;
  uploading?: boolean;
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
  const [tab, setTab] = React.useState<"basic" | "settings" | "chapters" | "summary">("basic");
  const [showOptionalDetails, setShowOptionalDetails] = React.useState(false);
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

  // Track modal open transition so background SWR/Socket refreshes NEVER wipe user inputs
  const initializedKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const initKey = editingCourse ? `edit:${editingCourse.id}` : "create";
    if (initializedKeyRef.current === initKey) {
      // Only fill activityId if it was empty and activities just arrived
      if (!activityId && activities[0]?.id) {
        setActivityId(activities[0].id);
      }
      return;
    }
    initializedKeyRef.current = initKey;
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
      setCoverImage(editingCourse.coverImage || "");
      setLevel(
        (meta.level as "beginner" | "intermediate" | "advanced") || "beginner"
      );
      setLanguage(String(meta.language ?? "English"));
      setDurationLabel(String(meta.durationLabel ?? ""));
      setEstimatedHours(
        meta.estimatedHours !== undefined && meta.estimatedHours !== null
          ? String(meta.estimatedHours)
          : ""
      );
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
      setMaxLearners(meta.maxLearners ? String(meta.maxLearners) : "");
      setStartDate(
        editingCourse.startDate ? editingCourse.startDate.slice(0, 10) : ""
      );
      setEndDate(
        typeof meta.endDate === "string" && meta.endDate
          ? meta.endDate.slice(0, 10)
          : ""
      );
      setDeadline(
        editingCourse.deadline ? editingCourse.deadline.slice(0, 10) : ""
      );
      setAccessDurationDays(
        meta.accessDurationDays ? String(meta.accessDurationDays) : ""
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
      // Clean empty fields for a brand-new course — nothing auto-filled without user input
      setActivityId(activities[0]?.id ?? "");
      setTitle("");
      setSubtitle("");
      setCategory("");
      setSummary("");
      setDescription("");
      setCoverImage("");
      setLevel("beginner");
      setLanguage("English");
      setDurationLabel("");
      setEstimatedHours("");
      setInstructorName("");
      setTargetAudience("");
      setTagsText("");
      setObjectivesText("");
      setSkillsText("");
      setPrerequisitesText("");
      setRequirementsText("");
      setLocation("Kigali, Rwanda");
      setMode("online");
      setIsFree(true);
      setPriceAmount("0");
      setMaxLearners("");
      setStartDate("");
      setEndDate("");
      setDeadline("");
      setAccessDurationDays("");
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
      setDraftLessons([]);
    }
  }, [open, editingCourse, activities, activityId]);

  const handleUploadDraftFile = async (tempId: string, file: File) => {
    setDraftLessons((prev) =>
      prev.map((x) => (x.tempId === tempId ? { ...x, uploading: true } : x))
    );
    try {
      const isVideo = file.type.startsWith("video/");
      const presigned = await liveCoordinatorApi.presignMediaUpload({
        purpose: "public_media",
        fileName: file.name,
        mimeType: file.type || (isVideo ? "video/mp4" : "application/pdf"),
        sizeBytes: file.size,
        category: isVideo ? "course_video" : "course_material",
      });
      const putRes = await fetch(presigned.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || (isVideo ? "video/mp4" : "application/pdf"),
        },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Storage upload failed (${putRes.status})`);
      }
      const confirmed = await liveCoordinatorApi.confirmMediaUpload({
        purpose: "public_media",
        recordId: presigned.recordId,
      });
      const finalUrl = confirmed.url || presigned.publicUrl || "";
      setDraftLessons((prev) =>
        prev.map((x) =>
          x.tempId === tempId
            ? {
                ...x,
                uploading: false,
                mediaId: presigned.recordId,
                uploadedFileName: file.name,
                url: finalUrl || x.url,
                title: x.title.trim() ? x.title : file.name.replace(/\.[^.]+$/, ""),
              }
            : x
        )
      );
      toast.success(`Uploaded "${file.name}" to storage.`);
    } catch (err) {
      setDraftLessons((prev) =>
        prev.map((x) => (x.tempId === tempId ? { ...x, uploading: false } : x))
      );
      toast.error(
        err instanceof Error
          ? err.message
          : "Local upload failed. You can also paste a video or file link."
      );
    }
  };

  const submitCourse = async (
    overridePublishStatus?: "draft" | "published"
  ) => {
    if (!program) {
      toast.error("Program scope is still loading. Please try again.");
      return;
    }
    const resolvedActivityId = activityId || activities[0]?.id || "";
    if (!resolvedActivityId) {
      toast.error("Please select a Program Activity.");
      setTab("basic");
      return;
    }
    if (title.trim().length < 3) {
      toast.error("Course Title must be at least 3 characters.");
      setTab("basic");
      return;
    }
    const effectiveDescription = description.trim() || summary.trim();
    const effectiveSummary = summary.trim() || description.trim().slice(0, 240);
    if (effectiveDescription.length < 10) {
      toast.error("Course Summary / Description must be at least 10 characters.");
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

    const safeIsoDate = (raw: string, fallbackDaysFromNow: number) => {
      if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const d = new Date(`${raw}T23:59:59.000Z`);
        if (!Number.isNaN(d.getTime())) return d.toISOString();
      }
      return new Date(Date.now() + fallbackDaysFromNow * 86400000).toISOString();
    };

    const parsedAgeMin = Math.max(15, Math.min(35, Number(ageMin) || 15));
    const parsedAgeMax = Math.max(parsedAgeMin, Math.min(35, Number(ageMax) || 35));

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        category: category.trim().length >= 2 ? category.trim() : "Course",
        summary: effectiveSummary,
        description: effectiveDescription,
        location: location.trim().length >= 2 ? location.trim() : "Kigali, Rwanda",
        mode,
        ageMin: parsedAgeMin,
        ageMax: parsedAgeMax,
        deadline: safeIsoDate(deadline, 60),
        startDate: startDate ? safeIsoDate(startDate, 0) : undefined,
        endDate: endDate ? safeIsoDate(endDate, 90) : null,
        status: mappedStatus,
        publishStatus: finalPublish,
        level,
        language: language.trim() || "English",
        durationLabel: durationLabel.trim() || undefined,
        estimatedHours: Math.max(0, Math.round(Number(estimatedHours) || 0)),
        instructorName: instructorName.trim() || undefined,
        targetAudience: targetAudience.trim() || undefined,
        tags: splitLines(tagsText),
        learningObjectives: splitLines(objectivesText),
        skills: splitLines(skillsText),
        prerequisites: splitLines(prerequisitesText),
        requirements: splitLines(requirementsText),
        isFree,
        priceAmount: isFree ? 0 : Math.max(0, Number(priceAmount) || 0),
        maxLearners: maxLearners.trim()
          ? Math.max(1, Math.round(Number(maxLearners) || 60))
          : null,
        accessDurationDays: accessDurationDays.trim()
          ? Math.max(1, Math.round(Number(accessDurationDays) || 180))
          : null,
        certificateEnabled,
        allowDownloads,
        allowQuizRetakes,
        completionRules: {
          requireAllLessons,
          requireQuizzes,
          requireAssignments,
          minOverallScore: Math.max(0, Math.min(100, Math.round(Number(minOverallScore) || 70))),
        },
        ...(coverImage.trim() ? { coverImageUrl: coverImage.trim() } : {}),
      };

      if (editingCourse) {
        await liveCoordinatorApi.updateOpportunity(editingCourse.id, payload);
      } else {
        const baseSlug = slugify(title) || "course";
        await liveCoordinatorApi.createOpportunity({
          ...payload,
          slug: `${baseSlug}-${Date.now().toString(36)}`,
          programId: program.id,
          activityId: resolvedActivityId,
          eligibility: targetAudience.trim() ? [targetAudience.trim()] : [],
          benefits: [],
          genderFocus: program.slug === "girls-initiative" ? "female" : "all",
          opensAt: nowIso,
        });

        // Save initial chapters/videos if provided
        const validLessons = draftLessons.filter((l) => l.title.trim().length >= 2);
        if (validLessons.length > 0) {
          let targetCohortId =
            cohorts.find((c) => c.activityId === resolvedActivityId)?.id ?? "";
          if (!targetCohortId) {
            const createdCohort = (await liveCoordinatorApi.createCohort({
              activityId: resolvedActivityId,
              name: `${title.trim()} Cohort`,
              startDate: startDate ? safeIsoDate(startDate, 0) : nowIso,
              endDate: safeIsoDate(endDate, 90),
              location: location.trim() || "Kigali, Rwanda",
              capacity: Math.min(500, Math.max(1, Math.round(Number(maxLearners) || 50))),
              status: "in_progress",
            })) as { id?: string };
            targetCohortId = createdCohort?.id ?? "";
          }
          if (targetCohortId) {
            const chapterIdByName = new Map<string, string>();
            let chapterOrder = 1;
            for (let i = 0; i < validLessons.length; i += 1) {
              const l = validLessons[i];
              const modName = l.moduleName.trim() || `Chapter ${chapterOrder}`;
              let chapId = chapterIdByName.get(modName);
              if (!chapId) {
                try {
                  const createdChap = (await liveCoordinatorApi.createChapter({
                    cohortId: targetCohortId,
                    title: modName,
                    chapterOrder,
                  })) as { id?: string };
                  if (createdChap?.id) {
                    chapId = createdChap.id;
                    chapterIdByName.set(modName, chapId);
                  }
                } catch {
                  // Fall back to moduleName if chapter creation fails
                }
                chapterOrder += 1;
              }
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
                ...(chapId ? { chapterId: chapId } : {}),
                title: l.title.trim(),
                type: l.type,
                category: l.type === "video" ? "Video Lesson" : "Course Material",
                ...(validUrl ? { url: validUrl } : {}),
                ...(l.mediaId ? { mediaId: l.mediaId } : {}),
                moduleName: modName,
                lessonOrder: i + 1,
                ...(l.description.trim() ? { description: l.description.trim() } : {}),
                ...(Number.isFinite(mins) && mins > 0 ? { durationMinutes: mins } : {}),
              });
            }
          }
        }
      }

      toast.success(
        editingCourse
          ? "Course updated in database."
          : finalPublish === "draft"
            ? "Course saved as draft."
            : "Course published successfully!"
      );
      onOpenChange(false);

      // Refresh cache and course list in the background so the modal never stays stuck spinning
      void Promise.all([
        invalidateEntityCache("opportunities"),
        invalidateEntityCache("programs"),
        invalidateEntityCache("learning"),
      ])
        .then(() => onSaved())
        .catch(() => undefined);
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
        <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] dark:border-slate-700 pb-2">
          {(
            [
              { key: "basic" as const, label: "1. Course Info", icon: BookOpen },
              { key: "settings" as const, label: "2. Settings & Rules", icon: Settings },
              ...(!editingCourse
                ? [
                    {
                      key: "chapters" as const,
                      label: `3. Chapters & Sessions (${draftLessons.length})`,
                      icon: Video,
                    },
                    {
                      key: "summary" as const,
                      label: "4. Summary & Publish",
                      icon: CheckCircle2,
                    },
                  ]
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
                    : "border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-200 hover:bg-[#F5F6FA] dark:hover:bg-slate-800"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submitCourse(editingCourse ? undefined : "published");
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
              </div>

              <FormField id="c-desc" label="Course Summary" required>
                <Textarea
                  id="c-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setSummary(e.target.value.slice(0, 240));
                  }}
                  placeholder="Write a clear summary of what learners will learn and achieve in this course..."
                />
              </FormField>

              <CoverFlyerPicker
                id="c-cover"
                label="Course Thumbnail / Cover Flyer"
                value={coverImage}
                onChange={setCoverImage}
                previewTitle={title || "Course cover preview"}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="c-inst" label="Instructor">
                  <Input
                    id="c-inst"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="Lead trainer name"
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
                    placeholder="e.g. 12"
                  />
                </FormField>
              </div>

              {/* Collapsible Optional Details */}
              <div className="rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((v) => !v)}
                  className="flex w-full items-center justify-between bg-[#F8FAFC] dark:bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-[#14265B] dark:text-slate-100 cursor-pointer"
                >
                  <span>More Optional Details (Subtitle, Tags, Skills, Objectives)</span>
                  {showOptionalDetails ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
                {showOptionalDetails && (
                  <div className="space-y-3 p-3.5 border-t border-[#E5E7EB] dark:border-slate-700">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <FormField id="c-sub" label="Course Subtitle">
                        <Input
                          id="c-sub"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          placeholder="Short tagline"
                        />
                      </FormField>
                      <FormField id="c-lang" label="Language">
                        <Input
                          id="c-lang"
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                        />
                      </FormField>
                      <FormField id="c-aud" label="Target Audience">
                        <Input
                          id="c-aud"
                          value={targetAudience}
                          onChange={(e) => setTargetAudience(e.target.value)}
                          placeholder="Who should take this course"
                        />
                      </FormField>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField id="c-tags" label="Tags (comma-separated)">
                        <Input
                          id="c-tags"
                          value={tagsText}
                          onChange={(e) => setTagsText(e.target.value)}
                          placeholder="HTML, CSS, Leadership"
                        />
                      </FormField>
                      <FormField id="c-skills" label="Skills Gained (comma-separated)">
                        <Input
                          id="c-skills"
                          value={skillsText}
                          onChange={(e) => setSkillsText(e.target.value)}
                          placeholder="Public Speaking, Web Design"
                        />
                      </FormField>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField id="c-obj" label="Learning Objectives (one per line)">
                        <Textarea
                          id="c-obj"
                          rows={2}
                          value={objectivesText}
                          onChange={(e) => setObjectivesText(e.target.value)}
                          placeholder="Build responsive websites"
                        />
                      </FormField>
                      <FormField id="c-pre" label="Prerequisites (one per line)">
                        <Textarea
                          id="c-pre"
                          rows={2}
                          value={prerequisitesText}
                          onChange={(e) => setPrerequisitesText(e.target.value)}
                          placeholder="Basic computer literacy"
                        />
                      </FormField>
                    </div>
                  </div>
                )}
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

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {draftLessons.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                    <Video className="mx-auto h-7 w-7 text-[#EF863E]" />
                    <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                      No chapters or sessions added yet
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Click <strong>Add Chapter / Video</strong> above to upload local videos/files or paste YouTube, Vimeo, or resource links.
                    </p>
                  </div>
                ) : (
                  draftLessons.map((lesson, idx) => (
                    <div
                      key={lesson.tempId}
                      className="space-y-2.5 rounded-[10px] border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#14265B] dark:text-slate-100">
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
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                        <Input
                          placeholder="Session / Video title"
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
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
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
                          <SelectTrigger className="h-8 bg-white dark:bg-slate-950 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="video">Video</SelectItem>
                            <SelectItem value="pdf">PDF</SelectItem>
                            <SelectItem value="slides">Slides</SelectItem>
                            <SelectItem value="document">Document</SelectItem>
                            <SelectItem value="link">External Link</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min={1}
                          placeholder="Duration (minutes, e.g. 20)"
                          value={lesson.durationMinutes}
                          onChange={(e) =>
                            setDraftLessons((prev) =>
                              prev.map((x) =>
                                x.tempId === lesson.tempId
                                  ? { ...x, durationMinutes: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 bg-white dark:bg-slate-950 text-xs"
                        />
                      </div>

                      {/* Upload Local Video/File OR Paste Link */}
                      <div className="grid gap-2 sm:grid-cols-2 pt-1">
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <Upload className="h-3 w-3 text-[#EF863E]" />
                            Upload Local Video / File
                          </p>
                          <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#14265B]/30 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold text-[#14265B] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800">
                            <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                            <span>
                              {lesson.uploading
                                ? "Uploading..."
                                : lesson.uploadedFileName
                                ? "Replace Local File"
                                : "Choose Local File"}
                            </span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime,.pdf,.ppt,.pptx,.doc,.docx"
                              className="hidden"
                              disabled={lesson.uploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadDraftFile(lesson.tempId, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {lesson.uploadedFileName && (
                            <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span className="truncate">{lesson.uploadedFileName}</span>
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-200 flex items-center gap-1">
                            <Link2 className="h-3 w-3 text-[#EF863E]" />
                            Or Paste Video / Resource Link
                          </p>
                          <Input
                            placeholder="https://youtube.com/... or https://..."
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
                            className="h-8 bg-white dark:bg-slate-950 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: COURSE SUMMARY & PUBLISH */}
          {tab === "summary" && !editingCourse && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#14265B]/20 bg-[#EEF2FA] dark:bg-slate-900 dark:border-slate-700 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#EF863E]">
                      {program?.name} · {category.trim() || "Course"}
                    </p>
                    <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-white">
                      {title.trim() || "Untitled Course"}
                    </h3>
                  </div>
                  <span className="rounded-full bg-[#14265B] px-3 py-1 text-xs font-semibold text-white capitalize">
                    {level} · {mode.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-[#334155] dark:text-slate-300">
                  {description.trim() || summary.trim() || "No course summary entered yet."}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-[#475569] dark:text-slate-400">
                  <span>
                    <strong>Activity:</strong>{" "}
                    {activities.find((a) => a.id === activityId)?.name || "Not selected"}
                  </span>
                  {instructorName.trim() && (
                    <span>
                      <strong>Instructor:</strong> {instructorName.trim()}
                    </span>
                  )}
                  {durationLabel.trim() && (
                    <span>
                      <strong>Duration:</strong> {durationLabel.trim()}
                    </span>
                  )}
                  <span>
                    <strong>Certificate:</strong>{" "}
                    {certificateEnabled ? `Enabled (min ${minOverallScore}%)` : "Disabled"}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
                    Chapters &amp; Sessions Ready to Publish ({draftLessons.filter((l) => l.title.trim().length >= 2).length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("chapters")}
                    className="text-xs font-semibold text-[#EF863E] hover:underline cursor-pointer"
                  >
                    Edit Sessions
                  </button>
                </div>
                {draftLessons.filter((l) => l.title.trim().length >= 2).length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    No sessions added yet — you can go back to Step 3 to upload videos/files now, or publish and add chapters/sessions anytime from Manage Chapters &amp; Videos.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {draftLessons
                      .filter((l) => l.title.trim().length >= 2)
                      .map((l, idx) => (
                        <li
                          key={l.tempId}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#14265B] dark:text-slate-100">
                              Session {idx + 1}: {l.title}
                            </span>
                            <span className="ml-2 text-[#64748B] dark:text-slate-400">
                              ({l.moduleName || `Chapter ${idx + 1}`})
                            </span>
                          </div>
                          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {l.uploadedFileName
                              ? `Uploaded: ${l.uploadedFileName}`
                              : l.url.trim()
                              ? "Link attached"
                              : l.type}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-700">
            <div className="flex items-center gap-2">
              {!editingCourse && tab !== "basic" ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (tab === "settings") setTab("basic");
                    else if (tab === "chapters") setTab("settings");
                    else if (tab === "summary") setTab("chapters");
                  }}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
              )}
            </div>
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
              {editingCourse ? (
                <PrimaryButton
                  type="button"
                  size="sm"
                  loading={saving}
                  onClick={() => void submitCourse()}
                >
                  Save Course Changes
                </PrimaryButton>
              ) : tab === "basic" ? (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (title.trim().length < 3) {
                      toast.error("Please enter a Course Title (at least 3 characters).");
                      return;
                    }
                    if ((description.trim() || summary.trim()).length < 10) {
                      toast.error("Please enter a Course Summary (at least 10 characters).");
                      return;
                    }
                    setTab("settings");
                  }}
                  className="gap-1.5"
                >
                  <span>Next: Settings &amp; Rules</span>
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              ) : tab === "settings" ? (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => setTab("chapters")}
                  className="gap-1.5"
                >
                  <span>Next: Chapters &amp; Sessions</span>
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              ) : tab === "chapters" ? (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => setTab("summary")}
                  className="gap-1.5"
                >
                  <span>Next: Summary &amp; Publish</span>
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              ) : (
                <PrimaryButton
                  type="button"
                  size="sm"
                  loading={saving}
                  onClick={() => void submitCourse("published")}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Publish Course</span>
                </PrimaryButton>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
