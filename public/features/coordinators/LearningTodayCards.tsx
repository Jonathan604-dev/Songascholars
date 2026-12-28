"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LifeBuoy,
  ListChecks,
  Users,
  type LucideIcon,
} from "lucide-react";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Skeleton } from "@/components/ui/skeleton";
import { studentProgressApi, type StaffDashboard } from "@/lib/api/student-progress-api";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
  subscribeLiveNotifications,
  subscribeStaffActivity,
} from "@/lib/realtime/socket-client";
import { runSoon } from "@/lib/utils/run-soon";

/** Groups changes that arrive together into one request. */
const SETTLE_MS = 1_000;
/** Catches changes that only time causes, such as a class that starts. */
const CHECK_EVERY_MS = 60_000;

function useStaffDashboard() {
  const [data, setData] = React.useState<StaffDashboard | null>(null);
  const [failed, setFailed] = React.useState(false);
  const latest = React.useRef(0);

  const load = React.useCallback(async () => {
    const request = ++latest.current;
    try {
      const result = await studentProgressApi.getDashboard();
      if (request !== latest.current) return;
      setData(result);
      setFailed(false);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, []);

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        void load();
      }, SETTLE_MS);
    };
    const whenVisible = () => {
      if (document.visibilityState === "visible") soon();
    };
    const cancelFirst = runSoon(() => void load());
    const socket = connectRealtimeSocket();
    socket.on("connect", soon);
    const stop = [
      subscribeStaffActivity(soon),
      subscribeCacheInvalidation(soon),
      subscribeLiveNotifications(soon),
    ];
    const interval = setInterval(whenVisible, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      latest.current += 1;
      cancelFirst();
      if (timer) clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", whenVisible);
      socket.off("connect", soon);
      stop.forEach((unsubscribe) => unsubscribe());
    };
  }, [load]);

  return { data, failed, load };
}

interface CardInfo {
  label: string;
  value: number;
  note: string;
  href: string;
  icon: LucideIcon;
  /** Someone on the team needs to do something when this is above zero. */
  needsAction?: boolean;
}

function cardsFor(d: StaffDashboard, base: string): CardInfo[] {
  const cards: CardInfo[] = [
    {
      label: "Active students",
      value: d.activeStudents,
      note: `${d.lessonsToday} ${d.lessonsToday === 1 ? "lesson" : "lessons"} finished today`,
      href: `${base}/participants`,
      icon: Users,
    },
    {
      label: "Falling behind",
      value: d.fallingBehind,
      note: d.needHelpFirst > 0 ? `${d.needHelpFirst} need help first` : "No urgent cases",
      href: `${base}/falling-behind`,
      icon: ListChecks,
      needsAction: true,
    },
    {
      label: "Work to mark",
      value: d.assignmentsToMark + d.quizzesToMark,
      note: `Assignments: ${d.assignmentsToMark}, quizzes: ${d.quizzesToMark}`,
      href: `${base}/assessments?tab=${
        d.assignmentsToMark === 0 && d.quizzesToMark > 0 ? "quiz_attempts" : "submissions"
      }`,
      icon: ClipboardCheck,
      needsAction: true,
    },
    {
      label: "Upcoming classes",
      value: d.classesNext7Days,
      note: `Next 7 days, ${d.classesToday} today`,
      href: `${base}/sessions`,
      icon: CalendarDays,
    },
    {
      label: "Courses completed",
      value: d.completions,
      note: "All time",
      href: `${base}/participants`,
      icon: GraduationCap,
    },
    {
      label: "Certificates to approve",
      value: d.certificatesToApprove,
      note: d.certificatesToApprove > 0 ? "Waiting for you" : "Nothing waiting",
      href: `${base}/certificates`,
      icon: Award,
      needsAction: true,
    },
  ];
  if (d.chatsToCheck !== null) {
    cards.push({
      label: "AI chats to check",
      value: d.chatsToCheck,
      note: d.chatsToCheck > 0 ? "A student may need help" : "Nothing to check",
      href: `${base}/ai-practice`,
      icon: LifeBuoy,
      needsAction: true,
    });
  }
  return cards;
}

/** Learning numbers at the top of the staff home page. They update by themselves. */
export function LearningTodayCards({ portalBase }: { portalBase: string }) {
  const { data, failed, load } = useStaffDashboard();

  return (
    <section aria-labelledby="learning-today" className="space-y-3">
      <h2
        id="learning-today"
        className="flex items-center gap-2 font-serif text-lg font-bold text-[#14265B] dark:text-slate-100"
      >
        <BookOpen className="h-5 w-5 text-[#EF863E]" />
        Learning today
      </h2>
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-[#B91C1C]">
          {data
            ? "These numbers may be out of date. We could not reach the server."
            : "We could not load these numbers."}
          <SecondaryButton type="button" size="sm" onClick={() => void load()}>
            Try again
          </SecondaryButton>
        </div>
      )}
      {!data ? (
        !failed && (
          <div aria-busy="true" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        )
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {cardsFor(data, portalBase).map((card) => {
            const urgent = card.needsAction && card.value > 0;
            const Icon = card.icon;
            return (
              <li key={card.label}>
                <Link
                  href={card.href}
                  className={`flex h-full items-start justify-between gap-3 rounded-xl border bg-white p-4 shadow-sm transition-colors hover:border-[#EF863E] focus-visible:outline-2 focus-visible:outline-[#EF863E] dark:bg-slate-900 ${
                    urgent ? "border-[#EF863E]" : "border-[#E5E7EB] dark:border-slate-700"
                  }`}
                >
                  <span className="min-w-0 space-y-1">
                    <span className="block text-xs font-semibold text-[#475569] dark:text-slate-300">
                      {card.label}
                    </span>
                    <span className="block font-serif text-2xl font-bold tabular-nums text-[#14265B] dark:text-white">
                      {card.value}
                    </span>
                    <span className="block text-xs text-[#64748B] dark:text-slate-400">
                      {card.note}
                    </span>
                  </span>
                  <span
                    className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white sm:flex ${
                      urgent ? "bg-[#C26227]" : "bg-[#14265B]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
