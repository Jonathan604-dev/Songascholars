"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  HelpCircle,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useStudentWorkspace,
  type StudentAssignmentItem,
  type StudentQuizItem,
} from "@/features/student/useStudentWorkspace";
import { liveLearningApi } from "@/lib/api/live-services";
import { formatDate } from "@/lib/utils/formatters";

export default function ApplicantAssignmentsPage() {
  const { data, loading, reload } = useStudentWorkspace();
  const [submitTarget, setSubmitTarget] =
    React.useState<StudentAssignmentItem | null>(null);
  const [responseText, setResponseText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [activeQuiz, setActiveQuiz] = React.useState<StudentQuizItem | null>(
    null
  );
  const [quizAnswers, setQuizAnswers] = React.useState<Record<string, number>>(
    {}
  );
  const [submittingQuiz, setSubmittingQuiz] = React.useState(false);

  const assignments = data?.assignments ?? [];
  const quizzes = data?.quizzes ?? [];

  const stats = React.useMemo(() => {
    const total = assignments.length;
    const pending = assignments.filter((a) => !a.submission).length;
    const submitted = assignments.filter(
      (a) => a.submission && a.submission.score === null
    ).length;
    const graded = assignments.filter(
      (a) => a.submission && a.submission.score !== null
    ).length;
    return { total, pending, submitted, graded };
  }, [assignments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget || !responseText.trim()) {
      toast.error("Please enter your response.");
      return;
    }
    setSubmitting(true);
    try {
      await liveLearningApi.submitAssignment(
        submitTarget.id,
        responseText.trim()
      );
      await reload(true);
      toast.success(`"${submitTarget.title}" submitted.`);
      setSubmitTarget(null);
      setResponseText("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit assignment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttemptQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    setSubmittingQuiz(true);
    try {
      const res = await liveLearningApi.attemptQuiz(activeQuiz.id, quizAnswers);
      await reload(true);
      toast.success(
        `Quiz graded: ${res.score}/${res.maxScore} (${res.percent}%) — ${res.passed ? "Passed" : "Retry"}`
      );
      setActiveQuiz(null);
      setQuizAnswers({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit quiz.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle="Assignments & Quizzes">
        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="space-y-2 p-4">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-8 w-14" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Skeleton className="h-52 w-full rounded-[12px]" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* 4 Counting-Number KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-t-4 border-t-[#14265B]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Total Assignments
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#14265B]">
                      {stats.total}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF2FF] text-[#14265B]">
                    <ClipboardList className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#EF863E]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Pending
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#C26227]">
                      {stats.pending}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FFF3EB] text-[#C26227]">
                    <Clock className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#2563EB]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Submitted
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#1D4ED8]">
                      {stats.submitted}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8]">
                    <Send className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>

              <Card className="border-t-4 border-t-[#047857]">
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Graded
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#047857]">
                      {stats.graded}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#ECFDF5] text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            </div>

            {/* Assignments List */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg text-[#14265B]">
                  Course Assignments ({assignments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {assignments.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#64748B]">
                    No assignments posted for your enrolled courses yet.
                  </p>
                ) : (
                  assignments.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge
                              status={
                                a.submission ? a.submission.status : "pending"
                              }
                            />
                            <Badge variant="outline">{a.cohortName}</Badge>
                            <span className="text-xs text-[#64748B]">
                              Due {formatDate(a.dueDate)} · Max {a.maxScore} pts
                            </span>
                          </div>
                          <h3 className="font-serif text-base font-bold text-[#14265B]">
                            {a.title}
                          </h3>
                          <p className="text-sm text-[#475569]">
                            {a.description}
                          </p>
                        </div>
                        {!a.submission && (
                          <PrimaryButton
                            size="sm"
                            onClick={() => {
                              setSubmitTarget(a);
                              setResponseText("");
                            }}
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Submit</span>
                          </PrimaryButton>
                        )}
                      </div>
                      {a.submission && (
                        <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-3 text-xs space-y-1">
                          <p className="font-bold text-[#14265B]">
                            Submitted {formatDate(a.submission.submittedAt)}
                            {a.submission.score !== null
                              ? ` · Score: ${a.submission.score}/${a.maxScore}`
                              : " · Awaiting grading"}
                          </p>
                          {a.submission.feedback && (
                            <p className="text-[#047857]">
                              Feedback: {a.submission.feedback}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Auto-Graded Quizzes */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-[#14265B]">
                  <HelpCircle className="h-5 w-5 text-[#EF863E]" />
                  <span>Course Quizzes ({quizzes.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {quizzes.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#64748B]">
                    No quizzes published for your enrolled courses yet.
                  </p>
                ) : (
                  quizzes.map((q) => (
                    <div
                      key={q.id}
                      className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="orange">
                            {q.questionCount} questions
                          </Badge>
                          <Badge variant="outline">{q.cohortName}</Badge>
                          {q.latestAttempt && (
                            <Badge variant="default">
                              Last Score: {q.latestAttempt.score}/
                              {q.latestAttempt.maxScore} (
                              {q.latestAttempt.passed ? "Passed" : "Retry"})
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-serif text-base font-bold text-[#14265B]">
                          {q.title}
                        </h3>
                        {q.description && (
                          <p className="text-xs text-[#64748B]">
                            {q.description}
                          </p>
                        )}
                      </div>
                      <PrimaryButton
                        size="sm"
                        onClick={() => {
                          setActiveQuiz(q);
                          setQuizAnswers({});
                        }}
                      >
                        {q.latestAttempt ? "Retake Quiz" : "Take Quiz"}
                      </PrimaryButton>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Submit Assignment Dialog */}
        <Dialog
          open={Boolean(submitTarget)}
          onOpenChange={(open) => !open && setSubmitTarget(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Submit Assignment</DialogTitle>
              <DialogDescription>{submitTarget?.title}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField id="as-body" label="Your Response" required>
                <Textarea
                  id="as-body"
                  rows={6}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Write your completed assignment response..."
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <SecondaryButton
                  type="button"
                  size="sm"
                  onClick={() => setSubmitTarget(null)}
                >
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="submit" size="sm" loading={submitting}>
                  Submit Assignment
                </PrimaryButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Take Quiz Dialog */}
        <Dialog
          open={Boolean(activeQuiz)}
          onOpenChange={(open) => !open && setActiveQuiz(null)}
        >
          <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{activeQuiz?.title}</DialogTitle>
              <DialogDescription>
                Select one option per question and submit for instant grading.
              </DialogDescription>
            </DialogHeader>
            {activeQuiz && (
              <form onSubmit={handleAttemptQuiz} className="space-y-4">
                {activeQuiz.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="space-y-2 rounded-[8px] border border-[#E5E7EB] p-3.5"
                  >
                    <p className="text-sm font-bold text-[#14265B]">
                      {idx + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={optIdx}
                          className="flex items-center gap-2 rounded-[6px] border border-[#E5E7EB] px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]"
                        >
                          <input
                            type="radio"
                            name={`quiz-${q.id}`}
                            checked={quizAnswers[q.id] === optIdx}
                            onChange={() =>
                              setQuizAnswers((prev) => ({
                                ...prev,
                                [q.id]: optIdx,
                              }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveQuiz(null)}
                  >
                    Cancel
                  </Button>
                  <PrimaryButton
                    type="submit"
                    size="sm"
                    loading={submittingQuiz}
                  >
                    Submit Quiz
                  </PrimaryButton>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
