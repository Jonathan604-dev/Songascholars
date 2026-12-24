"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Stars } from "@/features/community/Stars";
import { useUserId } from "@/features/community/useMyCommunity";
import { countLabel } from "@/features/student/learner-data";
import { communityApi } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";

/** How many learners rated each class, by class id. */
export function useClassFeedbackTotals() {
  const userId = useUserId();
  const { data } = useLive(
    userId,
    (fresh) => communityApi.classFeedbackTotals(userId!, fresh),
    ["community"]
  );
  return React.useMemo(() => new Map((data?.items ?? []).map((i) => [i.sessionId, i])), [data]);
}

/** Staff: what learners said about one class. Shows nothing while nobody answered. */
export function ClassFeedbackButton({
  session,
  total,
}: {
  session: { id: string; title: string };
  total?: { answers: number; average: number };
}) {
  const [open, setOpen] = React.useState(false);
  if (!total) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Star className="h-4 w-4 text-[#EF863E]" />
        <span>
          Feedback {total.average} ({total.answers})
        </span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>What learners said: {session.title}</DialogTitle>
          </DialogHeader>
          <p className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
            <Stars value={total.average} />
            {total.average} of 5 from {countLabel(total.answers, "learner")}
          </p>
          <Answers sessionId={session.id} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Answers({ sessionId }: { sessionId: string }) {
  const userId = useUserId();
  const { data, error } = useLive(
    userId && `${userId}:${sessionId}`,
    (fresh) => communityApi.classFeedback(sessionId, userId!, fresh),
    ["community"]
  );
  if (error && !data) return <p className="text-sm text-[#B91C1C]">{error}</p>;
  if (!data) return <Skeleton className="h-24 w-full rounded-lg" />;
  return (
    <ul className="space-y-3">
      {data.items.map((a) => (
        <li key={a.id} className="space-y-1.5 rounded-lg border border-[#E5E7EB] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#14265B]">{a.name ?? "Name hidden"}</span>
            <Stars value={a.rating} />
          </div>
          {a.wentWell && (
            <p className="whitespace-pre-line break-words">
              <strong>Good:</strong> {a.wentWell}
            </p>
          )}
          {a.couldImprove && (
            <p className="whitespace-pre-line break-words">
              <strong>Can be better:</strong> {a.couldImprove}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
