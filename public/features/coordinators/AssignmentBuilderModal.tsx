"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { invalidateEntityCache } from "@/lib/cache/idb-cache";
import { formatDate, formatDateTime } from "@/lib/utils/formatters";

interface RubricCriterion {
  criterion: string;
  maxMarks: number;
  description?: string;
}

interface ManagedAssignmentRecord {
  id: string;
  cohortId: string;
  chapterId?: string | null;
  lessonId?: string | null;
  title: string;
  description: string;
  instructions: string;
  assignmentType: string;
  dueDate: string;
  maxScore: number;
  passingScore: number;
  submissionFormat: string;
  allowedFileTypes: string[];
  maxFileSizeMb: number;
  maxAttempts: number;
  latePolicy: string;
  rubric: RubricCriterion[];
  resourceUrl?: string | null;
  submissionCount: number;
  gradedCount: number;
  lateCount: number;
}

interface SubmissionRecord {
  id: string;
  assignmentId: string;
  learnerName: string;
  learnerEmail: string;
  status: string;
  attemptNumber: number;
  isLate: boolean;
  submittedAt: string | null;
  textResponse: string;
  score: number | null;
  maxScore: number;
  feedback: string;
  feedbackDocumentId?: string | null;
  feedbackFileName?: string | null;
  rubricScores: Record<string, number>;
  documents: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  gradedAt: string | null;
}

interface AssignmentBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cohort: { id: string; name: string } | null;
  chapters?: Array<{ id: string; title: string }>;
  lessons?: Array<{ id: string; chapterId?: string | null; title: string }>;
  defaultChapterId?: string | null;
  defaultLessonId?: string | null;
  autoOpenCreate?: boolean;
  onChanged?: () => Promise<void>;
}

const ASSIGNMENT_TYPES = [
  { value: "written", label: "Written Assignment" },
  { value: "practical", label: "Practical Project" },
  { value: "coding", label: "Coding Exercise" },
  { value: "research", label: "Research Task" },
  { value: "file_upload", label: "File Upload Assignment" },
  { value: "presentation", label: "Presentation Assignment" },
  { value: "group", label: "Group Activity" },
] as const;

function toDateTimeLocal(iso?: string): string {
  if (!iso) {
    const d = new Date(Date.now() + 7 * 86400 * 1000);
    return d.toISOString().slice(0, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 16);
}

export function AssignmentBuilderModal({
  open,
  onOpenChange,
  cohort,
  chapters = [],
  lessons = [],
  defaultChapterId = null,
  defaultLessonId = null,
  autoOpenCreate = false,
  onChanged,
}: AssignmentBuilderModalProps) {
  const [view, setView] = React.useState<"list" | "editor" | "grading">("list");
  const [loading, setLoading] = React.useState(false);
  const [assignments, setAssignments] = React.useState<ManagedAssignmentRecord[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Editor state
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [chapterId, setChapterId] = React.useState("none");
  const [lessonId, setLessonId] = React.useState("none");
  const [assignmentType, setAssignmentType] = React.useState("written");
  const [dueDate, setDueDate] = React.useState(toDateTimeLocal());
  const [maxScore, setMaxScore] = React.useState("100");
  const [passingScore, setPassingScore] = React.useState("60");
  const [submissionFormat, setSubmissionFormat] = React.useState("text_or_file");
  const [allowedTypes, setAllowedTypes] = React.useState("pdf, docx, pptx, zip, png, jpg");
  const [maxFileSizeMb, setMaxFileSizeMb] = React.useState("15");
  const [maxAttempts, setMaxAttempts] = React.useState("2");
  const [latePolicy, setLatePolicy] = React.useState("allow_with_flag");
  const [resourceUrl, setResourceUrl] = React.useState("");
  const [rubric, setRubric] = React.useState<RubricCriterion[]>([]);
  const [savingAssignment, setSavingAssignment] = React.useState(false);

  // Grading Queue state
  const [gradingAssignment, setGradingAssignment] =
    React.useState<ManagedAssignmentRecord | null>(null);
  const [submissions, setSubmissions] = React.useState<SubmissionRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = React.useState(false);
  const [activeSubId, setActiveSubId] = React.useState<string | null>(null);
  const [gradeScore, setGradeScore] = React.useState("");
  const [gradeFeedback, setGradeFeedback] = React.useState("");
  const [gradeRubricScores, setGradeRubricScores] = React.useState<Record<string, number>>({});
  const [feedbackDocId, setFeedbackDocId] = React.useState<string | null>(null);
  const [feedbackDocName, setFeedbackDocName] = React.useState<string | null>(null);
  const [uploadingFeedbackDoc, setUploadingFeedbackDoc] = React.useState(false);
  const [savingGrade, setSavingGrade] = React.useState(false);

  const loadAssignments = React.useCallback(async () => {
    if (!cohort?.id) return;
    setLoading(true);
    try {
      const res = await liveCoordinatorApi.listAssignments<{
        items: ManagedAssignmentRecord[];
      }>(cohort.id);
      setAssignments(res?.items ?? []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load assignments."
      );
    } finally {
      setLoading(false);
    }
  }, [cohort?.id]);

  const openCreateForm = React.useCallback(
    (prefillChapter?: string | null, prefillLesson?: string | null) => {
      setEditingId(null);
      setTitle("");
      setDescription("");
      setInstructions("");
      setChapterId(prefillChapter || "none");
      setLessonId(prefillLesson || "none");
      setAssignmentType("written");
      setDueDate(toDateTimeLocal());
      setMaxScore("100");
      setPassingScore("60");
      setSubmissionFormat("text_or_file");
      setAllowedTypes("pdf, docx, pptx, zip, png, jpg");
      setMaxFileSizeMb("15");
      setMaxAttempts("2");
      setLatePolicy("allow_with_flag");
      setResourceUrl("");
      setRubric([
        { criterion: "Content Quality & Accuracy", maxMarks: 60 },
        { criterion: "Clarity & Presentation", maxMarks: 40 },
      ]);
      setView("editor");
    },
    []
  );

  React.useEffect(() => {
    if (open && cohort?.id) {
      setEditingId(null);
      setGradingAssignment(null);
      void loadAssignments();
      if (autoOpenCreate) {
        openCreateForm(defaultChapterId, defaultLessonId);
      } else {
        setView("list");
      }
    }
  }, [
    open,
    cohort?.id,
    loadAssignments,
    autoOpenCreate,
    defaultChapterId,
    defaultLessonId,
    openCreateForm,
  ]);

  const openEditForm = (a: ManagedAssignmentRecord) => {
    setEditingId(a.id);
    setTitle(a.title);
    setDescription(a.description);
    setInstructions(a.instructions ?? "");
    setChapterId(a.chapterId ?? "none");
    setLessonId(a.lessonId ?? "none");
    setAssignmentType(a.assignmentType || "written");
    setDueDate(toDateTimeLocal(a.dueDate));
    setMaxScore(String(a.maxScore ?? 100));
    setPassingScore(String(a.passingScore ?? 60));
    setSubmissionFormat(a.submissionFormat || "text_or_file");
    setAllowedTypes((a.allowedFileTypes ?? []).join(", "));
    setMaxFileSizeMb(String(a.maxFileSizeMb ?? 15));
    setMaxAttempts(String(a.maxAttempts ?? 2));
    setLatePolicy(a.latePolicy || "allow_with_flag");
    setResourceUrl(a.resourceUrl ?? "");
    setRubric(Array.isArray(a.rubric) ? a.rubric : []);
    setView("editor");
  };

  const openGradingQueue = async (a: ManagedAssignmentRecord) => {
    setGradingAssignment(a);
    setView("grading");
    setActiveSubId(null);
    setLoadingSubs(true);
    try {
      const res = await liveCoordinatorApi.listAssignmentSubmissions<{
        items: SubmissionRecord[];
      }>(a.id);
      setSubmissions(res?.items ?? []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load submissions."
      );
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohort?.id) return;
    if (title.trim().length < 2 || description.trim().length < 5) {
      toast.error("Please enter a valid title and description (min 5 characters).");
      return;
    }
    const isoDue = new Date(dueDate).toISOString();
    const cleanRubric = rubric
      .filter((r) => r.criterion.trim() && Number(r.maxMarks) > 0)
      .map((r) => ({
        criterion: r.criterion.trim(),
        maxMarks: Number(r.maxMarks),
        ...(r.description?.trim() ? { description: r.description.trim() } : {}),
      }));

    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim(),
      instructions: instructions.trim() || (editingId ? null : undefined),
      chapterId: chapterId === "none" ? (editingId ? null : undefined) : chapterId,
      lessonId: lessonId === "none" ? (editingId ? null : undefined) : lessonId,
      assignmentType,
      dueDate: isoDue,
      maxScore: Math.max(1, Number(maxScore) || 100),
      passingScore: Math.max(0, Number(passingScore) || 60),
      submissionFormat,
      allowedFileTypes: allowedTypes
        .split(",")
        .map((s) => s.trim().toLowerCase().replace(/^\./, ""))
        .filter(Boolean),
      maxFileSizeMb: Math.max(1, Number(maxFileSizeMb) || 15),
      maxAttempts: Math.max(1, Number(maxAttempts) || 2),
      latePolicy,
      rubric: cleanRubric,
      resourceUrl: resourceUrl.trim() || (editingId ? null : undefined),
    };

    setSavingAssignment(true);
    try {
      if (editingId) {
        await liveCoordinatorApi.updateAssignment(editingId, payload);
        toast.success(`Assignment "${title.trim()}" updated.`);
      } else {
        await liveCoordinatorApi.createAssignment({
          cohortId: cohort.id,
          ...payload,
        });
        toast.success(`Assignment "${title.trim()}" created.`);
      }
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadAssignments();
      if (onChanged) await onChanged();
      setView("list");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save assignment."
      );
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleDeleteAssignment = async (a: ManagedAssignmentRecord) => {
    setBusyId(a.id);
    try {
      await liveCoordinatorApi.deleteAssignment(a.id);
      await invalidateEntityCache("learning");
      await invalidateEntityCache("programs");
      await loadAssignments();
      if (onChanged) await onChanged();
      toast.success(`Deleted "${a.title}".`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete assignment."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadDocument = async (docId: string) => {
    try {
      const res = await liveCoordinatorApi.getDocumentDownloadUrl(docId);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not download file."
      );
    }
  };

  const handleUploadFeedbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFeedbackDoc(true);
    try {
      const presigned = await liveCoordinatorApi.presignMediaUpload({
        purpose: "document",
        fileName: file.name,
        mimeType: file.type || "application/pdf",
        sizeBytes: file.size,
        category: "assignment_feedback",
      });
      await fetch(presigned.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/pdf" },
        body: file,
      });
      await liveCoordinatorApi.confirmMediaUpload({
        purpose: "document",
        recordId: presigned.recordId,
      });
      setFeedbackDocId(presigned.recordId);
      setFeedbackDocName(file.name);
      toast.success(`Feedback document "${file.name}" uploaded.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload feedback document."
      );
    } finally {
      setUploadingFeedbackDoc(false);
      e.target.value = "";
    }
  };

  const submitGrade = async (
    sub: SubmissionRecord,
    status: "graded" | "returned_for_revision"
  ) => {
    const scoreNum = Number(gradeScore);
    if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > sub.maxScore) {
      toast.error(`Score must be between 0 and ${sub.maxScore}.`);
      return;
    }
    setSavingGrade(true);
    try {
      await liveCoordinatorApi.gradeSubmission(sub.id, {
        score: Math.round(scoreNum),
        ...(gradeFeedback.trim() ? { feedback: gradeFeedback.trim() } : {}),
        ...(feedbackDocId ? { feedbackDocumentId: feedbackDocId } : {}),
        ...(Object.keys(gradeRubricScores).length > 0
          ? { rubricScores: gradeRubricScores }
          : {}),
        status,
      });
      toast.success(
        status === "graded"
          ? `Approved & graded ${sub.learnerName}'s submission.`
          : `Returned ${sub.learnerName}'s submission for revision.`
      );
      setActiveSubId(null);
      await invalidateEntityCache("learning");
      if (gradingAssignment) await openGradingQueue(gradingAssignment);
      await loadAssignments();
      if (onChanged) await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save grade.");
    } finally {
      setSavingGrade(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-[#14265B] dark:text-slate-100">
                <FileCheck2 className="h-5 w-5 text-[#EF863E]" />
                {view === "list"
                  ? `Assignments & Grading — ${cohort?.name ?? "Course"}`
                  : view === "editor"
                  ? editingId
                    ? "Edit Assignment"
                    : "Create New Assignment"
                  : `Grading Queue — ${gradingAssignment?.title ?? ""}`}
              </DialogTitle>
              <DialogDescription>
                {view === "list"
                  ? "Create chapter assignments with rubrics & late policies, and grade learner submissions."
                  : view === "editor"
                  ? "Configure assignment type, due date, allowed file types, late policy, and grading rubric."
                  : "Review submitted files, apply rubric marks, attach feedback documents, approve, or request resubmission."}
              </DialogDescription>
            </div>
            {view === "list" ? (
              <PrimaryButton
                type="button"
                size="sm"
                onClick={() => openCreateForm(defaultChapterId, defaultLessonId)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Create Assignment
              </PrimaryButton>
            ) : (
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => setView("list")}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Assignments
              </SecondaryButton>
            )}
          </div>
        </DialogHeader>

        {/* VIEW 1: ASSIGNMENTS LIST */}
        {view === "list" && (
          <div className="space-y-3">
            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : assignments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
                <FileCheck2 className="mx-auto h-9 w-9 text-slate-400" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                    No assignments created yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Create written, practical, coding, research, presentation, or group assignments with rubrics.
                  </p>
                </div>
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={() => openCreateForm(defaultChapterId, defaultLessonId)}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Create First Assignment
                </PrimaryButton>
              </div>
            ) : (
              <div className="space-y-3">
                {assignments.map((a) => {
                  const chap = chapters.find((c) => c.id === a.chapterId);
                  return (
                    <div
                      key={a.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                            {a.title}
                          </p>
                          <Badge variant="outline" className="text-[11px] uppercase">
                            {(a.assignmentType || "written").replace(/_/g, " ")}
                          </Badge>
                          {chap && (
                            <Badge variant="outline" className="text-[11px]">
                              {chap.title}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                          {a.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Due {formatDate(a.dueDate)}
                          </span>
                          <span>
                            Max {a.maxScore} pts (Pass {a.passingScore})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {a.submissionCount} submitted ({a.gradedCount} graded)
                          </span>
                          {a.lateCount > 0 && (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              {a.lateCount} late
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void openGradingQueue(a)}
                          className="h-8 text-xs gap-1"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#EF863E]" />
                          Grade ({a.submissionCount})
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditForm(a)}
                          className="h-8 text-xs gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId === a.id}
                          onClick={() => void handleDeleteAssignment(a)}
                          className="h-8 w-8 p-0 text-red-600"
                          title="Delete assignment"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: CREATE / EDIT ASSIGNMENT */}
        {view === "editor" && (
          <form onSubmit={handleSaveAssignment} className="space-y-4">
            <FormField id="asg-title" label="Assignment Title" required>
              <Input
                id="asg-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Module 2 Practical Web Page Project"
                required
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="asg-type" label="Assignment Type">
                <Select value={assignmentType} onValueChange={setAssignmentType}>
                  <SelectTrigger id="asg-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ASSIGNMENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="asg-chapter" label="Related Unit / Chapter">
                <Select
                  value={chapterId}
                  onValueChange={(v) => {
                    setChapterId(v);
                    setLessonId("none");
                  }}
                >
                  <SelectTrigger id="asg-chapter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General Course Assignment</SelectItem>
                    {chapters.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="asg-lesson" label="Related Session (optional)">
                <Select value={lessonId} onValueChange={setLessonId}>
                  <SelectTrigger id="asg-lesson">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">All Sessions in Unit</SelectItem>
                    {lessons
                      .filter(
                        (l) => chapterId === "none" || l.chapterId === chapterId
                      )
                      .map((l, idx) => (
                        <SelectItem key={l.id} value={l.id}>
                          Session {idx + 1}: {l.title}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="asg-due" label="Due Date & Time" required>
                <Input
                  id="asg-due"
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <FormField id="asg-desc" label="Summary / Description" required>
              <Textarea
                id="asg-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what learners need to build or write..."
                required
              />
            </FormField>

            <FormField id="asg-inst" label="Detailed Step-by-Step Instructions">
              <Textarea
                id="asg-inst"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Provide submission guidelines, formatting expectations, and checklist..."
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-4">
              <FormField id="asg-max" label="Max Marks" required>
                <Input
                  id="asg-max"
                  type="number"
                  min={1}
                  max={1000}
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  required
                />
              </FormField>
              <FormField id="asg-pass" label="Passing Marks">
                <Input
                  id="asg-pass"
                  type="number"
                  min={0}
                  max={1000}
                  value={passingScore}
                  onChange={(e) => setPassingScore(e.target.value)}
                />
              </FormField>
              <FormField id="asg-attempts" label="Max Attempts">
                <Input
                  id="asg-attempts"
                  type="number"
                  min={1}
                  max={20}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(e.target.value)}
                />
              </FormField>
              <FormField id="asg-size" label="Max File (MB)">
                <Input
                  id="asg-size"
                  type="number"
                  min={1}
                  max={250}
                  value={maxFileSizeMb}
                  onChange={(e) => setMaxFileSizeMb(e.target.value)}
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="asg-format" label="Submission Format">
                <Select
                  value={submissionFormat}
                  onValueChange={setSubmissionFormat}
                >
                  <SelectTrigger id="asg-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text_or_file">Text &amp; File Upload</SelectItem>
                    <SelectItem value="file_only">File Upload Only</SelectItem>
                    <SelectItem value="text_only">Written Text Only</SelectItem>
                    <SelectItem value="url_or_file">Project URL / File</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="asg-late" label="Late Submission Policy">
                <Select value={latePolicy} onValueChange={setLatePolicy}>
                  <SelectTrigger id="asg-late">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="allow_with_flag">Allow &amp; Flag as Late</SelectItem>
                    <SelectItem value="reject">Reject After Due Date</SelectItem>
                    <SelectItem value="allow_without_penalty">Allow Without Flag</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="asg-types" label="Allowed File Types">
                <Input
                  id="asg-types"
                  value={allowedTypes}
                  onChange={(e) => setAllowedTypes(e.target.value)}
                  placeholder="pdf, docx, zip"
                />
              </FormField>
            </div>

            <FormField id="asg-res" label="Reference / Template Resource URL (optional)">
              <Input
                id="asg-res"
                type="url"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder="https://..."
              />
            </FormField>

            {/* Rubric Builder */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#14265B] dark:text-slate-100">
                  Assessment Rubric ({rubric.reduce((s, r) => s + (Number(r.maxMarks) || 0), 0)} pts)
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRubric((prev) => [...prev, { criterion: "", maxMarks: 20 }])
                  }
                  className="h-7 text-xs gap-1"
                >
                  <Plus className="h-3 w-3" />
                  Add Criterion
                </Button>
              </div>
              {rubric.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={item.criterion}
                    onChange={(e) => {
                      const next = [...rubric];
                      next[idx] = { ...item, criterion: e.target.value };
                      setRubric(next);
                    }}
                    placeholder="Criterion (e.g. Code Quality)"
                    className="h-8 text-xs flex-1"
                  />
                  <Input
                    type="number"
                    min={1}
                    max={1000}
                    value={item.maxMarks}
                    onChange={(e) => {
                      const next = [...rubric];
                      next[idx] = { ...item, maxMarks: Number(e.target.value) || 0 };
                      setRubric(next);
                    }}
                    placeholder="Marks"
                    className="h-8 text-xs w-24"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRubric((prev) => prev.filter((_, i) => i !== idx))}
                    className="h-8 w-8 p-0 text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <DialogFooter>
              <SecondaryButton
                type="button"
                onClick={() => setView("list")}
                disabled={savingAssignment}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton
                type="submit"
                disabled={savingAssignment}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                {savingAssignment
                  ? "Saving..."
                  : editingId
                  ? "Save Assignment Changes"
                  : "Publish Assignment"}
              </PrimaryButton>
            </DialogFooter>
          </form>
        )}

        {/* VIEW 3: ASSESSOR GRADING QUEUE */}
        {view === "grading" && (
          <div className="space-y-3">
            {loadingSubs ? (
              <div className="space-y-2.5">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : submissions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No learner submissions received for this assignment yet.
              </p>
            ) : (
              <div className="space-y-3">
                {submissions.map((sub) => {
                  const isEditingThis = activeSubId === sub.id;
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#14265B] dark:text-slate-100">
                            {sub.learnerName}{" "}
                            <span className="font-normal text-slate-500">
                              ({sub.learnerEmail})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Attempt #{sub.attemptNumber} ·{" "}
                            {sub.submittedAt
                              ? `Submitted ${formatDateTime(sub.submittedAt)}`
                              : "Not submitted"}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {sub.isLate && (
                            <Badge className="bg-amber-600 text-white gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Late
                            </Badge>
                          )}
                          <Badge
                            className={
                              sub.status === "graded"
                                ? "bg-emerald-700 text-white"
                                : sub.status === "returned_for_revision"
                                ? "bg-red-700 text-white"
                                : "bg-[#14265B] text-white"
                            }
                          >
                            {(sub.status || "submitted").replace(/_/g, " ")}
                          </Badge>
                          {sub.score !== null && (
                            <span className="font-bold text-[#14265B] dark:text-slate-100">
                              {sub.score} / {sub.maxScore}
                            </span>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (isEditingThis) {
                                setActiveSubId(null);
                              } else {
                                setActiveSubId(sub.id);
                                setGradeScore(
                                  sub.score !== null ? String(sub.score) : ""
                                );
                                setGradeFeedback(sub.feedback ?? "");
                                setGradeRubricScores(sub.rubricScores ?? {});
                                setFeedbackDocId(sub.feedbackDocumentId ?? null);
                                setFeedbackDocName(sub.feedbackFileName ?? null);
                              }
                            }}
                            className="h-7 text-xs"
                          >
                            {isEditingThis ? "Close" : "Assess & Grade"}
                          </Button>
                        </div>
                      </div>

                      {sub.textResponse && (
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {sub.textResponse}
                        </div>
                      )}

                      {sub.documents.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {sub.documents.map((doc) => (
                            <Button
                              key={doc.id}
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleDownloadDocument(doc.id)}
                              className="h-7 text-xs gap-1.5"
                            >
                              <Download className="h-3 w-3 text-[#EF863E]" />
                              {doc.fileName}
                            </Button>
                          ))}
                        </div>
                      )}

                      {isEditingThis && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-3">
                          {gradingAssignment &&
                            gradingAssignment.rubric.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-[11px] font-semibold text-[#14265B] dark:text-slate-100">
                                  Rubric Scoring (auto-calculates total):
                                </p>
                                {gradingAssignment.rubric.map((r, rIdx) => (
                                  <div
                                    key={rIdx}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <span className="text-xs text-slate-700 dark:text-slate-300">
                                      {r.criterion} (max {r.maxMarks})
                                    </span>
                                    <Input
                                      type="number"
                                      min={0}
                                      max={r.maxMarks}
                                      value={gradeRubricScores[r.criterion] ?? ""}
                                      onChange={(e) => {
                                        const val = Number(e.target.value) || 0;
                                        const next = {
                                          ...gradeRubricScores,
                                          [r.criterion]: Math.min(r.maxMarks, val),
                                        };
                                        setGradeRubricScores(next);
                                        const total = Object.values(next).reduce(
                                          (sum, n) => sum + Number(n || 0),
                                          0
                                        );
                                        setGradeScore(String(total));
                                      }}
                                      className="h-7 w-20 text-xs bg-white dark:bg-slate-900"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}

                          <div className="grid gap-2.5 sm:grid-cols-3">
                            <Input
                              type="number"
                              min={0}
                              max={sub.maxScore}
                              value={gradeScore}
                              onChange={(e) => setGradeScore(e.target.value)}
                              placeholder={`Total Score (0 - ${sub.maxScore})`}
                              className="bg-white dark:bg-slate-900"
                            />
                            <div className="sm:col-span-2 flex items-center gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-[#14265B] dark:text-slate-200 hover:bg-slate-50">
                                <Upload className="h-3.5 w-3.5 text-[#EF863E]" />
                                <span>
                                  {uploadingFeedbackDoc
                                    ? "Uploading..."
                                    : feedbackDocName
                                    ? `Attached: ${feedbackDocName}`
                                    : "Attach Feedback File"}
                                </span>
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx,.png,.jpg"
                                  className="hidden"
                                  disabled={uploadingFeedbackDoc}
                                  onChange={handleUploadFeedbackFile}
                                />
                              </label>
                            </div>
                          </div>

                          <Textarea
                            rows={2}
                            value={gradeFeedback}
                            onChange={(e) => setGradeFeedback(e.target.value)}
                            placeholder="Write detailed feedback for the learner..."
                            className="bg-white dark:bg-slate-900 text-xs"
                          />

                          <div className="flex flex-wrap justify-end gap-2">
                            <SecondaryButton
                              type="button"
                              size="sm"
                              disabled={savingGrade}
                              onClick={() =>
                                void submitGrade(sub, "returned_for_revision")
                              }
                              className="gap-1 text-red-700 border-red-200 hover:bg-red-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Request Resubmission
                            </SecondaryButton>
                            <PrimaryButton
                              type="button"
                              size="sm"
                              disabled={savingGrade}
                              onClick={() => void submitGrade(sub, "graded")}
                              className="gap-1"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {savingGrade ? "Saving..." : "Approve & Grade"}
                            </PrimaryButton>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === "list" && (
          <DialogFooter>
            <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
              Done
            </SecondaryButton>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
