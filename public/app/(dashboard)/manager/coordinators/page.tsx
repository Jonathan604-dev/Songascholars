"use client";

import * as React from "react";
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
import { getManagerScope } from "@/features/managers/manager-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";

export default function ManagerCoordinatorsPage() {
  const state = useDemoStore();
  const actor = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, actor?.id),
    [state.db, actor?.id]
  );

  const [selectedProgramByCoord, setSelectedProgramByCoord] = React.useState<
    Record<string, string>
  >({});
  const [confirmTarget, setConfirmTarget] = React.useState<{
    programId: string;
    programName: string;
    coordinatorId: string;
    coordinatorName: string;
    assign: boolean;
  } | null>(null);

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Coordinators">
        <div className="grid gap-6 md:grid-cols-2">
          {scope.coordinators.map((coord) => {
            const assignedPrograms = scope.programs.filter((p) =>
              coord.assignedProgramIds?.includes(p.id)
            );
            const candidatePrograms = scope.programs.filter(
              (p) => !coord.assignedProgramIds?.includes(p.id)
            );
            const chosenProgId =
              selectedProgramByCoord[coord.id] ?? candidatePrograms[0]?.id ?? "";

            return (
              <Card key={coord.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-lg">
                      {coord.firstName} {coord.lastName}
                    </CardTitle>
                    <p className="text-xs text-[#64748B]">{coord.email}</p>
                  </div>
                  <Badge variant="orange">
                    {assignedPrograms.length} program(s)
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-2">
                    <p className="font-bold text-[#14265B]">Assigned Programs</p>
                    {assignedPrograms.length === 0 ? (
                      <p className="text-[#64748B]">No programs assigned.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {assignedPrograms.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded-[8px] bg-[#F5F6FA] px-3 py-2"
                          >
                            <span className="font-bold text-[#14265B]">
                              {p.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  programId: p.id,
                                  programName: p.name,
                                  coordinatorId: coord.id,
                                  coordinatorName: `${coord.firstName} ${coord.lastName}`,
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

                  {candidatePrograms.length > 0 && (
                    <div className="flex items-center gap-2 border-t border-[#E5E7EB] pt-3">
                      <Select
                        value={chosenProgId}
                        onValueChange={(v) =>
                          setSelectedProgramByCoord((prev) => ({
                            ...prev,
                            [coord.id]: v,
                          }))
                        }
                      >
                        <SelectTrigger className="h-9 flex-1 text-xs">
                          <SelectValue placeholder="Choose program" />
                        </SelectTrigger>
                        <SelectContent>
                          {candidatePrograms.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <SecondaryButton
                        size="sm"
                        onClick={() => {
                          const target = candidatePrograms.find(
                            (p) => p.id === chosenProgId
                          );
                          if (!target) return;
                          setConfirmTarget({
                            programId: target.id,
                            programName: target.name,
                            coordinatorId: coord.id,
                            coordinatorName: `${coord.firstName} ${coord.lastName}`,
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
          open={Boolean(confirmTarget)}
          onOpenChange={(open) => !open && setConfirmTarget(null)}
          variant={confirmTarget?.assign ? "default" : "destructive"}
          title={`${confirmTarget?.assign ? "Assign" : "Unassign"} ${confirmTarget?.coordinatorName}?`}
          description={`${confirmTarget?.assign ? "Granting coordination access to" : "Removing coordination access from"} ${confirmTarget?.programName}.`}
          confirmLabel={confirmTarget?.assign ? "Assign" : "Unassign"}
          onConfirm={async () => {
            if (!actor || !confirmTarget) return;
            await operationsService.toggleCoordinatorProgram({
              programId: confirmTarget.programId,
              coordinatorId: confirmTarget.coordinatorId,
              assign: confirmTarget.assign,
              actorId: actor.id,
            });
            toast.success("Coordinator program assignment updated.");
          }}
        />
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
