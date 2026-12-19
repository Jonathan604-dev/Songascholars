"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import type { ProgramActivity } from "@/types";

export default function ContentProgramsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const { programs, activities } = state.db;

  const [programDrafts, setProgramDrafts] = React.useState<
    Record<string, { mission: string; description: string }>
  >(() =>
    Object.fromEntries(
      programs.map((p) => [
        p.id,
        { mission: p.mission, description: p.description },
      ])
    )
  );

  const [activityDrafts, setActivityDrafts] = React.useState<
    Record<string, { description: string; status: ProgramActivity["status"] }>
  >(() =>
    Object.fromEntries(
      activities.map((a) => [
        a.id,
        { description: a.description, status: a.status },
      ])
    )
  );

  return (
    <DashboardRouteGuard allowedRole="content_editor">
      <DashboardShell role="content_editor" pageTitle="Program Public Content">
        <div className="space-y-8">
          {programs.map((prog) => {
            const draft = programDrafts[prog.id] ?? {
              mission: prog.mission,
              description: prog.description,
            };
            const progActs = activities.filter((a) => a.programId === prog.id);

            return (
              <Card key={prog.id} className="border-t-4 border-t-[#EF863E]">
                <CardHeader>
                  <CardTitle>{prog.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-3">
                    <FormField id={`cp-mis-${prog.id}`} label="Mission statement">
                      <Input
                        id={`cp-mis-${prog.id}`}
                        value={draft.mission}
                        onChange={(e) =>
                          setProgramDrafts((prev) => ({
                            ...prev,
                            [prog.id]: { ...draft, mission: e.target.value },
                          }))
                        }
                      />
                    </FormField>
                    <FormField id={`cp-desc-${prog.id}`} label="Public description">
                      <Textarea
                        id={`cp-desc-${prog.id}`}
                        rows={3}
                        value={draft.description}
                        onChange={(e) =>
                          setProgramDrafts((prev) => ({
                            ...prev,
                            [prog.id]: {
                              ...draft,
                              description: e.target.value,
                            },
                          }))
                        }
                      />
                    </FormField>
                    <PrimaryButton
                      size="sm"
                      onClick={async () => {
                        if (!user) return;
                        try {
                          await cmsService.updateProgramPublicContent(
                            {
                              programId: prog.id,
                              mission: draft.mission,
                              description: draft.description,
                            },
                            user.id
                          );
                        } catch (err) {
                          toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
                          return;
                        }
                        toast.success(`Updated public copy for ${prog.name}.`);
                      }}
                    >
                      Save Program Copy
                    </PrimaryButton>
                  </div>

                  <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
                    <p className="text-xs font-bold tracking-wider text-[#14265B] uppercase">
                      Activities &amp; Public Labels
                    </p>
                    {progActs.map((act) => {
                      const actDraft = activityDrafts[act.id] ?? {
                        description: act.description,
                        status: act.status,
                      };
                      return (
                        <div
                          key={act.id}
                          className="flex flex-col gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex-1 space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[#14265B]">
                                {act.name}
                              </span>
                              <StatusBadge
                                status={
                                  actDraft.status === "planned"
                                    ? "planned"
                                    : actDraft.status
                                }
                              />
                            </div>
                            <Input
                              value={actDraft.description}
                              onChange={(e) =>
                                setActivityDrafts((prev) => ({
                                  ...prev,
                                  [act.id]: {
                                    ...actDraft,
                                    description: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Select
                              value={actDraft.status}
                              onValueChange={(v) =>
                                setActivityDrafts((prev) => ({
                                  ...prev,
                                  [act.id]: {
                                    ...actDraft,
                                    status: v as ProgramActivity["status"],
                                  },
                                }))
                              }
                            >
                              <SelectTrigger className="w-[160px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="planned">
                                  Coming in 2027
                                </SelectItem>
                                <SelectItem value="completed">
                                  Completed
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <PrimaryButton
                              size="sm"
                              onClick={async () => {
                                if (!user) return;
                                try {
                                  await cmsService.updateActivityPublicStatus(
                                    {
                                      activityId: act.id,
                                      description: actDraft.description,
                                      status: actDraft.status,
                                    },
                                    user.id
                                  );
                                } catch (err) {
                                  toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
                                  return;
                                }
                                toast.success(`Updated ${act.name}.`);
                              }}
                            >
                              Save
                            </PrimaryButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
