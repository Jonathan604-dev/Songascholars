"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { StarPicker, Stars } from "@/features/community/Stars";
import { useUserId } from "@/features/community/useMyCommunity";
import { countLabel } from "@/features/student/learner-data";
import { communityApi } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** What learners who finished the course say. Shows nothing while there are no reviews. */
export function CourseReviewList({ courseId }: { courseId: string }) {
  const { t } = useLanguage();
  const userId = useUserId();
  const { data } = useLive(
    userId && `${userId}:${courseId}`,
    (fresh) => communityApi.courseReviews(courseId, userId!, fresh),
    ["community"]
  );
  if (!data?.total || data.average === null) return null;
  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wider text-[#14265B] dark:text-slate-100">
        {t("What learners say")}
      </h4>
      <p className="flex flex-wrap items-center gap-2 text-sm text-[#475569] dark:text-slate-300">
        <Stars value={data.average} />
        {data.average}{" "}{t("of 5 from")}{" "}{t(countLabel(data.total, "learner"))}
      </p>
      {data.items.map((r, i) => (
        <div
          key={i}
          className="space-y-1 rounded-[10px] border border-[#E5E7EB] p-3 text-sm dark:border-slate-800"
        >
          <p className="flex flex-wrap items-center gap-2 font-semibold text-[#14265B] dark:text-slate-100">
            {r.name} <Stars value={r.rating} />
          </p>
          <p className="whitespace-pre-line break-words text-[#475569] dark:text-slate-300">
            {r.comment}
          </p>
        </div>
      ))}
    </div>
  );
}

export function ReviewCourseButton({
  courseId,
  courseName,
  given,
  onSaved,
}: {
  courseId: string;
  courseName: string;
  given?: { rating: number; comment: string };
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  const [rating, setRating] = React.useState(0);
  const [comment, setComment] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return void toast.error(t("Choose the stars first."));
    setSaving(true);
    try {
      await communityApi.saveReview(courseId, { rating, comment: comment.trim() });
      await onSaved();
      toast.success(t("Thank you for your review."));
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SecondaryButton
        type="button"
        size="sm"
        onClick={() => {
          setRating(given?.rating ?? 0);
          setComment(given?.comment ?? "");
          setOpen(true);
        }}
      >
        <Star className="h-3.5 w-3.5 text-[#EF863E]" />
        <span>{given ? t("My review") : t("Review")}</span>
      </SecondaryButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("How was this course?")}</DialogTitle>
            <DialogDescription>{courseName}</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <StarPicker label={t("Your stars")} value={rating} onChange={setRating} />
            <FormField id="cr-text" label={t("Tell others about it (optional)")}>
              <Textarea
                id="cr-text"
                rows={4}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </FormField>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {t("Other learners see your first name, your stars and your words.")}
            </p>
            <div className="flex justify-end">
              <PrimaryButton type="submit" size="sm" loading={saving}>
                {t("Send")}
              </PrimaryButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
