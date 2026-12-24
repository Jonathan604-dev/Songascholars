"use client";

import * as React from "react";
import { ExternalLink, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { StudentSessionItem } from "@/features/student/useStudentWorkspace";
import { liveClassesApi } from "@/lib/api/live-classes-api";
import { resolveMediaPlayer } from "@/lib/utils/media-player";

/** Book, join and watch buttons for one live class. */
export function StudentClassActions({
  session: s,
  onChanged,
}: {
  session: StudentSessionItem;
  onChanged: () => Promise<unknown>;
}) {
  const [busy, setBusy] = React.useState(false);
  const live = s.live ?? null;
  const upcoming = s.status === "scheduled" || s.status === "rescheduled";
  const canBook = upcoming && Boolean(live?.bookingOpen) && !live?.started;
  const left = live?.seats ? Math.max(0, live.seats - live.booked) : null;

  const change = async (book: boolean) => {
    setBusy(true);
    try {
      await (book ? liveClassesApi.book(s.id) : liveClassesApi.cancel(s.id));
      toast.success(book ? "Your place is booked." : "Your place is cancelled.");
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Please try again.");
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
              <span>Join Meeting</span>
            </a>
          </PrimaryButton>
        )}
        {canBook &&
          (live?.mine ? (
            <SecondaryButton
              type="button"
              size="sm"
              loading={busy}
              onClick={() => void change(false)}
            >
              Cancel my place
            </SecondaryButton>
          ) : (
            <PrimaryButton
              type="button"
              size="sm"
              loading={busy}
              disabled={busy || left === 0}
              onClick={() => void change(true)}
            >
              {left === 0 ? "Class full" : "Book a place"}
            </PrimaryButton>
          ))}
        {live?.recordingUrl && <RecordingButton title={s.title} url={live.recordingUrl} />}
      </div>
      {upcoming && live?.bookingOpen && (
        <p className="text-xs text-[#64748B]">
          {live.mine
            ? "You have a place"
            : live.started
              ? "Booking is closed"
              : left === null
                ? "Book to get the meeting link"
                : `${left} ${left === 1 ? "place" : "places"} left`}
        </p>
      )}
    </div>
  );
}

function RecordingButton({ title, url }: { title: string; url: string }) {
  const [open, setOpen] = React.useState(false);
  const player = resolveMediaPlayer(url);
  const label = (
    <>
      <PlayCircle className="h-4 w-4" />
      <span>Watch recording</span>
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
              title={`Recording of ${title}`}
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
