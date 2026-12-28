"use client";

import * as React from "react";
import { Target } from "lucide-react";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState } from "@/components/shared/States";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { StreakAndBadges } from "@/features/student/StreakAndBadges";
import { useStudyTools } from "@/features/student/useStudyTools";
import { useMyCommunity } from "@/features/community/useMyCommunity";
import type { SkillKey, SkillMark } from "@/lib/api/community-api";
import { formatDate, formatPersonName } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const SKILLS: Array<{ key: SkillKey; label: string }> = [
  { key: "communication", label: "Speaking and listening" },
  { key: "leadership", label: "Leading" },
  { key: "teamwork", label: "Working together" },
  { key: "technicalOrPreparation", label: "Being prepared" },
];
const muted = "text-sm text-[#64748B] dark:text-slate-400";
const strong = "font-bold text-[#14265B] dark:text-slate-100";

/** Marks come newest first. The first one of a course is shown big, the others as history. */
function CourseSkills({ marks }: { marks: SkillMark[] }) {
  const { t } = useLanguage();
  const [latest, previous] = marks;
  if (!latest) return null;
  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div>
          <h2 className={`font-serif text-lg ${strong}`}>{latest.courseTitle}</h2>
          <p className={muted}>
            {formatDate(latest.date)}
            {latest.teacher && ` · ${formatPersonName(latest.teacher)}`}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {SKILLS.map(({ key, label }) => {
            const now = latest.scores[key];
            if (now === undefined) return null;
            const change = now - (previous?.scores[key] ?? now);
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#14265B] dark:text-slate-100">{t(label)}</span>
                  <span className={strong}>{now}{" "}{t("of 5")}</span>
                </div>
                <Progress value={now * 20} aria-label={t("{0}: {1} of 5", label, now)} />
                {previous && (
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    {change > 0
                      ? t("{0} more than last time", change)
                      : change < 0
                        ? t("{0} less than last time", -change)
                        : t("Same as last time")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {latest.notes && (
          <div className="border-l-2 border-[#EF863E] pl-3">
            <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
              {t("Your teacher says")}
            </p>
            <p className="whitespace-pre-line break-words text-sm text-[#334155] dark:text-slate-200">
              {latest.notes}
            </p>
          </div>
        )}
        {previous && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-[#C26227] dark:text-[#EF863E]">
              {t("Before (")}{marks.length - 1})
            </summary>
            <ul className="mt-3 space-y-3">
              {marks.slice(1).map((m) => (
                <li key={m.id} className="space-y-1 text-sm">
                  <p className={strong}>{formatDate(m.date)}</p>
                  <p className="text-[#475569] dark:text-slate-300">
                    {SKILLS.filter((s) => m.scores[s.key] !== undefined)
                      .map((s) => `${s.label}: ${m.scores[s.key]} of 5`)
                      .join(" · ")}
                  </p>
                  {m.notes && <p className={`whitespace-pre-line break-words ${muted}`}>{m.notes}</p>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

export default function ApplicantSkillsPage() {
  const { t } = useLanguage();
  const { data, error, reload } = useMyCommunity();
  const studyTools = useStudyTools();
  const byCourse = new Map<string, SkillMark[]>();
  for (const mark of data?.skills ?? []) {
    byCourse.set(mark.cohortId, [...(byCourse.get(mark.cohortId) ?? []), mark]);
  }
  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("My Skills")}>
        {studyTools.data && (
          <div className="mb-6">
            <StreakAndBadges tools={studyTools.data} />
          </div>
        )}
        {!data ? (
          error ? (
            <ErrorState
              title={t("Could not load your skills")}
              message={t(error)}
              onRetry={() => void reload()}
            />
          ) : (
            <div className="space-y-4">
              <Skeleton className="h-5 w-72" />
              <Skeleton className="h-56 w-full rounded-xl" />
              <Skeleton className="h-56 w-full rounded-xl" />
            </div>
          )
        ) : byCourse.size === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-14 text-center">
              <Target className="mb-3 h-10 w-10 text-[#94A3B8]" />
              <h2 className={`font-serif text-lg ${strong}`}>{t("No skill marks yet")}</h2>
              <p className={`mt-1 max-w-md ${muted}`}>
                {t("When your teacher marks how you speak, lead and work with others, you will see it here.")}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <p className={muted}>{t("How your teachers see your skills, from 1 to 5.")}</p>
            {[...byCourse].map(([cohortId, marks]) => (
              <CourseSkills key={cohortId} marks={marks} />
            ))}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
