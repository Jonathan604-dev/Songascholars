"use client";

import { MessageSquare } from "lucide-react";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PostForm, QuestionThread } from "@/features/community/QuestionThread";
import { useUserId } from "@/features/community/useMyCommunity";
import { communityApi } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** Questions of the whole class under one lesson. */
export function LessonQuestions({ lessonId }: { lessonId: string }) {
  const { t } = useLanguage();
  const userId = useUserId();
  const { data, error, reload } = useLive(
    userId && `${userId}:${lessonId}`,
    (fresh) => communityApi.lessonQuestions(lessonId, userId!, fresh),
    ["community"]
  );
  if (data && !data.available) return null;
  return (
    <Card className="border border-[#E5E7EB] dark:border-slate-800">
      <CardContent className="space-y-4 p-5">
        <div>
          <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-[#14265B] dark:text-slate-100">
            <MessageSquare className="h-5 w-5 text-[#EF863E]" />
            {t("Questions about this lesson")}
          </h3>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {t("Your class and your teachers can read and answer. Do not write your phone number or address here.")}
          </p>
        </div>
        {!data ? (
          error ? (
            <div className="space-y-2 text-sm text-[#64748B]">
              <p>{t("Could not load the questions.")}{" "}{t(error)}</p>
              <SecondaryButton type="button" size="sm" onClick={() => void reload()}>
                {t("Try again")}
              </SecondaryButton>
            </div>
          ) : (
            <Skeleton className="h-24 w-full rounded-lg" />
          )
        ) : (
          <>
            <PostForm
              draftKey={`question:${lessonId}`}
              label={t("What do you not understand?")}
              button={t("Ask")}
              onSend={async (text) => {
                await communityApi.ask(lessonId, text);
                await reload();
              }}
            />
            {data.items.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                {t("No questions yet. You can ask the first one.")}
              </p>
            ) : (
              <ul className="space-y-4">
                {data.items.map((q) => (
                  <li
                    key={q.id}
                    className="border-t border-[#E5E7EB] pt-4 dark:border-slate-800"
                  >
                    <QuestionThread question={q} onChanged={reload} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
