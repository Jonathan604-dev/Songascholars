"use client";

import * as React from "react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";

const RUBRIC_KEYS = [
  { key: "communication", label: "Communication (1–5)" },
  { key: "leadership", label: "Leadership (1–5)" },
  { key: "teamwork", label: "Teamwork (1–5)" },
  {
    key: "technicalOrPreparation",
    label: "Preparation / Technical Skills (1–5)",
  },
] as const;

export default function MentorAssessmentsPage() {
  const state = useDemoStore();
  const user = getActiveDemoUser(state);
  const scope = React.useMemo(
    () => getMentorScope(state.db, user?.id),
    [state.db, user?.id]
  );

  const [participantId, setParticipantId] = React.useState(
    scope.participants[0]?.id ?? ""
  );
  const [cohortId, setCohortId] = React.useState(scope.cohorts[0]?.id ?? "");
  const [scores, setScores] = React.useState({
    communication: 4,
    leadership: 4,
    teamwork: 4,
    technicalOrPreparation: 4,
  });
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !participantId || !cohortId) {
      toast.error("Please select a participant and cohort.");
      return;
    }
    setSaving(true);
    try {
      await learningService.createAssessment({
        participantId,
        cohortId,
        evaluatorId: user.id,
        scores,
        notes: notes.trim() || undefined,
      });
      setNotes("");
      toast.success("Rubric assessment recorded and visible to participant.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="mentor">
      <DashboardShell role="mentor" pageTitle="Rubric Assessments">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Record Participant Assessment</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <FormField id="asm-part" label="Participant" required>
                  <Select
                    value={participantId}
                    onValueChange={setParticipantId}
                  >
                    <SelectTrigger id="asm-part">
                      <SelectValue placeholder="Select participant" />
                    </SelectTrigger>
                    <SelectContent>
                      {scope.participants.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.firstName} {p.lastName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField id="asm-cohort" label="Cohort" required>
                  <Select value={cohortId} onValueChange={setCohortId}>
                    <SelectTrigger id="asm-cohort">
                      <SelectValue placeholder="Select cohort" />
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

                <div className="grid gap-3 sm:grid-cols-2">
                  {RUBRIC_KEYS.map((item) => (
                    <FormField
                      key={item.key}
                      id={`rubric-${item.key}`}
                      label={item.label}
                    >
                      <Select
                        value={String(scores[item.key])}
                        onValueChange={(v) =>
                          setScores({ ...scores, [item.key]: Number(v) })
                        }
                      >
                        <SelectTrigger id={`rubric-${item.key}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} / 5
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                  ))}
                </div>

                <FormField id="asm-notes" label="Mentor observations">
                  <Textarea
                    id="asm-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Highlight strengths and growth areas..."
                  />
                </FormField>

                <PrimaryButton type="submit" loading={saving}>
                  Save Assessment
                </PrimaryButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Recent Assessments ({scope.assessments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {scope.assessments.map((asm) => {
                const p = state.db.users.find(
                  (u) => u.id === asm.participantId
                );
                return (
                  <div
                    key={asm.id}
                    className="rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] p-4 space-y-2 text-xs"
                  >
                    <div className="flex justify-between font-bold text-[#14265B]">
                      <span>
                        {p ? `${p.firstName} ${p.lastName}` : asm.participantId}
                      </span>
                      <span className="text-[#64748B]">
                        {formatDate(asm.date)}
                      </span>
                    </div>
                    <p className="text-[#1E293B]">
                      Comm: {asm.scores.communication}/5 · Lead:{" "}
                      {asm.scores.leadership}/5 · Team: {asm.scores.teamwork}/5
                      · Prep: {asm.scores.technicalOrPreparation}/5
                    </p>
                    {asm.notes && (
                      <p className="text-[#64748B]">{asm.notes}</p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
