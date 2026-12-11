"use client";

import * as React from "react";
import { CheckCircle2, Eye, FileText, Film, Link2, Presentation } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { SearchInput } from "@/components/shared/SearchInput";
import { FilterDropdown } from "@/components/shared/FilterDropdown";
import { EmptyState } from "@/components/shared/States";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getParticipantScope } from "@/features/participants/participant-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { LearningMaterial } from "@/types";

const TYPE_ICONS = {
  pdf: FileText,
  document: FileText,
  video: Film,
  slides: Presentation,
  link: Link2,
};

export default function ParticipantResourcesPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getParticipantScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [search, setSearch] = React.useState("");
  const [types, setTypes] = React.useState<string[]>([]);
  const [previewItem, setPreviewItem] = React.useState<LearningMaterial | null>(
    null
  );
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return scope.materials.filter((m) => {
      if (types.length > 0 && !types.includes(m.type)) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scope.materials, search, types]);

  const handleToggleCompleted = async (mat: LearningMaterial) => {
    if (!user) return;
    setTogglingId(mat.id);
    try {
      const done = await learningService.toggleMaterialCompleted(mat.id, user.id);
      toast.success(
        done ? "Marked resource as completed." : "Marked resource as incomplete."
      );
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="participant">
      <DashboardShell role="participant" pageTitle="Learning Resources">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E7EB] bg-white p-4">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search study resources..."
            />
            <FilterDropdown
              label="Type"
              options={[
                { value: "pdf", label: "PDF" },
                { value: "video", label: "Video" },
                { value: "slides", label: "Slides" },
                { value: "document", label: "Document" },
                { value: "link", label: "Link" },
              ]}
              selected={types}
              onChange={setTypes}
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No learning resources found"
              description="Try clearing your search or type filter."
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((mat) => {
                const Icon = TYPE_ICONS[mat.type];
                const isDone = Boolean(
                  user && mat.completedByParticipantIds?.includes(user.id)
                );
                const cohort = scope.cohorts.find((c) => c.id === mat.cohortId);

                return (
                  <Card key={mat.id} className="flex flex-col justify-between">
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="orange" className="uppercase">
                          {mat.type}
                        </Badge>
                        {isDone && (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Completed</span>
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="flex items-start gap-2 text-base">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#14265B]" />
                        <span>{mat.title}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs text-[#64748B]">
                      <p>Category: {mat.category}</p>
                      <p>Cohort: {cohort?.name ?? "Cohort"}</p>
                      <p>Added: {formatDate(mat.addedAt)}</p>
                    </CardContent>
                    <CardFooter className="gap-2">
                      <SecondaryButton
                        size="sm"
                        onClick={() => setPreviewItem(mat)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </SecondaryButton>
                      <PrimaryButton
                        size="sm"
                        loading={togglingId === mat.id}
                        onClick={() => void handleToggleCompleted(mat)}
                      >
                        {isDone ? "Completed" : "Mark done"}
                      </PrimaryButton>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Dialog
          open={Boolean(previewItem)}
          onOpenChange={(open) => !open && setPreviewItem(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{previewItem?.title}</DialogTitle>
              <DialogDescription>
                Simulated resource viewer ({previewItem?.type.toUpperCase()} ·{" "}
                {previewItem?.category})
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 text-sm text-[#1E293B]">
              <p className="font-bold text-[#14265B]">
                Demonstration Preview
              </p>
              <p className="text-xs text-[#64748B]">
                In production, this viewer loads the uploaded PDF, slides,
                recorded video, or external study link provided by your Songa
                mentor.
              </p>
              {previewItem?.url && (
                <p className="text-xs text-[#14265B] break-all">
                  Reference URL (demo): {previewItem.url}
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
