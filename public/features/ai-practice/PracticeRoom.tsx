"use client";

import * as React from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AiChat, AiMessages, AiNotice, SupportNotice } from "@/features/ai-practice/AiChat";
import { useDraft } from "@/features/student/useDraft";
import {
  aiPracticeApi,
  type AiConversation,
  type PracticeFeedback,
} from "@/lib/api/ai-practice-api";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { runSoon } from "@/lib/utils/run-soon";
import { useLanguage } from "@/lib/i18n/useLanguage";

const RESULT = {
  met: { label: "Done well", variant: "success" },
  partly: { label: "Partly", variant: "warning" },
  not_yet: { label: "Not yet", variant: "neutral" },
} as const;

const MIN_MESSAGES = 2;

export const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Please try again.";

const countSent = (c: AiConversation) => c.messages.filter((m) => m.role === "student").length;

/** One sentence that tells the student what they can do now. */
function nextStep(conversation: AiConversation): string {
  const { practice } = conversation;
  const sent = countSent(conversation);
  const ready = sent >= MIN_MESSAGES;
  if (practice?.limitReached === "month") {
    return "Your program has used all AI messages for this month. You can continue next month.";
  }
  if (practice?.limitReached === "day") {
    return ready
      ? "You have used all your messages for today. You can still finish and get feedback now."
      : "You have used all your messages for today. You can continue tomorrow.";
  }
  if (practice?.chatLeft === 0) return "This practice is long enough. Finish it to get your feedback.";
  if (!ready) return `Send at least ${MIN_MESSAGES} messages, then finish to get feedback.`;
  return "Finish when you are ready for feedback.";
}

export function PracticeRoom({
  id,
  onBack,
  onOpen,
}: {
  id: string;
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [conversation, setConversation] = React.useState<AiConversation | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [finishing, setFinishing] = React.useState(false);
  const [restarting, setRestarting] = React.useState(false);
  const draft = useDraft<string>(`practice:${id}`);
  const feedbackRef = React.useRef<HTMLDivElement>(null);
  // While this page itself is sending, its own live update must not add the message twice.
  const busy = React.useRef(false);

  const load = React.useCallback(async () => {
    const fresh = await aiPracticeApi.getConversation(id);
    setConversation(fresh);
    setError(null);
    return fresh;
  }, [id]);

  React.useEffect(() => {
    const cancelFirst = runSoon(() => void load().catch((err) => setError(errorText(err))));
    const stop = subscribeCacheInvalidation((event) => {
      if (event.entity === "practice" && !busy.current) load().catch(() => undefined);
    });
    return () => {
      cancelFirst();
      stop();
    };
  }, [load]);

  const back = (
    <SecondaryButton type="button" size="sm" onClick={onBack}>
      <ArrowLeft className="h-4 w-4" />
      <span>{t("All practices")}</span>
    </SecondaryButton>
  );

  if (!conversation) {
    return (
      <div className="max-w-3xl space-y-4">
        {back}
        {error ? (
          <ErrorState
            title={t("Could not open this practice")}
            message={t(error)}
            onRetry={() => {
              setError(null);
              load().catch((err) => setError(errorText(err)));
            }}
          />
        ) : (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        )}
      </div>
    );
  }

  const { practice } = conversation;
  const sent = countSent(conversation);
  const finished = conversation.status === "finished";
  const canContinue = practice?.canContinue ?? !finished;
  const canWrite = practice?.messagesLeft !== 0 && practice?.chatLeft !== 0;

  const send = async (text: string) => {
    busy.current = true;
    try {
      const res = await aiPracticeApi.send(id, text);
      setConversation((prev) =>
        prev
          ? {
              ...prev,
              concern: prev.concern || res.concern,
              messages: [
                ...prev.messages,
                { role: "student", content: text },
                { role: "ai", content: res.reply },
              ],
            }
          : prev
      );
      // The answer is on the screen; this only brings the newest limits.
      void load().catch(() => undefined);
      return true;
    } catch (err) {
      // The connection can break after the server saved the message. Then it must not be sent twice.
      const fresh = await load().catch(() => null);
      if (fresh && countSent(fresh) > sent) return true;
      toast.error(errorText(err));
      return false;
    } finally {
      busy.current = false;
    }
  };

  const finish = async () => {
    setFinishing(true);
    busy.current = true;
    try {
      const { feedback } = await aiPracticeApi.finish(id);
      setConversation((prev) => (prev ? { ...prev, status: "finished", feedback } : prev));
      draft.write(null);
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView?.({ block: "center" }));
    } catch (err) {
      const fresh = await load().catch(() => null);
      if (fresh?.status !== "finished") toast.error(errorText(err));
    } finally {
      busy.current = false;
      setFinishing(false);
    }
  };

  const again = async (scenarioId: string) => {
    setRestarting(true);
    try {
      onOpen((await aiPracticeApi.start(scenarioId)).id);
    } catch (err) {
      toast.error(errorText(err));
      setRestarting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      {back}
      <div className="space-y-2">
        <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
          {conversation.title}
        </h2>
        {practice?.situation && (
          <p className="text-sm text-[#475569] dark:text-slate-300">{practice.situation}</p>
        )}
        {!finished && practice && practice.criteria.length > 0 && (
          <div className="text-sm text-[#475569] dark:text-slate-300">
            <p className="font-semibold text-[#14265B] dark:text-slate-100">{t("Try to do this:")}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {practice.criteria.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {conversation.concern && <SupportNotice />}
      {conversation.feedback && (
        <div ref={feedbackRef}>
          <Feedback feedback={conversation.feedback}>
            {practice?.scenarioId && (
              <PrimaryButton
                type="button"
                size="sm"
                loading={restarting}
                onClick={() => void again(practice.scenarioId!)}
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t("Practise again")}</span>
              </PrimaryButton>
            )}
          </Feedback>
        </div>
      )}
      <Card>
        <CardContent className="space-y-4 p-5">
          {finished || !canContinue ? (
            <>
              <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                {t("Your conversation")}
              </h3>
              <AiMessages messages={conversation.messages} aiName={t("AI partner")} />
              {!finished && (
                <p className="border-t border-[#E5E7EB] pt-4 text-sm text-[#64748B] dark:border-slate-700 dark:text-slate-400">
                  {t("This practice is closed now, so you can read it but not continue it.")}
                </p>
              )}
            </>
          ) : (
            <>
              <AiChat
                messages={conversation.messages}
                aiName={t("AI partner")}
                placeholder={t("Write what you would say")}
                onSend={send}
                disabled={finishing || !canWrite}
                draft={draft}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4 dark:border-slate-700">
                <div className="text-xs text-[#64748B] dark:text-slate-400" aria-live="polite">
                  <p>{finishing ? t("The AI is reading your conversation...") : t(nextStep(conversation))}</p>
                  {canWrite && practice && (
                    <p>
                      {t("You can send")}{" "}{Math.min(practice.messagesLeft, practice.chatLeft)}{" "}{t("more")}{" "}
                      {Math.min(practice.messagesLeft, practice.chatLeft) === 1
                        ? t("message")
                        : t("messages")}{" "}
                      {t("here today.")}
                    </p>
                  )}
                </div>
                <SecondaryButton
                  type="button"
                  size="sm"
                  loading={finishing}
                  disabled={sent < MIN_MESSAGES || finishing || practice?.limitReached === "month"}
                  onClick={() => void finish()}
                >
                  {t("Finish and get feedback")}
                </SecondaryButton>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      <AiNotice />
    </div>
  );
}

function Feedback({
  feedback,
  children,
}: {
  feedback: PracticeFeedback;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
          {t("Your feedback")}
        </h3>
        <p className="text-sm text-[#475569] dark:text-slate-300">{feedback.summary}</p>
        <ul className="space-y-3">
          {feedback.criteria.map((c, i) => (
            <li key={i} className="space-y-1 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-[#14265B] dark:text-slate-100">
                {c.criterion}
                <Badge variant={RESULT[c.result].variant}>{t(RESULT[c.result].label)}</Badge>
              </p>
              <p className="text-[#475569] dark:text-slate-300">{c.comment}</p>
            </li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { title: "What went well", items: feedback.strengths },
            { title: "Try next time", items: feedback.nextSteps },
          ]
            .filter((list) => list.items.length > 0)
            .map((list) => (
              <div key={list.title}>
                <h4 className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                  {t(list.title)}
                </h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[#475569] dark:text-slate-300">
                  {list.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
