"use client";

import * as React from "react";
import { Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { LearningMaterial } from "@/types";

export default function MentorMaterialsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LearningMaterial | null>(null);
  const [previewItem, setPreviewItem] = React.useState<LearningMaterial | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] =
    React.useState<LearningMaterial | null>(null);

  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [type, setType] = React.useState<LearningMaterial["type"]>("pdf");
  const [category, setCategory] = React.useState("Leadership & Character");
  const [url, setUrl] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openNew = () => {
    setEditing(null);
    setCohortId(scope.cohorts[0]?.id ?? "");
    setTitle("");
    setType("pdf");
    setCategory("Leadership & Character");
    setUrl("");
    setFormOpen(true);
  };

  const openEdit = (mat: LearningMaterial) => {
    setEditing(mat);
    setCohortId(mat.cohortId);
    setTitle(mat.title);
    setType(mat.type);
    setCategory(mat.category);
    setUrl(mat.url ?? "");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !cohortId || !title.trim()) {
      toast.error("Cohort and title are required.");
      return;
    }
    if (!editing?.contentMarkdown && !/^https?:\/\/\S+\.\S+/i.test(url.trim())) {
      toast.error("Add the link to the material. It should start with https://");
      return;
    }
    setSaving(true);
    try {
      await learningService.saveMaterial({
        id: editing?.id,
        cohortId,
        title: title.trim(),
        type,
        category: category.trim(),
        url: url.trim() || undefined,
        addedBy: user.id,
      });
      toast.success(
        editing ? "Material updated." : "Learning material added to cohort."
      );
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Learning Materials">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#64748B]">
              Materials added here appear immediately in the Participant Learning
              Resources view.
            </p>
            <PrimaryButton size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              <span>Add Material</span>
            </PrimaryButton>
          </div>

          {scope.materials.length === 0 ? (
            <EmptyState
              title="No materials added yet"
              description="Add PDFs, slides, videos, or reference links for your cohorts."
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {scope.materials.map((mat) => {
                const cohort = scope.cohorts.find((c) => c.id === mat.cohortId);
                return (
                  <Card key={mat.id} className="flex flex-col justify-between">
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="orange" className="uppercase">
                          {mat.type}
                        </Badge>
                        <span className="text-xs text-[#64748B]">
                          {formatDate(mat.addedAt)}
                        </span>
                      </div>
                      <CardTitle className="text-base">{mat.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="text-xs text-[#64748B] space-y-1">
                      <p>Category: {mat.category}</p>
                      <p>Cohort: {cohort?.name}</p>
                    </CardContent>
                    <CardFooter className="gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPreviewItem(mat)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEdit(mat)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${mat.title}`}
                        onClick={() => setDeleteTarget(mat)}
                      >
                        <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Material" : "Add Learning Material"}
              </DialogTitle>
              <DialogDescription>
                Categorize and add study material for your cohort.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
              <FormField id="mat-cohort" label="Cohort" required>
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger id="mat-cohort">
                    <SelectValue />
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
              <FormField id="mat-title" label="Title" required>
                <Input
                  id="mat-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="mat-type" label="Type" required>
                  <Select
                    value={type}
                    onValueChange={(v) => setType(v as LearningMaterial["type"])}
                  >
                    <SelectTrigger id="mat-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pdf">PDF</SelectItem>
                      <SelectItem value="slides">Slides</SelectItem>
                      <SelectItem value="video">Video</SelectItem>
                      <SelectItem value="document">Document</SelectItem>
                      <SelectItem value="link">Link</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField id="mat-cat" label="Category" required>
                  <Input
                    id="mat-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="mat-url" label="Link to the material">
                <Input
                  id="mat-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={saving}>
                  Save Material
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(previewItem)}
          onOpenChange={(open) => !open && setPreviewItem(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{previewItem?.title}</DialogTitle>
              <DialogDescription>
                {previewItem?.type.toUpperCase()} · {previewItem?.category}
              </DialogDescription>
            </DialogHeader>
            {previewItem?.contentMarkdown && (
              <p className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-[10px] bg-[#F5F6FA] p-4 text-sm text-[#1E293B] dark:bg-slate-800 dark:text-slate-100">
                {previewItem.contentMarkdown}
              </p>
            )}
            {previewItem?.url ? (
              <a
                href={previewItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-sm font-bold text-[#C26227] underline"
              >
                Open {previewItem.url}
              </a>
            ) : (
              !previewItem?.contentMarkdown && (
                <p className="text-sm text-[#64748B]">This material has no link.</p>
              )
            )}
          </DialogContent>
        </Dialog>

        <ConfirmationDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          variant="destructive"
          title={`Remove "${deleteTarget?.title}"?`}
          description="This removes the material from the cohort resources list."
          confirmLabel="Remove"
          onConfirm={async () => {
            if (!user || !deleteTarget) return;
            await learningService.deleteMaterial(deleteTarget.id, user.id);
            toast.success("Material removed.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
