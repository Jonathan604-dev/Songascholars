"use client";

import * as React from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/features/student/useDraft";
import { TicketMessages } from "@/features/support/TicketMessages";
import { supportApi } from "@/lib/api/support-api";
import { useLive } from "@/lib/realtime/useLive";

/** A learner's help request with every answer, and a box to answer inside the platform. */
export function StaffAnswer({
  ticketId,
  learnerName,
  onAnswered,
}: {
  ticketId: string;
  learnerName: string;
  onAnswered: () => void;
}) {
  const { data, error, reload } = useLive(ticketId, () => supportApi.getForStaff(ticketId), ["cms"]);
  const draft = useDraft<string>(`answer:${ticketId}`);
  const [text, setText] = React.useState(() => draft.read() ?? "");
  const [sending, setSending] = React.useState(false);

  if (!data) {
    return error ? (
      <ErrorState
        title="Could not load this request"
        message={error}
        onRetry={() => void reload(true)}
      />
    ) : (
      <Skeleton className="h-32 w-full rounded-[10px]" />
    );
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      await supportApi.answer(ticketId, text.trim());
      setText("");
      draft.write(null);
      await reload(true);
      onAnswered();
      toast.success("Answer sent. The learner sees it now.");
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="max-h-[40dvh] overflow-y-auto rounded-[10px] border border-[#E5E7EB] p-3">
        <TicketMessages ticket={data} side="team" learnerName={learnerName} />
      </div>
      {data.canAnswer ? (
        <form onSubmit={send} className="space-y-2">
          <Textarea
            rows={3}
            value={text}
            maxLength={4000}
            onChange={(e) => {
              setText(e.target.value);
              draft.write(e.target.value || null);
            }}
            aria-label="Your answer"
            placeholder="Write your answer to the learner..."
          />
          <PrimaryButton type="submit" size="sm" loading={sending} disabled={!text.trim()}>
            <Send className="h-4 w-4" />
            <span>Send answer</span>
          </PrimaryButton>
        </form>
      ) : (
        <p className="text-sm text-[#64748B]">
          This person has no active account any more. Please answer by email.
        </p>
      )}
    </div>
  );
}
