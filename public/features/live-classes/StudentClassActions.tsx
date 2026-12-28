"use client";

import * as React from "react";
import { ExternalLink, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isClassNow, isUpcomingClass } from "@/features/student/learner-data";
import type { StudentSessionItem } from "@/features/student/useStudentWorkspace";
import { liveClassesApi } from "@/lib/api/live-classes-api";
import { resolveMediaPlayer } from "@/lib/utils/media-player";
import { useLanguage } from "@/lib/i18n/useLanguage";

/** Book, join and watch buttons for one live class. */
export function StudentClassActions({
  session: s,
  now = new Date(),
  onChanged,
}: {
  session: StudentSessionItem;
  /** Pass a ticking time, so the buttons change when the class starts and ends. */
  now?: Date;
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = React.useState(false);
  const live = s.live ?? null;
  const [askCancel, setAskCancel] = React.useState(false);
  const upcoming = isUpcomingClass(s, now);
  const started = Boolean(live?.started) || isClassNow(s, now);
  const canBook = upcoming && Boolean(live?.bookingOpen) && !started;
  const left = live?.seats ? Math.max(0, live.seats - live.booked) : null;

  const change = async (book: boolean) => {
    setBusy(true);
    try {
      await (book ? liveClassesApi.book(s.id) : liveClassesApi.cancel(s.id));
      toast.success(book ? t("Your place is booked.") : t("Your place is cancelled."));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      // Also after an error: the class may have filled up in the meantime.
      await onChanged();
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        {upcoming && s.meetingLink && (
          <PrimaryButton size="sm" asChild>
            <a href={s.meetingLink} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
              <span>{t("Join class")}</span>
            </a>
          </PrimaryButton>
        )}
        {canBook &&
          (live?.mine ? (
            <SecondaryButton
              type="button"
              size="sm"
              loading={busy}
              onClick={() => setAskCancel(true)}
            >
              {t("Cancel my place")}
            </SecondaryButton>
          ) : (
            <PrimaryButton
              type="button"
              size="sm"
              loading={busy}
              disabled={busy || left === 0}
              onClick={() => void change(true)}
            >
              {left === 0 ? t("Class full") : t("Book a place")}
            </PrimaryButton>
          ))}
        {live?.recordingUrl && <RecordingButton title={s.title} url={live.recordingUrl} />}
      </div>
      {upcoming && live?.bookingOpen && (
        <p className="text-xs text-[#64748B] dark:text-slate-400">
          {live.mine
            ? t("You have a place")
            : started
              ? t("Booking is closed")
              : left === null
                ? t("Book to get the meeting link")
                : t("{0} {1} left", left, left === 1 ? "place" : "places")}
        </p>
      )}
      <ConfirmationDialog
        open={askCancel}
        onOpenChange={setAskCancel}
        title={t("Cancel your place?")}
        description={t("Another student can take your place in \"{0}\".", s.title)}
        confirmLabel={t("Yes, cancel it")}
        cancelLabel={t("Keep my place")}
        onConfirm={() => change(false)}
      />
    </div>
  );
}

function RecordingButton({ title, url }: { title: string; url: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  const player = resolveMediaPlayer(url);
  const label = (
    <>
      <PlayCircle className="h-4 w-4" />
      <span>{t("Watch recording")}</span>
    </>
  );
  if (player.kind !== "iframe" && player.kind !== "video") {
    return (
      <SecondaryButton size="sm" asChild>
        <a href={url} target="_blank" rel="noreferrer">
          {label}
        </a>
      </SecondaryButton>
    );
  }
  return (
    <>
      <SecondaryButton type="button" size="sm" onClick={() => setOpen(true)}>
        {label}
      </SecondaryButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {player.kind === "iframe" ? (
            <iframe
              src={player.src}
              title={t("Recording of {0}", title)}
              allow="fullscreen; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full rounded-lg"
            />
          ) : (
            <video src={player.src} controls className="aspect-video w-full rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
