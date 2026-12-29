"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Edit3, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  GuidanceGate,
  LEVEL_LABEL,
  ProgramSelect,
  errorText,
  useGuidanceSetup,
} from "@/features/coordinators/GuidanceShared";
import { guidanceApi, type LearningPath } from "@/lib/api/guidance-api";

type Draft = Omit<LearningPath, "id"> & { id: string | null };

export function LearningPathsView() {
  const { setup, error, reload } = useGuidanceSetup();
  const [chosenProgram, setChosenProgram] = React.useState("");
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [deleting, setDeleting] = React.useState<LearningPath | null>(null);
  const [saving, setSaving] = React.useState<LearningPath["status"] | null>(null);

  const programId = chosenProgram || setup?.programs[0]?.id || "";
  const courses = (setup?.courses ?? []).filter((c) => c.programId === programId);
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const paths = (setup?.paths ?? []).filter((p) => p.programId === programId);

  const save = async (status: LearningPath["status"]) => {
    if (!draft) return;
    if (draft.title.trim().length < 3) {
      toast.error("Give the path a name of at least 3 letters.");
      return;
    }
    setSaving(status);
    try {
      const { id, ...path } = draft;
      await guidanceApi.savePath(id, { ...path, status });
      toast.success(status === "published" ? "Path is visible to students." : "Saved. Students do not see it yet.");
      setDraft(null);
      await reload();
    } catch (err) {
      toast.error(errorText(err, "Could not save the path."));
    } finally {
      setSaving(null);
    }
  };

  const move = (index: number, by: -1 | 1) => {
    if (!draft) return;
    const courseIds = [...draft.courseIds];
    [courseIds[index], courseIds[index + by]] = [courseIds[index + by], courseIds[index]];
    setDraft({ ...draft, courseIds });
  };

  return (
    <GuidanceGate ready={Boolean(setup)} available={setup?.available ?? false} error={error}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-[#64748B]">
          A path shows students which course to take first and which one comes next.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ProgramSelect
            programs={setup?.programs ?? []}
            value={programId}
            onChange={setChosenProgram}
          />
          <PrimaryButton
            type="button"
            size="sm"
            disabled={!programId}
            onClick={() =>
              setDraft({
                id: null,
                programId,
                title: "",
                description: "",
                status: "draft",
                courseIds: [],
              })
            }
          >
            <Plus className="h-4 w-4" />
            <span>New path</span>
          </PrimaryButton>
        </div>
      </div>

      {paths.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[#64748B]">
            No learning paths yet. Create one and add at least two courses in order.
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {paths.map((path) => (
            <li key={path.id}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                          {path.title}
                        </h2>
                        <StatusBadge status={path.status} />
                      </div>
                      {path.description && (
                        <p className="text-sm text-[#475569] dark:text-slate-300">
                          {path.description}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <SecondaryButton type="button" size="sm" onClick={() => setDraft(path)}>
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Change</span>
                      </SecondaryButton>
                      <SecondaryButton type="button" size="sm" onClick={() => setDeleting(path)}>
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </SecondaryButton>
                    </div>
                  </div>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-[#1E293B] dark:text-slate-200">
                    {path.courseIds.map((id) => {
                      const course = courseById.get(id);
                      return (
                        <li key={id}>
                          {course?.title ?? "Deleted course"}
                          {course && course.publishStatus !== "published" && (
                            <span className="text-[#C26227] dark:text-orange-300">
                              {" "}
                              (students do not see it)
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Change learning path" : "New learning path"}</DialogTitle>
            <DialogDescription>
              Put the courses in the order students should take them.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <FormField id="path-title" label="Name" required>
                <Input
                  id="path-title"
                  maxLength={200}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="For example: Start your own business"
                />
              </FormField>
              <FormField id="path-description" label="Description (you can leave this empty)">
                <Textarea
                  id="path-description"
                  rows={2}
                  maxLength={1000}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </FormField>
              <ol className="space-y-2">
                {draft.courseIds.map((id, i) => {
                  const name = courseById.get(id)?.title ?? "Deleted course";
                  return (
                    <li
                      key={id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
                    >
                      <span className="min-w-0 flex-1 break-words">
                        {i + 1}. {name}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        aria-label={`Move ${name} up`}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={i === draft.courseIds.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={`Move ${name} down`}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            courseIds: draft.courseIds.filter((c) => c !== id),
                          })
                        }
                        aria-label={`Remove ${name}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ol>
              <select
                aria-label="Add a course"
                value=""
                onChange={(e) =>
                  setDraft({ ...draft, courseIds: [...draft.courseIds, e.target.value] })
                }
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="" disabled>
                  Add a course...
                </option>
                {courses
                  .filter((c) => !draft.courseIds.includes(c.id) && c.publishStatus !== "archived")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({LEVEL_LABEL[c.level]}
                      {c.publishStatus === "published" ? "" : ", hidden from students"})
                    </option>
                  ))}
              </select>
            </div>
          )}
          <DialogFooter>
            <SecondaryButton
              type="button"
              disabled={saving !== null}
              onClick={() => void save("draft")}
            >
              {draft?.status === "published" ? "Hide from students" : "Save and finish later"}
            </SecondaryButton>
            <PrimaryButton
              type="button"
              loading={saving === "published"}
              disabled={saving !== null || (draft?.courseIds.length ?? 0) < 2}
              onClick={() => void save("published")}
            >
              {draft?.status === "published" ? "Save" : "Show to students"}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this path?"
        description={`"${deleting?.title ?? ""}" will be deleted. The courses in it and student progress stay as they are.`}
        confirmLabel="Delete path"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await guidanceApi.deletePath(deleting.id);
            toast.success("Path deleted.");
            setDeleting(null);
            await reload();
          } catch (err) {
            toast.error(errorText(err, "Could not delete the path."));
          }
        }}
      />
    </GuidanceGate>
  );
}
