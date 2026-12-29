"use client";

import * as React from "react";
import { useDepartment } from "@/features/departments/useDepartment";
import { CheckCircle2, HelpCircle, MessageSquare, Star } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuestionThread } from "@/features/community/QuestionThread";
import { Stars } from "@/features/community/Stars";
import { useUserId } from "@/features/community/useMyCommunity";
import { communityApi, type StaffQuestion, type StaffReview } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";
import { formatDate } from "@/lib/utils/formatters";

const waits = (q: StaffQuestion) => !q.answers.some((a) => a.fromTeam);
const has = (search: string, ...texts: string[]) =>
  texts.some((t) => t.toLowerCase().includes(search.trim().toLowerCase()));

function Empty({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="py-10 text-center text-sm text-[#64748B]">{text}</CardContent>
    </Card>
  );
}

/** Staff: questions learners ask under lessons, and reviews of finished courses. */
export function StaffQuestionsView({ canHideReviews = true }: { canHideReviews?: boolean }) {
  const userId = useUserId();
  const questions = useLive(
    userId,
    (fresh) => communityApi.staffQuestions(userId!, fresh),
    ["community"]
  );
  const reviews = useLive(
    userId,
    (fresh) => communityApi.staffReviews(userId!, fresh),
    ["community"]
  );
  const { id: departmentId } = useDepartment();
  const [onlyWaiting, setOnlyWaiting] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);

  const error = questions.error ?? reviews.error;
  if (!questions.data || !reviews.data) {
    return error ? (
      <ErrorState
        title="Could not load the questions"
        message={error}
        onRetry={() => void Promise.all([questions.reload(), reviews.reload()])}
      />
    ) : (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }
  if (!questions.data.available) return <Empty text="This page is not switched on yet." />;

  const inDepartment = (row: { programId: string }) =>
    !departmentId || row.programId === departmentId;
  const allQuestions = questions.data.items.filter(inDepartment);
  const allReviews = reviews.data.items.filter(inDepartment);
  const waiting = allQuestions.filter(waits).length;
  const average = allReviews.length
    ? Math.round((allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length) * 10) / 10
    : "-";
  const shownQuestions = allQuestions.filter(
    (q) => (!onlyWaiting || waits(q)) && has(search, q.body, q.name, q.lessonTitle, q.courseTitle)
  );
  const shownReviews = allReviews.filter((r) => has(search, r.comment, r.name, r.courseTitle));

  const toggleReview = async (r: StaffReview) => {
    setBusy(r.courseId + r.participantId);
    try {
      await communityApi.hideReview({
        courseId: r.courseId,
        participantId: r.participantId,
        hidden: !r.hidden,
      });
      await reviews.reload();
      toast.success(r.hidden ? "Students can see it again." : "Students do not see it any more.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Waiting for an answer", value: waiting, icon: HelpCircle },
          { label: "Answered", value: allQuestions.length - waiting, icon: CheckCircle2 },
          { label: "Course reviews", value: allReviews.length, icon: MessageSquare },
          { label: "Average stars", value: average, icon: Star },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="space-y-1.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#64748B]">{label}</span>
                <Icon className="h-4 w-4 shrink-0 text-[#EF863E]" />
              </div>
              <p className="text-2xl font-bold text-[#14265B]">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by student, course or words"
        aria-label="Search by student, course or words"
        className="max-w-sm"
      />

      <Tabs defaultValue="questions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="questions">Questions ({allQuestions.length})</TabsTrigger>
          <TabsTrigger value="reviews">Course reviews ({allReviews.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="questions" className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-[#334155]">
            <input
              type="checkbox"
              checked={onlyWaiting}
              onChange={(e) => setOnlyWaiting(e.target.checked)}
              className="h-4 w-4 accent-[#14265B]"
            />
            Show only questions waiting for an answer
          </label>
          {shownQuestions.length === 0 ? (
            <Empty
              text={
                allQuestions.length === 0
                  ? "No questions yet. Students can ask under each lesson."
                  : "Nothing matches."
              }
            />
          ) : (
            shownQuestions.map((q) => (
              <Card key={q.id}>
                <CardContent role="article" className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#64748B]">
                    <Badge variant={waits(q) ? "warning" : "success"}>
                      {waits(q) ? "Waiting" : "Answered"}
                    </Badge>
                    {q.courseTitle} · {q.lessonTitle}
                  </div>
                  <QuestionThread question={q} staff onChanged={questions.reload} />
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="reviews" className="space-y-3">
          {shownReviews.length === 0 ? (
            <Empty
              text={
                allReviews.length === 0
                  ? "No reviews yet. Students can review a course when they finish it."
                  : "Nothing matches."
              }
            />
          ) : (
            shownReviews.map((r) => (
              <Card key={r.courseId + r.participantId}>
                <CardContent
                  role="article"
                  className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-start"
                >
                  <div className="min-w-0 space-y-1.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#14265B]">{r.name}</span>
                      <Stars value={r.rating} />
                      {r.hidden && <Badge variant="neutral">Hidden</Badge>}
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {r.courseTitle} · {formatDate(r.date)}
                    </p>
                    {r.comment && <p className="whitespace-pre-line break-words">{r.comment}</p>}
                  </div>
                  {canHideReviews && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy === r.courseId + r.participantId}
                      onClick={() => void toggleReview(r)}
                    >
                      {r.hidden ? "Show to students" : "Hide from students"}
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
