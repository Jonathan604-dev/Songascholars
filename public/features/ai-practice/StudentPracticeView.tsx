"use client";

import * as React from "react";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AiChat, AiMessages, AiNotice, SupportNotice } from "@/features/ai-practice/AiChat";
import {
  aiPracticeApi,
  type AiConversation,
  type MyAi,
  type PracticeFeedback,
} from "@/lib/api/ai-practice-api";
import { formatDate } from "@/lib/utils/formatters";

const RESULT = {
  met: { label: "Done well", variant: "success" },
  partly: { label: "Partly", variant: "warning" },
  not_yet: { label: "Not yet", variant: "neutral" },
} as const;

const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Please try again.";

function PageSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}

export function StudentPracticeView() {
  const [mine, setMine] = React.useState<MyAi | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [startingId, setStartingId] = React.useState<string | null>(null);

  const load = React.useCallback(
    () =>
      aiPracticeApi
        .getMine()
        .then(setMine)
        .catch((err) => setError(errorText(err))),
    []
  );
  React.useEffect(() => {
    void load();
  }, [load]);

  if (openId) {
    return (
      <PracticeRoom
        key={openId}
        id={openId}
        onBack={() => {
          setOpenId(null);
          void load();
        }}
      />
    );
  }
  if (error) {
    return (
      <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
        {error}
      </p>
    );
  }
  if (!mine) return <PageSkeleton />;
  if (!mine.available || (mine.scenarios.length === 0 && mine.history.length === 0)) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-[#64748B]">
          {mine.available
            ? "There is nothing to practise yet. Please check again later."
            : "Practice is not available for you right now."}
        </CardContent>
      </Card>
    );
  }

  const start = async (scenarioId: string) => {
    setStartingId(scenarioId);
    try {
      setOpenId((await aiPracticeApi.start(scenarioId)).id);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setStartingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[#475569] dark:text-slate-300">
          Practise a real conversation with an AI partner. When you finish, you get feedback. Only
          you see it, and it does not affect any grade.
        </p>
        <AiNotice />
      </div>

      <ul className="grid gap-4 md:grid-cols-2">
        {mine.scenarios.map((s) => {
          const program = mine.programs.find((p) => p.id === s.programId);
          return (
            <li key={s.id}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-3 p-5">
                  <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
                    {s.title}
                  </h2>
                  <p className="flex-1 text-sm text-[#475569] dark:text-slate-300">{s.situation}</p>
                  <p className="text-xs text-[#64748B]">You practise: {s.criteria.join(", ")}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#64748B]">
                      {program?.messagesLeft ?? 0} messages left today
                    </span>
                    <PrimaryButton
                      type="button"
                      size="sm"
                      loading={startingId === s.id}
                      disabled={startingId !== null || !program?.messagesLeft}
                      onClick={() => void start(s.id)}
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Start</span>
                    </PrimaryButton>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      {mine.history.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
            Your past practice
          </h2>
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
            {mine.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                    {h.title}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {formatDate(h.updatedAt)}, {h.status === "finished" ? "finished" : "not finished"}
                  </p>
                </div>
                <SecondaryButton type="button" size="sm" onClick={() => setOpenId(h.id)}>
                  {h.status === "finished" ? "See feedback" : "Continue"}
                </SecondaryButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PracticeRoom({ id, onBack }: { id: string; onBack: () => void }) {
  const [conversation, setConversation] = React.useState<AiConversation | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [finishing, setFinishing] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    aiPracticeApi
      .getConversation(id)
      .then((res) => {
        if (active) setConversation(res);
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      });
    return () => {
      active = false;
    };
  }, [id]);

  const back = (
    <SecondaryButton type="button" size="sm" onClick={onBack}>
      <ArrowLeft className="h-4 w-4" />
      <span>Back</span>
    </SecondaryButton>
  );
  if (error) {
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
          {error}
        </p>
      </div>
    );
  }
  if (!conversation) return <PageSkeleton />;

  const send = async (text: string) => {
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
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    }
  };

  const finish = async () => {
    setFinishing(true);
    try {
      const { feedback } = await aiPracticeApi.finish(id);
      setConversation((prev) => (prev ? { ...prev, status: "finished", feedback } : prev));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setFinishing(false);
    }
  };

  const sent = conversation.messages.filter((m) => m.role === "student").length;

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {back}
        <h2 className="font-serif text-xl font-bold text-[#14265B] dark:text-slate-100">
          {conversation.title}
        </h2>
      </div>
      {conversation.concern && <SupportNotice />}
      {conversation.feedback && <Feedback feedback={conversation.feedback} />}
      <Card>
        <CardContent className="space-y-4 p-5">
          {conversation.status === "finished" ? (
            <AiMessages messages={conversation.messages} aiName="AI partner" />
          ) : (
            <>
              <AiChat
                messages={conversation.messages}
                aiName="AI partner"
                placeholder="Write what you would say"
                onSend={send}
                disabled={finishing}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4 dark:border-slate-700">
                <p className="text-xs text-[#64748B]">
                  {sent < 2
                    ? "Send at least 2 messages, then finish to get feedback."
                    : "Finish when you are ready for feedback."}
                </p>
                <SecondaryButton
                  type="button"
                  size="sm"
                  loading={finishing}
                  disabled={sent < 2 || finishing}
                  onClick={() => void finish()}
                >
                  Finish and get feedback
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

function Feedback({ feedback }: { feedback: PracticeFeedback }) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
          Your feedback
        </h3>
        <p className="text-sm text-[#475569] dark:text-slate-300">{feedback.summary}</p>
        <ul className="space-y-3">
          {feedback.criteria.map((c, i) => (
            <li key={i} className="space-y-1 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-[#14265B] dark:text-slate-100">
                {c.criterion}
                <Badge variant={RESULT[c.result].variant}>{RESULT[c.result].label}</Badge>
              </p>
              <p className="text-[#475569] dark:text-slate-300">{c.comment}</p>
            </li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { title: "What went well", items: feedback.strengths },
            { title: "Try next time", items: feedback.nextSteps },
          ].map((list) => (
            <div key={list.title}>
              <h4 className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
                {list.title}
              </h4>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[#475569] dark:text-slate-300">
                {list.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
