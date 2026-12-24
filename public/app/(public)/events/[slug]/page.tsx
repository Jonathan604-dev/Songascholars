"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Calendar, CalendarPlus, Clock, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { brandConfig } from "@/lib/config/brand.config";
import { eventsService } from "@/lib/services";
import { usePublicItemBySlug } from "@/lib/api/use-public-item";
import { formatDate } from "@/lib/utils/formatters";
import { downloadEventIcs } from "@/lib/utils/ics";
import { eventRegistrationSchema } from "@/lib/validations";

export default function EventDetailPage() {
  const params = useParams<{ slug: string }>();
  const { item: event, loading } = usePublicItemBySlug("events", params.slug);

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [registered, setRegistered] = React.useState(false);

  if (!event && loading) {
    return (
      <main id="main-content" className="mx-auto max-w-[1280px] px-4 py-16 text-center text-sm text-[#64748B] sm:px-6">
        Loading event…
      </main>
    );
  }

  if (!event) {
    return (
      <main id="main-content" className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
        <EmptyState
          title="Event not found"
          description="We could not locate that event in the platform catalog."
          action={
            <SecondaryButton asChild>
              <Link href="/events">Back to Events</Link>
            </SecondaryButton>
          }
        />
      </main>
    );
  }

  const capacityPct = event.capacity
    ? Math.min(100, Math.round((event.registrations / event.capacity) * 100))
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const parsed = eventRegistrationSchema.safeParse({
      name,
      email,
      phone: phone || undefined,
      consent,
    });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        const key = String(issue.path[0] ?? "form");
        nextErrors[key] = issue.message;
      });
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await eventsService.register(event.id, parsed.data);
      setRegistered(true);
      setName("");
      setEmail("");
      setPhone("");
      setConsent(false);
      toast.success(
        "You are registered for this event."
      );
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send this. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Events", href: "/events" },
            { label: event.title },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {event.isDemo && <Badge variant="outline">Sample</Badge>}
                <StatusBadge status={event.status} />
                <Badge variant="orange">{event.category}</Badge>
              </div>
              <h1 className="font-serif text-3xl font-bold text-[#14265B] sm:text-4xl">
                {event.title}
              </h1>
            </div>

            <CoverFlyerBanner
              src={event.coverImage}
              alt={event.title}
              size="hero"
            />

            <div className="grid gap-4 rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-5 sm:grid-cols-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 text-[#EF863E]" />
                <div>
                  <p className="font-bold text-[#14265B]">Date</p>
                  <p className="text-[#64748B]">{formatDate(event.date)}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 text-[#EF863E]" />
                <div>
                  <p className="font-bold text-[#14265B]">Kigali Time</p>
                  <p className="text-[#64748B]">
                    {event.startTime} – {event.endTime} (UTC+2)
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 text-[#EF863E]" />
                <div>
                  <p className="font-bold text-[#14265B]">Location</p>
                  <p className="text-[#64748B]">
                    {event.location} ({event.mode === "online" ? "Online" : "In person"})
                  </p>
                </div>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Event Overview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-[#1E293B]">
                <p>{event.description}</p>
                {event.capacity && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between text-xs font-bold text-[#14265B]">
                      <span>Sample Registrations</span>
                      <span className="tabular-nums">
                        {event.registrations} / {event.capacity}
                      </span>
                    </div>
                    <Progress value={capacityPct} />
                  </div>
                )}
                <div className="pt-2">
                  <SecondaryButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      downloadEventIcs(event);
                      toast.success("Calendar (.ics) file downloaded.");
                    }}
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span>Add to calendar (.ics)</span>
                  </SecondaryButton>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Registration Form */}
          <div>
            <Card className="border-t-4 border-t-[#EF863E]">
              <CardHeader>
                <CardTitle>
                  {event.status === "upcoming"
                    ? "Register for this Event"
                    : "Registration Closed"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {event.status !== "upcoming" ? (
                  <p className="text-sm text-[#64748B]">
                    This sample event has already taken place. Browse{" "}
                    <Link
                      href="/events"
                      className="font-bold text-[#14265B] underline decoration-[#EF863E]"
                    >
                      upcoming events
                    </Link>{" "}
                    for open sessions.
                  </p>
                ) : registered ? (
                  <div className="space-y-3 rounded-[10px] bg-[#DCFCE7] p-4 text-sm text-[#15803D]">
                    <p className="font-bold">
                      You are registered.
                    </p>
                    <p className="text-xs text-[#1E293B]">
                      We do not send a confirmation email. If you have a
                      question, email{" "}
                      <a
                        href={`mailto:${brandConfig.email}`}
                        className="font-bold underline"
                      >
                        {brandConfig.email}
                      </a>
                      .
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <p className="rounded-[8px] bg-[#FDEEE3] p-3 text-xs text-[#14265B]">
                      We save your place when you register, but we do not send
                      a confirmation email. If you have a question, email{" "}
                      <strong>{brandConfig.email}</strong>.
                    </p>
                    <FormField
                      id="evt-name"
                      label="Full name"
                      required
                      error={errors.name}
                    >
                      <Input
                        id="evt-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                      />
                    </FormField>
                    <FormField
                      id="evt-email"
                      label="Email address"
                      required
                      error={errors.email}
                    >
                      <Input
                        id="evt-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </FormField>
                    <FormField id="evt-phone" label="Phone (optional)">
                      <Input
                        id="evt-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+250 7XX XXX XXX"
                      />
                    </FormField>
                    <div className="space-y-1">
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="evt-consent"
                          checked={consent}
                          onCheckedChange={(v) => setConsent(Boolean(v))}
                          className="mt-0.5"
                        />
                        <label
                          htmlFor="evt-consent"
                          className="text-xs text-[#1E293B] cursor-pointer"
                        >
                          I confirm that my details are correct.
                        </label>
                      </div>
                      {errors.consent && (
                        <p className="text-xs font-bold text-[#B91C1C]">
                          {errors.consent}
                        </p>
                      )}
                    </div>
                    <PrimaryButton
                      type="submit"
                      loading={submitting}
                      className="w-full"
                    >
                      Register
                    </PrimaryButton>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
