"use client";

import * as React from "react";
import { Video } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/forms/FormField";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BookingFields,
  parseSeats,
  type BookingValue,
} from "@/features/live-classes/BookingFields";
import { liveClassesApi, type LiveClassDetails } from "@/lib/api/live-classes-api";
import { useLanguage } from "@/lib/i18n/useLanguage";

const message = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/** Staff: booking settings, who booked, and the recording of one session. */
export function LiveClassButton({ session }: { session: { id: string; title: string } }) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <SecondaryButton type="button" size="sm" onClick={() => setOpen(true)}>
        <Video className="h-4 w-4" />
        <span>{t("Booking and recording")}</span>
      </SecondaryButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{session.title}</DialogTitle>
            <DialogDescription>
              {t("Set the places for this class, and add the recording after it ends.")}
            </DialogDescription>
          </DialogHeader>
          {open && <LiveClassForm sessionId={session.id} onClose={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function LiveClassForm({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const { t } = useLanguage();
  const [details, setDetails] = React.useState<LiveClassDetails | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [booking, setBooking] = React.useState<BookingValue>({ bookingOpen: false, seats: "" });
  const [recordingUrl, setRecordingUrl] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    liveClassesApi
      .get(sessionId)
      .then((res) => {
        if (!active) return;
        setDetails(res);
        setBooking({ bookingOpen: res.bookingOpen, seats: res.seats ? String(res.seats) : "" });
        setRecordingUrl(res.recordingUrl ?? "");
      })
      .catch((err) => {
        if (active) setError(message(err, "Could not load this class."));
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (error) {
    return (
      <p role="alert" className="py-6 text-center text-sm text-[#B91C1C]">
        {t(error)}
      </p>
    );
  }
  if (!details) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }
  if (!details.available) {
    return (
      <p className="py-6 text-center text-sm text-[#64748B]">
        {t("Booking and recordings are not switched on yet. Please ask your technical person to finish the setup.")}
      </p>
    );
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const seats = parseSeats(booking.seats);
    const url = recordingUrl.trim();
    if (seats === undefined) return void toast.error(t("Places must be a whole number from 1."));
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      return void toast.error(t("The recording link must start with https://"));
    }
    setSaving(true);
    try {
      await liveClassesApi.save(sessionId, {
        bookingOpen: booking.bookingOpen,
        seats,
        recordingUrl: url || null,
      });
      toast.success(t("Class saved."));
      onClose();
    } catch (err) {
      toast.error(message(err, "Could not save this class."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <BookingFields idPrefix="lc" value={booking} onChange={setBooking} />
      {(booking.bookingOpen || details.students.length > 0) && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#14265B] dark:text-slate-100">
            {t("Booked students:")}{" "}{details.students.length}
            {details.seats ? t(" of {0}", details.seats) : ""}
          </h3>
          {details.students.length > 0 && (
            <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-[#475569] dark:text-slate-300">
              {details.students.map((s) => (
                <li key={s.id}>{s.name}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <FormField id="lc-recording" label={t("Recording link (optional)")}>
        <Input
          id="lc-recording"
          type="url"
          maxLength={500}
          placeholder={t("https://youtu.be/...")}
          value={recordingUrl}
          onChange={(e) => setRecordingUrl(e.target.value)}
        />
      </FormField>
      <p className="text-xs text-[#64748B]">
        {t("All students in this course get a notification when you add a recording. Make sure the video can be opened by anyone with the link.")}
      </p>
      <DialogFooter>
        <SecondaryButton type="button" size="sm" onClick={onClose}>
          {t("Close")}
        </SecondaryButton>
        <PrimaryButton type="submit" size="sm" loading={saving}>
          {t("Save")}
        </PrimaryButton>
      </DialogFooter>
    </form>
  );
}
