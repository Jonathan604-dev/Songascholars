"use client";

import * as React from "react";
import { CheckCircle2, Minus, Plus, Target } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { studentProgressApi, type WeeklyGoal } from "@/lib/api/student-progress-api";
import { subscribeCacheInvalidation } from "@/lib/realtime/socket-client";
import { useLanguage } from "@/lib/i18n/useLanguage";

const MIN = 1;
const MAX = 20;

/** Stays hidden if goals are not installed or cannot be loaded: the dashboard works without it. */
export function WeeklyGoalCard() {
  const { t } = useLanguage();
  const [goal, setGoal] = React.useState<WeeklyGoal | null>(null);
  const [draft, setDraft] = React.useState<number | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const load = () =>
      studentProgressApi
        .getGoal()
        .then((g) => {
          if (active) setGoal(g);
        })
        .catch(() => undefined);
    void load();
    const unsubscribe = subscribeCacheInvalidation((event) => {
      if (event.entity === "learning") void load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!goal?.available) return null;

  const target = goal.lessonsPerWeek;
  const editing = draft !== null || target === null;
  const value = draft ?? target ?? 3;
  const done = goal.completedThisWeek;
  const reached = target !== null && done >= target;

  const save = async () => {
    setSaving(true);
    try {
      setGoal(await studentProgressApi.setGoal(value));
      setDraft(null);
      toast.success(t("Weekly goal saved."));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("Could not save your goal."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-[#E5E7EB]">
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14265B] text-white">
          {reached ? <CheckCircle2 className="h-6 w-6" /> : <Target className="h-6 w-6" />}
        </span>
        <div className="min-w-[220px] flex-1 space-y-2">
          <h3 className="font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
            {target === null
              ? t("Set a weekly goal")
              : reached
                ? t("You reached your goal this week")
                : t("{0} of {1} lessons this week", done, target)}
          </h3>
          {target === null ? (
            <p className="text-sm text-[#64748B]">
              {t("Choose how many lessons you want to finish each week.")}
            </p>
          ) : (
            <>
              <Progress
                value={Math.min(100, (done / target) * 100)}
                aria-label={t("{0} of {1} lessons this week", done, target)}
              />
              <p className="text-xs text-[#64748B]">
                {reached
                  ? t("{0} finished, your goal is {1}.", done, target)
                  : t("{0} left before Sunday night.", target - done)}{" "}
                {t("Last week:")}{" "}{goal.completedLastWeek}.
              </p>
            </>
          )}
        </div>
        {editing ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t("Fewer lessons")}
              disabled={saving || value <= MIN}
              onClick={() => setDraft(value - 1)}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span
              aria-live="polite"
              className="min-w-[88px] text-center text-sm font-bold tabular-nums text-[#14265B] dark:text-slate-100"
            >
              {value} {value === 1 ? t("lesson") : t("lessons")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t("More lessons")}
              disabled={saving || value >= MAX}
              onClick={() => setDraft(value + 1)}
            >
              <Plus className="h-4 w-4" />
            </Button>
            <PrimaryButton type="button" size="sm" loading={saving} onClick={() => void save()}>
              {t("Save goal")}
            </PrimaryButton>
            {target !== null && (
              <SecondaryButton type="button" size="sm" onClick={() => setDraft(null)}>
                {t("Cancel")}
              </SecondaryButton>
            )}
          </div>
        ) : (
          <SecondaryButton type="button" size="sm" onClick={() => setDraft(target)}>
            {t("Change goal")}
          </SecondaryButton>
        )}
      </CardContent>
    </Card>
  );
}
