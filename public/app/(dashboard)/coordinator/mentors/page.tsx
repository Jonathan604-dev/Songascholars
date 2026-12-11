"use client";

import * as React from "react";
import { UserCheck } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCoordinatorScope } from "@/features/coordinators/coordinator-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function CoordinatorMentorsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getCoordinatorScope(state.db, actor?.id),
    [state.db, actor?.id]
  );

  const [selectedCohortByMentor, setSelectedCohortByMentor] = React.useState<
    Record<string, string>
  >({});
  const [confirmAction, setConfirmAction] = React.useState<{
    cohortId: string;
    mentorId: string;
    mentorName: string;
    cohortName: string;
    assign: boolean;
  } | null>(null);

  return (
    <DashboardRouteGuard allowedRole="coordinator">
      <DashboardShell role="coordinator" pageTitle="Mentors & Trainers">
        <div className="grid gap-6 md:grid-cols-2">
          {scope.mentors.map((mentor) => {
            const assignedCohorts = scope.cohorts.filter((c) =>
              c.mentorIds.includes(mentor.id)
            );
            const participantLoad = assignedCohorts.reduce(
              (acc, c) => acc + c.participantIds.length,
              0
            );
            const candidateCohorts = scope.cohorts.filter(
              (c) => !c.mentorIds.includes(mentor.id)
            );
            const chosenCohortId =
              selectedCohortByMentor[mentor.id] ?? candidateCohorts[0]?.id ?? "";

            return (
              <Card key={mentor.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <UserCheck className="h-4 w-4 text-[#EF863E]" />
                      <span>
                        {mentor.firstName} {mentor.lastName}
                      </span>
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">{mentor.email}</p>
                  </div>
                  <Badge variant="orange" className="tabular-nums">
                    Load: {participantLoad} participants
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-2">
                    <p className="font-bold text-[#14265B]">
                      Assigned Cohorts ({assignedCohorts.length})
                    </p>
                    {assignedCohorts.length === 0 ? (
                      <p className="text-[#64748B]">
                        Not assigned to cohorts in your programs yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {assignedCohorts.map((c) => (
                          <li
                            key={c.id}
                            className="flex items-center justify-between gap-2 rounded-[8px] bg-[#F5F6FA] px-3 py-2"
                          >
                            <span className="font-bold text-[#14265B]">
                              {c.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  cohortId: c.id,
                                  mentorId: mentor.id,
                                  mentorName: `${mentor.firstName} ${mentor.lastName}`,
                                  cohortName: c.name,
                                  assign: false,
                                })
                              }
                              className="font-bold text-[#B91C1C] hover:underline cursor-pointer"
                            >
                              Unassign
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {candidateCohorts.length > 0 && (
                    <div className="flex items-center gap-2 border-t border-[#E5E7EB] pt-3">
                      <Select
                        value={chosenCohortId}
                        onValueChange={(v) =>
                          setSelectedCohortByMentor((prev) => ({
                            ...prev,
                            [mentor.id]: v,
                          }))
                        }
                      >
                        <SelectTrigger className="h-9 flex-1 text-xs">
                          <SelectValue placeholder="Choose cohort" />
                        </SelectTrigger>
                        <SelectContent>
                          {candidateCohorts.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <SecondaryButton
                        size="sm"
                        onClick={() => {
                          const target = candidateCohorts.find(
                            (c) => c.id === chosenCohortId
                          );
                          if (!target) return;
                          setConfirmAction({
                            cohortId: target.id,
                            mentorId: mentor.id,
                            mentorName: `${mentor.firstName} ${mentor.lastName}`,
                            cohortName: target.name,
                            assign: true,
                          });
                        }}
                      >
                        Assign
                      </SecondaryButton>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <ConfirmationDialog
          open={Boolean(confirmAction)}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          variant={confirmAction?.assign ? "default" : "destructive"}
          title={
            confirmAction?.assign
              ? `Assign ${confirmAction.mentorName}?`
              : `Unassign ${confirmAction?.mentorName}?`
          }
          description={`${confirmAction?.assign ? "Assigning to" : "Removing from"} ${confirmAction?.cohortName}.`}
          confirmLabel={confirmAction?.assign ? "Assign" : "Unassign"}
          onConfirm={async () => {
            if (!actor || !confirmAction) return;
            await operationsService.toggleMentorAssignment({
              cohortId: confirmAction.cohortId,
              mentorId: confirmAction.mentorId,
              assign: confirmAction.assign,
              actorId: actor.id,
            });
            toast.success("Mentor cohort assignment updated.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
