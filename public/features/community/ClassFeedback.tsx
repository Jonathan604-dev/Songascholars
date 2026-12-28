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
import { StarPicker } from "@/features/community/Stars";
import { communityApi, type MyClassFeedback } from "@/lib/api/community-api";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** Learner: say how a finished class was. The answer can be changed later. */
export function ClassFeedback({
  session,
  given,
  onSaved,
}: {
  session: { id: string; title: string };
  given?: MyClassFeedback;
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <SecondaryButton type="button" size="sm" onClick={() => setOpen(true)}>
        <Star className="h-4 w-4 text-[#EF863E]" />
        <span>{given ? t("Change my answer") : t("How was this class?")}</span>
      </SecondaryButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("How was this class?")}</DialogTitle>
            <DialogDescription>{session.title}</DialogDescription>
          </DialogHeader>
          <FeedbackForm
            sessionId={session.id}
            given={given}
            onDone={async () => {
              await onSaved();
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FeedbackForm({
  sessionId,
  given,
  onDone,
}: {
  sessionId: string;
  given?: MyClassFeedback;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [rating, setRating] = React.useState(given?.rating ?? 0);
  const [wentWell, setWentWell] = React.useState(given?.wentWell ?? "");
  const [couldImprove, setCouldImprove] = React.useState(given?.couldImprove ?? "");
  const [anonymous, setAnonymous] = React.useState(given?.anonymous ?? false);
  const [saving, setSaving] = React.useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return void toast.error(t("Choose the stars first."));
    setSaving(true);
    try {
      await communityApi.saveClassFeedback(sessionId, {
        rating,
        wentWell: wentWell.trim(),
        couldImprove: couldImprove.trim(),
        anonymous,
      });
      toast.success(t("Thank you. Your teacher can read it now."));
      await onDone();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <StarPicker label={t("Your stars")} value={rating} onChange={setRating} />
      <FormField id="cf-good" label={t("What was good? (optional)")}>
        <Textarea
          id="cf-good"
          rows={3}
          maxLength={2000}
          value={wentWell}
          onChange={(e) => setWentWell(e.target.value)}
        />
      </FormField>
      <FormField id="cf-better" label={t("What can be better? (optional)")}>
        <Textarea
          id="cf-better"
          rows={3}
          maxLength={2000}
          value={couldImprove}
          onChange={(e) => setCouldImprove(e.target.value)}
        />
      </FormField>
      <label className="flex items-center gap-2 text-sm text-[#334155] dark:text-slate-200">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(e) => setAnonymous(e.target.checked)}
          className="h-4 w-4 accent-[#14265B]"
        />
        {t("Do not show my name to the teacher")}
      </label>
      <div className="flex justify-end">
        <PrimaryButton type="submit" size="sm" loading={saving}>
          {t("Send")}
        </PrimaryButton>
      </div>
    </form>
  );
}
