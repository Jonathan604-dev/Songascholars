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
import { getManagerScope } from "@/features/managers/manager-selectors";
import { operationsService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { ProgramEvaluation } from "@/types";

export default function ManagerEvaluationPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getManagerScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [selectedId, setSelectedId] = React.useState(
    scope.evaluations[0]?.id ?? "new"
  );
  const currentEval = scope.evaluations.find((e) => e.id === selectedId);

  const [pickedProgramId, setProgramId] = React.useState(
    currentEval?.programId ?? ""
  );
  // Programs load after the page opens, so the default is worked out here
  const programId = pickedProgramId || scope.programs[0]?.id || "";
  const [objectivesText, setObjectivesText] = React.useState(
    currentEval?.objectives.join("\n") ?? ""
  );
  const [outcomesText, setOutcomesText] = React.useState(
    currentEval?.expectedOutcomes.join("\n") ?? ""
  );
  const [indicatorName, setIndicatorName] = React.useState(
    currentEval?.indicators[0]?.name ?? ""
  );
  const [indicatorTarget, setIndicatorTarget] = React.useState(
    currentEval?.indicators[0]?.target ?? ""
  );
  const [indicatorCurrent, setIndicatorCurrent] = React.useState(
    currentEval?.indicators[0]?.currentDemoValue ?? ""
  );
  const [notes, setNotes] = React.useState(currentEval?.notes ?? "");
  const [recommendations, setRecommendations] = React.useState(
    currentEval?.recommendations ?? ""
  );
  const [status, setStatus] = React.useState<ProgramEvaluation["status"]>(
    currentEval?.status ?? "draft"
  );
  const [saving, setSaving] = React.useState(false);

  const loadEvaluation = (id: string) => {
    setSelectedId(id);
    const ev = scope.evaluations.find((e) => e.id === id);
    if (!ev) {
      setProgramId("");
      setObjectivesText("");
      setOutcomesText("");
      setIndicatorName("");
      setIndicatorTarget("");
      setIndicatorCurrent("");
      setNotes("");
      setRecommendations("");
      setStatus("draft");
      return;
    }
    setProgramId(ev.programId);
    setObjectivesText(ev.objectives.join("\n"));
    setOutcomesText(ev.expectedOutcomes.join("\n"));
    setIndicatorName(ev.indicators[0]?.name ?? "");
    setIndicatorTarget(ev.indicators[0]?.target ?? "");
    setIndicatorCurrent(ev.indicators[0]?.currentDemoValue ?? "");
    setNotes(ev.notes);
    setRecommendations(ev.recommendations);
    setStatus(ev.status);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!programId) {
      toast.error("Choose a program for this evaluation.");
      return;
    }
    const indicator = {
      name: indicatorName.trim(),
      target: indicatorTarget.trim(),
      currentDemoValue: indicatorCurrent.trim(),
    };
    const hasIndicator = Object.values(indicator).some(Boolean);
    if (hasIndicator && !Object.values(indicator).every(Boolean)) {
      toast.error("Fill in the indicator name, target and current value, or leave all three empty.");
      return;
    }
    setSaving(true);
    try {
      const saved = await operationsService.saveEvaluation(
        {
          id: selectedId === "new" ? undefined : selectedId,
          programId,
          objectives: objectivesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          expectedOutcomes: outcomesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          indicators: hasIndicator ? [indicator] : [],
          notes: notes.trim(),
          recommendations: recommendations.trim(),
          status,
        },
        user.id
      );
      setSelectedId(saved.id);
      toast.success(`Evaluation saved (${saved.status}).`);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="manager">
      <DashboardShell role="manager" pageTitle="Program Evaluation">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3">
            {scope.evaluations.map((ev) => {
              const prog = scope.programs.find((p) => p.id === ev.programId);
              return (
                <Card
                  key={ev.id}
                  onClick={() => loadEvaluation(ev.id)}
                  className={`cursor-pointer transition-colors ${
                    selectedId === ev.id
                      ? "border-2 border-[#EF863E] bg-[#FDEEE3]/30"
                      : "hover:bg-[#F5F6FA]"
                  }`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="text-[11px] text-[#64748B]">
                        {formatDate(ev.updatedAt)}
                      </span>
                    </div>
                    <CardTitle className="text-base">{prog?.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-[#64748B]">
                    {ev.indicators[0] ? (
                      <>
                        {ev.indicators[0].name}:{" "}
                        <strong className="text-[#14265B]">
                          {ev.indicators[0].currentDemoValue}
                        </strong>{" "}
                        / {ev.indicators[0].target}
                      </>
                    ) : (
                      "No indicator recorded"
                    )}
                  </CardContent>
                </Card>
              );
            })}
            <PrimaryButton
              size="sm"
              className="w-full"
              onClick={() => loadEvaluation("new")}
            >
              + New Evaluation
            </PrimaryButton>
          </div>

          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Evaluation Details</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="ev-prog" label="Program">
                    <Select value={programId} onValueChange={setProgramId}>
                      <SelectTrigger id="ev-prog">
                        <SelectValue placeholder="Choose a program" />
                      </SelectTrigger>
                      <SelectContent>
                        {scope.programs.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField id="ev-status" label="Status">
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        setStatus(v as ProgramEvaluation["status"])
                      }
                    >
                      <SelectTrigger id="ev-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">Draft</SelectItem>
                        <SelectItem value="final">Final</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <FormField
                  id="ev-obj"
                  label="Objectives (one per line)"
                >
                  <Textarea
                    id="ev-obj"
                    rows={3}
                    value={objectivesText}
                    onChange={(e) => setObjectivesText(e.target.value)}
                  />
                </FormField>

                <FormField
                  id="ev-out"
                  label="Expected outcomes (one per line)"
                >
                  <Textarea
                    id="ev-out"
                    rows={3}
                    value={outcomesText}
                    onChange={(e) => setOutcomesText(e.target.value)}
                  />
                </FormField>

                <div className="grid gap-3 sm:grid-cols-3 rounded-[10px] bg-[#F5F6FA] p-4">
                  <FormField id="ind-name" label="Indicator">
                    <Input
                      id="ind-name"
                      placeholder="e.g. Attendance rate"
                      value={indicatorName}
                      onChange={(e) => setIndicatorName(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ind-target" label="Target">
                    <Input
                      id="ind-target"
                      placeholder="e.g. 85%"
                      value={indicatorTarget}
                      onChange={(e) => setIndicatorTarget(e.target.value)}
                    />
                  </FormField>
                  <FormField id="ind-curr" label="Current Value">
                    <Input
                      id="ind-curr"
                      placeholder="e.g. 70%"
                      value={indicatorCurrent}
                      onChange={(e) => setIndicatorCurrent(e.target.value)}
                    />
                  </FormField>
                </div>

                <FormField id="ev-notes" label="Evaluation notes">
                  <Textarea
                    id="ev-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </FormField>

                <FormField id="ev-rec" label="Recommendations">
                  <Textarea
                    id="ev-rec"
                    rows={3}
                    value={recommendations}
                    onChange={(e) => setRecommendations(e.target.value)}
                  />
                </FormField>

                <PrimaryButton type="submit" loading={saving}>
                  Save Evaluation
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
