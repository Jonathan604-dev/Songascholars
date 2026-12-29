"use client";

import * as React from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { WrittenAnswersMarker, type WrittenAnswer } from "@/features/coordinators/MarkingGuide";
import { getMentorScope } from "@/features/mentors/mentor-selectors";
import { liveCoordinatorApi } from "@/lib/api/live-services";
import { learningService } from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";

interface MentorQuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  cohortName: string;
  learnerName: string;
  learnerEmail: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  gradingStatus: string;
  feedback: string;
  submittedAt: string;
  answers: Record<string, unknown>;
  shortAnswerQuestions: WrittenAnswer[];
  autoScore: number;
}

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

  const [pickedParticipantId, setParticipantId] = React.useState("");
  const [pickedCohortId, setCohortId] = React.useState("");
  // The people arrive after the page opens, so the first ones are chosen here
  const participantId = pickedParticipantId || scope.participants[0]?.id || "";
  const cohortId = pickedCohortId || scope.cohorts[0]?.id || "";
  const [scores, setScores] = React.useState({
    communication: 4,
    leadership: 4,
    teamwork: 4,
    technicalOrPreparation: 4,
  });
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Course Quiz Attempts Grading Queue (from Neon via /learning/assessments/admin-hub)
  const [quizAttempts, setQuizAttempts] = React.useState<MentorQuizAttempt[]>([]);
  const [loadingHub, setLoadingHub] = React.useState(true);
  const [gradingAttempt, setGradingAttempt] = React.useState<MentorQuizAttempt | null>(null);
  const [quizScore, setQuizScore] = React.useState("0");
  const [quizFeedback, setQuizFeedback] = React.useState("");
  const [savingQuizGrade, setSavingQuizGrade] = React.useState(false);

  const userId = user?.id;
  const loadQuizHub = React.useCallback(async () => {
    if (!userId) return;
    setLoadingHub(true);
    try {
      const hub = await liveCoordinatorApi.getAssessmentsHub<{
        quizAttempts?: MentorQuizAttempt[];
      }>(userId, true);
      setQuizAttempts(hub.quizAttempts ?? []);
    } catch {
      // Keep existing list
    } finally {
      setLoadingHub(false);
    }
  }, [userId]);

  React.useEffect(() => runSoon(() => {
    void loadQuizHub();
  }), [loadQuizHub]);

  const handleGradeQuizAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingAttempt) return;
    setSavingQuizGrade(true);
    try {
      await liveCoordinatorApi.gradeQuizAttempt(gradingAttempt.id, {
        score: Math.max(0, Number(quizScore) || 0),
        feedback: quizFeedback.trim() || undefined,
      });
      toast.success("Quiz attempt graded and learner notified.");
      setGradingAttempt(null);
      await loadQuizHub();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not grade quiz attempt.");
    } finally {
      setSavingQuizGrade(false);
    }
  };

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
      <DashboardShell role="mentor" pageTitle="Assessments & Quiz Grading">
        <Tabs defaultValue="quizzes" className="space-y-4">
          <TabsList>
            <TabsTrigger value="quizzes">
              Quiz Attempts &amp; Grading ({quizAttempts.length})
            </TabsTrigger>
            <TabsTrigger value="rubric">
              Participant Rubrics ({scope.assessments.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="quizzes">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-[#EF863E]" />
                  <span>Course Quiz Attempts in Assigned Cohorts</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingHub ? (
                  <div className="space-y-2">
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </div>
                ) : quizAttempts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#64748B]">
                    No quiz attempts recorded in your assigned cohorts yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {quizAttempts.map((att) => (
                      <div
                        key={att.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-3.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#14265B] dark:text-slate-100">
                              {att.learnerName || att.learnerEmail}
                            </span>
                            <Badge variant={att.passed ? "success" : "warning"}>
                              {att.score}/{att.maxScore} ({att.percentage}%)
                            </Badge>
                            <StatusBadge status={att.gradingStatus} />
                          </div>
                          <p className="text-[#64748B] dark:text-slate-400">
                            {att.quizTitle} · {att.cohortName} · Attempt #{att.attemptNumber} ·{" "}
                            {formatDate(att.submittedAt)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setGradingAttempt(att);
                            setQuizScore(String(att.score));
                            setQuizFeedback(att.feedback ?? "");
                          }}
                        >
                          {att.gradingStatus === "pending_manual"
                            ? "Grade Short Answers"
                            : "Adjust Score / Feedback"}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="rubric">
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
          </TabsContent>
        </Tabs>

        <Dialog
          open={Boolean(gradingAttempt)}
          onOpenChange={(open) => !open && setGradingAttempt(null)}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                Grade Quiz Attempt — {gradingAttempt?.learnerName}
              </DialogTitle>
              <DialogDescription>
                {gradingAttempt?.quizTitle} (Max score: {gradingAttempt?.maxScore})
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleGradeQuizAttempt} className="space-y-4">
              {gradingAttempt && (
                <WrittenAnswersMarker
                  key={gradingAttempt.id}
                  questions={gradingAttempt.shortAnswerQuestions}
                  answers={gradingAttempt.answers}
                  autoScore={gradingAttempt.autoScore}
                  onTotal={(total) => setQuizScore(String(Math.round(total)))}
                />
              )}
              <FormField id="qa-score" label="Score" required>
                <Input
                  id="qa-score"
                  type="number"
                  min={0}
                  max={gradingAttempt?.maxScore ?? 100}
                  value={quizScore}
                  onChange={(e) => setQuizScore(e.target.value)}
                />
              </FormField>
              <FormField id="qa-fb" label="Mentor Feedback">
                <Textarea
                  id="qa-fb"
                  rows={3}
                  value={quizFeedback}
                  onChange={(e) => setQuizFeedback(e.target.value)}
                  placeholder="Provide feedback on the learner's responses..."
                />
              </FormField>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setGradingAttempt(null)}
                >
                  Cancel
                </Button>
                <PrimaryButton type="submit" loading={savingQuizGrade}>
                  Save Quiz Grade
                </PrimaryButton>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
