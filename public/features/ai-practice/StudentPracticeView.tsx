"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, MessageSquare, MessagesSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AiNotice } from "@/features/ai-practice/AiChat";
import { errorText, PracticeRoom } from "@/features/ai-practice/PracticeRoom";
import { aiPracticeApi, type MyAi, type PastPractice } from "@/lib/api/ai-practice-api";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import { runSoon } from "@/lib/utils/run-soon";
import { useLanguage } from "@/lib/i18n/useLanguage";

const PAGE = "/applicant/practice";
const FIRST_PAST = 5;

const CLOSED: Record<
  NonNullable<MyAi["reason"]>,
  { title: string; text: string; link?: { href: string; label: string } }
> = {
  no_course: {
    title: "Join a course first",
    text: "Practice opens when you are in a course.",
    link: { href: "/applicant/courses", label: "Browse Courses" },
  },
  not_open: {
    title: "Practice is not open yet",
    text: "Your program has not opened practice yet. It will show here when it is ready.",
    link: { href: "/applicant/my-courses", label: "Go to My Courses" },
  },
  no_birth_date: {
    title: "We need your date of birth",
    text: "Practice depends on your age, and your account has no date of birth. Please ask the Songa team to add it.",
    link: { href: "/applicant/support", label: "Contact the Songa team" },
  },
  under_18: {
    title: "Practice is for learners aged 18 and over",
    text: "In your program, practice with the AI is not open for learners under 18.",
    link: { href: "/applicant/my-courses", label: "Go to My Courses" },
  },
};

export function PracticeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-20 w-full rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}

/** Shows what this browser saved last time at once, then the newest data. */
function useMyPractice() {
  const userId = getActiveDemoUser(useDemoStore())?.id;
  const [mine, setMine] = React.useState<MyAi | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setMine(await aiPracticeApi.getMine(userId));
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }, [userId]);

  React.useEffect(() => {
    let active = true;
    if (userId) {
      void aiPracticeApi.getSavedMine(userId).then((saved) => {
        if (active && saved) setMine((current) => current ?? saved);
      });
    }
    const cancelFirst = runSoon(() => void load());
    const stop = subscribeCacheInvalidation((event) => {
      if (event.entity === "practice" || event.entity === "learning") void load();
    });
    return () => {
      active = false;
      cancelFirst();
      stop();
    };
  }, [load, userId]);
  return { mine, error, load };
}

export function StudentPracticeView() {
  const router = useRouter();
  const chatId = useSearchParams().get("chat");
  const open = (id: string) => router.push(`${PAGE}?chat=${encodeURIComponent(id)}`);
  return chatId ? (
    <PracticeRoom key={chatId} id={chatId} onBack={() => router.push(PAGE)} onOpen={open} />
  ) : (
    <PracticeList onOpen={open} />
  );
}

function PracticeList({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useLanguage();
  const { mine, error, load } = useMyPractice();
  const [startingId, setStartingId] = React.useState<string | null>(null);

  if (!mine) {
    return error ? (
      <ErrorState
        title={t("Could not load your practice")}
        message={t(error)}
        onRetry={() => void load()}
      />
    ) : (
      <PracticeSkeleton />
    );
  }

  const start = async (scenarioId: string) => {
    setStartingId(scenarioId);
    try {
      onOpen((await aiPracticeApi.start(scenarioId)).id);
    } catch (err) {
      toast.error(errorText(err));
      setStartingId(null);
      void load();
    }
  };

  const closed = mine.reason ? CLOSED[mine.reason] : null;
  const messagesLeft = mine.programs.reduce((sum, p) => sum + p.messagesLeft, 0);
  const kpiCards = [
    ...(mine.available
      ? [{ label: "Practices for you", value: mine.scenarios.length, icon: MessagesSquare }]
      : []),
    { label: "Finished", value: mine.totals.finished, icon: CheckCircle2 },
    { label: "Not finished", value: mine.totals.unfinished, icon: Clock },
    ...(mine.available
      ? [{ label: "Messages left today", value: messagesLeft, icon: Send }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {closed && (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            <MessageSquare className="mb-3 h-10 w-10 text-[#94A3B8]" />
            <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
              {t(closed.title)}
            </h2>
            <p className="mb-4 mt-1 max-w-md text-sm text-[#64748B] dark:text-slate-400">
              {t(closed.text)}
            </p>
            {closed.link && (
              <PrimaryButton size="sm" asChild>
                <Link href={closed.link.href}>{t(closed.link.label)}</Link>
              </PrimaryButton>
            )}
          </CardContent>
        </Card>
      )}

      {(mine.available || mine.history.length > 0) && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {kpiCards.map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                    {t(label)}
                  </span>
                  <Icon className="h-4 w-4 shrink-0 text-[#EF863E]" />
                </div>
                <p className="text-2xl font-bold text-[#14265B] dark:text-slate-100">{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {mine.available && (
        <>
          <div className="max-w-2xl space-y-2">
            <p className="text-sm text-[#475569] dark:text-slate-300">
              {t("Practise a real conversation with an AI partner. When you finish, you get feedback. It does not affect any grade.")}
            </p>
            <AiNotice />
          </div>
          {mine.scenarios.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-[#64748B] dark:text-slate-400">
                {t("There is nothing to practise yet. New practices will show here.")}
              </CardContent>
            </Card>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {mine.scenarios.map((s) => (
                <li key={s.id}>
                  <ScenarioCard
                    scenario={s}
                    program={mine.programs.find((p) => p.id === s.programId)}
                    showProgram={mine.programs.length > 1}
                    past={mine.history.filter((h) => h.scenarioId === s.id)}
                    starting={startingId === s.id}
                    busy={startingId !== null}
                    onStart={() => void start(s.id)}
                    onOpen={onOpen}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <PastPractices history={mine.history} onOpen={onOpen} />
    </div>
  );
}

function ScenarioCard({
  scenario,
  program,
  showProgram,
  past,
  starting,
  busy,
  onStart,
  onOpen,
}: {
  scenario: MyAi["scenarios"][number];
  program: MyAi["programs"][number] | undefined;
  showProgram: boolean;
  past: PastPractice[];
  starting: boolean;
  busy: boolean;
  onStart: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useLanguage();
  const unfinished = past.find((p) => p.canContinue);
  const last = past.find((p) => p.status === "finished");
  const StartButton = unfinished ? SecondaryButton : PrimaryButton;
  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
            {scenario.title}
          </h2>
          {showProgram && program && <Badge variant="neutral">{program.name}</Badge>}
        </div>
        <p className="text-sm text-[#475569] dark:text-slate-300">{scenario.situation}</p>
        <div className="flex-1 text-xs text-[#64748B] dark:text-slate-400">
          <p className="font-semibold">{t("You practise:")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {scenario.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        {last && last.skills > 0 && (
          <p className="text-xs font-semibold text-[#14265B] dark:text-slate-200">
            {t("Last time:")}{" "}{last.skillsDone}{" "}{t("of")}{" "}{last.skills}{" "}{t("skills done well")}
          </p>
        )}
        {program?.limitReached && (
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {program.limitReached === "month"
              ? t("Your program has used all AI messages for this month. Please come back next month.")
              : t("You have used all your messages for today. Please come back tomorrow.")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {unfinished && (
            <PrimaryButton type="button" size="sm" onClick={() => onOpen(unfinished.id)}>
              <MessageSquare className="h-4 w-4" />
              <span>{t("Continue")}</span>
            </PrimaryButton>
          )}
          <StartButton
            type="button"
            size="sm"
            loading={starting}
            disabled={busy || !program?.messagesLeft}
            onClick={onStart}
          >
            {unfinished ? t("Start a new one") : last ? t("Practise again") : t("Start")}
          </StartButton>
        </div>
      </CardContent>
    </Card>
  );
}

function PastPractices({
  history,
  onOpen,
}: {
  history: PastPractice[];
  onOpen: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [showAll, setShowAll] = React.useState(false);
  if (history.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
        {t("Your past practice")}
      </h2>
      <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
        {(showAll ? history : history.slice(0, FIRST_PAST)).map((h) => (
          <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14265B] dark:text-slate-100">{h.title}</p>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {formatDate(h.updatedAt)},{" "}
                {h.status === "finished"
                  ? t("{0} of {1} skills done well", h.skillsDone, h.skills)
                  : t("not finished")}
              </p>
            </div>
            <SecondaryButton type="button" size="sm" onClick={() => onOpen(h.id)}>
              {h.status === "finished" ? t("See feedback") : h.canContinue ? t("Continue") : t("Read")}
            </SecondaryButton>
          </li>
        ))}
      </ul>
      {history.length > FIRST_PAST && (
        <SecondaryButton type="button" size="sm" onClick={() => setShowAll((v) => !v)}>
          {showAll ? t("Show less") : t("Show all ({0})", history.length)}
        </SecondaryButton>
      )}
    </section>
  );
}
