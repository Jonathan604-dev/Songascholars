"use client";

import Link from "next/link";
import { Award, Flame, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { StudyTools } from "@/lib/api/study-tools-api";
import { cn } from "@/lib/utils/cn";
import { useLanguage } from "@/lib/i18n/useLanguage";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export function streakMessage({ current, learnedToday }: StudyTools["streak"]): string {
  if (current === 0) return "Finish a lesson, quiz or assignment today to start a streak.";
  return learnedToday
    ? "You learned today. Come back tomorrow to keep it going."
    : "Learn something today to keep it going.";
}

export function StreakAndBadges({ tools }: { tools: StudyTools }) {
  const { t } = useLanguage();
  const { streak, badges } = tools;
  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
              streak.current > 0
                ? "bg-[#EF863E] text-white"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800"
            )}
          >
            <Flame className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
              {t(days(streak.current))}{" "}{t("in a row")}
            </h2>
            <p className="text-sm text-[#64748B] dark:text-slate-400">{t(streakMessage(streak))}</p>
            {streak.longest > streak.current && (
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {t("Your longest:")}{" "}{t(days(streak.longest))}
              </p>
            )}
          </div>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-bold text-[#14265B] dark:text-slate-100">
            {t("Badges (")}{badges.filter((b) => b.earned).length}{" "}{t("of")}{" "}{badges.length})
          </h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {badges.map((b) => (
              <li
                key={b.key}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border p-3",
                  b.earned
                    ? "border-[#EF863E]"
                    : "border-slate-200 text-slate-500 dark:border-slate-700"
                )}
              >
                {b.earned ? (
                  <Award className="mt-0.5 h-5 w-5 shrink-0 text-[#EF863E]" aria-hidden="true" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-sm font-bold",
                      b.earned && "text-[#14265B] dark:text-slate-100"
                    )}
                  >
                    {t(b.title)}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    {t(b.how)}
                    {!b.earned && b.need > 1 && t(" ({0} of {1})", b.have, b.need)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

/** One line for the dashboard. The badges are on the skills page. */
export function StreakLine({ tools }: { tools: StudyTools }) {
  const { t } = useLanguage();
  const { streak, badges } = tools;
  return (
    <Link
      href="/applicant/skills"
      className="flex items-center gap-3 rounded-[14px] border border-[#E5E7EB] bg-white p-4 hover:border-[#EF863E] dark:border-slate-800 dark:bg-slate-900"
    >
      <Flame
        className={cn("h-6 w-6 shrink-0", streak.current > 0 ? "text-[#EF863E]" : "text-slate-400")}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#14265B] dark:text-slate-100">
          {t(days(streak.current))}{" "}{t("in a row")}
        </span>
        <span className="block text-xs text-[#64748B] dark:text-slate-400">
          {t(streakMessage(streak))}
        </span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-[#C26227] dark:text-[#EF863E]">
        {badges.filter((b) => b.earned).length}{" "}{t("of")}{" "}{badges.length}{" "}{t("badges")}
      </span>
    </Link>
  );
}
