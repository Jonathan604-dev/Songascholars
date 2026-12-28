"use client";

import * as React from "react";
import { ChevronDown, Send } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/features/student/useDraft";
import { TicketMessages } from "@/features/support/TicketMessages";
import { supportApi, type SupportStatus, type SupportTicket } from "@/lib/api/support-api";
import { formatDate } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const STATUS_WORDS: Record<SupportStatus, string> = {
  new: "Waiting for an answer",
  in_progress: "We are working on it",
  replied: "Answered",
  closed: "Solved",
};

function Request({
  ticket,
  open,
  onToggle,
  onChanged,
}: {
  ticket: SupportTicket;
  open: boolean;
  onToggle: () => void;
  onChanged: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const draft = useDraft<string>(`support:${ticket.id}`);
  const [text, setText] = React.useState(() => draft.read() ?? "");
  const [busy, setBusy] = React.useState<"send" | "close" | null>(null);
  const answered = ticket.replies.some((r) => !r.fromLearner);

  const run = async (kind: "send" | "close", work: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    try {
      await work();
      if (kind === "send") {
        setText("");
        draft.write(null);
      }
      await onChanged();
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start justify-between gap-3 p-4 text-left"
      >
        <span className="min-w-0 space-y-1.5">
          <span className="block break-words text-sm font-bold text-[#14265B]">{ticket.subject}</span>
          <span className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <StatusBadge
              status={ticket.status}
              labelOverride={t(STATUS_WORDS[ticket.status])}
              className="normal-case"
            />
            {t("Sent")}{" "}{formatDate(ticket.createdAt)}
          </span>
        </span>
        <ChevronDown
          className={`mt-1 h-4 w-4 shrink-0 text-[#64748B] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <CardContent className="space-y-4 border-t border-[#E5E7EB] pt-4">
          <TicketMessages ticket={ticket} side="learner" learnerName={t("You")} />
          {answered ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) {
                  void run("send", () => supportApi.write(ticket.id, text.trim()), "Sent.");
                }
              }}
              className="space-y-2"
            >
              <Textarea
                rows={2}
                value={text}
                maxLength={4000}
                onChange={(e) => {
                  setText(e.target.value);
                  draft.write(e.target.value || null);
                }}
                aria-label={t("Write back")}
                placeholder={
                  ticket.status === "closed"
                    ? t("Still a problem? Write to us again...")
                    : t("Write back...")
                }
              />
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  type="submit"
                  size="sm"
                  loading={busy === "send"}
                  disabled={!text.trim() || busy !== null}
                >
                  <Send className="h-4 w-4" />
                  <span>{t("Send")}</span>
                </PrimaryButton>
              </div>
            </form>
          ) : (
            ticket.status !== "closed" && (
              <p className="text-sm text-[#64748B]">
                {t("The Songa team has your message. The answer will show here.")}
              </p>
            )
          )}
          {ticket.status !== "closed" && (
            <SecondaryButton
              type="button"
              size="sm"
              loading={busy === "close"}
              disabled={busy !== null}
              onClick={() =>
                void run("close", () => supportApi.close(ticket.id), "Good! We closed this request.")
              }
            >
              {t("My problem is solved")}
            </SecondaryButton>
          )}
        </CardContent>
      )}
    </Card>
  );
}

export function MyRequests({
  tickets,
  openId,
  onOpen,
  onChanged,
}: {
  tickets: SupportTicket[];
  openId: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  return (
    <ul className="space-y-3">
      {tickets.map((t) => (
        <li key={t.id}>
          <Request
            ticket={t}
            open={t.id === openId}
            onToggle={() => onOpen(t.id === openId ? null : t.id)}
            onChanged={onChanged}
          />
        </li>
      ))}
    </ul>
  );
}
