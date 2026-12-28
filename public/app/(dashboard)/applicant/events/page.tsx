"use client";

import * as React from "react";
import { CalendarDays, Clock, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { DashboardRouteGuard } from "@/components/auth/DashboardRouteGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { ErrorState } from "@/components/shared/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserId } from "@/features/community/useMyCommunity";
import { countLabel } from "@/features/student/learner-data";
import { communityApi, type LearnerEvent } from "@/lib/api/community-api";
import { useLive } from "@/lib/realtime/useLive";
import { formatDate } from "@/lib/utils/formatters";
import { useLanguage } from "@/lib/i18n/useLanguage";

const muted = "text-sm text-[#64748B] dark:text-slate-400";
const heading = "font-serif text-lg font-bold text-[#14265B] dark:text-slate-100";

function EventCard({
  event: e,
  onChanged,
}: {
  event: LearnerEvent;
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const full = e.placesLeft === 0;

  const join = async () => {
    setBusy(true);
    try {
      await communityApi.joinEvent(e.id);
      toast.success(t("You have a place. See you there!"));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("Please try again."));
    } finally {
      // Also after an error: the event may have filled up in the meantime.
      await onChanged();
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent role="article" className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          {e.category && <Badge variant="orange">{e.category}</Badge>}
          {e.programName && <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">{e.programName}</span>}
          {e.cancelled ? (
            <Badge variant="danger">{t("Cancelled")}</Badge>
          ) : (
            e.mine && <Badge variant="success">{e.coming ? t("You have a place") : t("You had a place")}</Badge>
          )}
        </div>
        <h3 className={heading}>{e.title}</h3>
        <p className="whitespace-pre-line break-words text-sm text-[#475569] dark:text-slate-300">
          {e.description}
        </p>
        <div className={`flex flex-wrap gap-x-4 gap-y-1.5 ${muted}`}>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#14265B] dark:text-slate-200">
            <CalendarDays className="h-4 w-4 text-[#EF863E]" />
            {formatDate(e.date)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4" />
            {e.startTime.slice(0, 5)}{" "}{t("to")}{" "}{e.endTime.slice(0, 5)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            {e.location}
          </span>
          {e.coming && e.placesLeft !== null && (
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4" />
              {full ? t("No places left") : t("{0} left", countLabel(e.placesLeft, "place"))}
            </span>
          )}
        </div>
        {e.coming &&
          (e.mine ? (
            <SecondaryButton type="button" size="sm" onClick={() => setAsking(true)}>
              {t("Cancel my place")}
            </SecondaryButton>
          ) : (
            <PrimaryButton
              type="button"
              size="sm"
              loading={busy}
              disabled={busy || full}
              onClick={() => void join()}
            >
              {full ? t("Event full") : t("I want to come")}
            </PrimaryButton>
          ))}
        <ConfirmationDialog
          open={asking}
          onOpenChange={setAsking}
          title={t("Cancel your place?")}
          description={t("Someone else can take your place at \"{0}\".", e.title)}
          confirmLabel={t("Yes, cancel it")}
          cancelLabel={t("Keep my place")}
          onConfirm={async () => {
            await communityApi.leaveEvent(e.id);
            toast.success(t("Your place is cancelled."));
            await onChanged();
          }}
        />
      </CardContent>
    </Card>
  );
}

export default function ApplicantEventsPage() {
  const { t } = useLanguage();
  const userId = useUserId();
  const { data, error, reload } = useLive(
    userId,
    (fresh) => communityApi.events(userId!, fresh),
    ["events"]
  );
  const coming = data?.items.filter((e) => e.coming) ?? [];
  const before = data?.items.filter((e) => !e.coming) ?? [];

  return (
    <DashboardRouteGuard allowedRole="applicant">
      <DashboardShell role="applicant" pageTitle={t("Events")}>
        {!data ? (
          error ? (
            <ErrorState
              title={t("Could not load the events")}
              message={t(error)}
              onRetry={() => void reload()}
            />
          ) : (
            <div className="space-y-4">
              <Skeleton className="h-5 w-72" />
              <Skeleton className="h-52 w-full rounded-xl" />
              <Skeleton className="h-52 w-full rounded-xl" />
            </div>
          )
        ) : (
          <div className="space-y-6">
            <section className="space-y-4">
              <p className={muted}>{t("Meet other learners and mentors. Press the button to get a place.")}</p>
              {coming.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center py-14 text-center">
                    <CalendarDays className="mb-3 h-10 w-10 text-[#94A3B8]" />
                    <h2 className={heading}>{t("No events coming now")}</h2>
                    <p className={`mt-1 ${muted}`}>{t("New events will show here.")}</p>
                  </CardContent>
                </Card>
              ) : (
                coming.map((e) => <EventCard key={e.id} event={e} onChanged={reload} />)
              )}
            </section>
            {before.length > 0 && (
              <section className="space-y-4">
                <h2 className={heading}>{t("Before")}</h2>
                {before.map((e) => (
                  <EventCard key={e.id} event={e} onChanged={reload} />
                ))}
              </section>
            )}
          </div>
        )}
      </DashboardShell>
    </DashboardRouteGuard>
  );
}
