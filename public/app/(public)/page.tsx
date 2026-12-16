"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Award,
  HeartHandshake,
  ShieldCheck,
  Sunrise,
  Users,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EventCard,
  NotifyMeDialog,
  OpportunityCard,
} from "@/components/public/PublicCards";
import { EmptyState } from "@/components/shared/States";
import { buildOrganizationJsonLd } from "@/lib/seo/metadata";
import { useDemoStore } from "@/lib/store/demo-store";
import type { Opportunity } from "@/types";

const VALUE_ICONS = {
  Sunrise,
  ShieldCheck,
  HeartHandshake,
  Users,
  Award,
};

export default function HomePage() {
  const db = useDemoStore((s) => s.db);
  const { publicContent, programs, activities, opportunities, events, testimonials, mediaItems } = db;

  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);

  const heroImage = mediaItems[0];

  const featuredOpportunities = React.useMemo(() => {
    const nonDraft = opportunities.filter((o) => o.status !== "draft");
    const openFirst = nonDraft.filter(
      (o) => o.status === "open" || o.status === "closing_soon"
    );
    return (openFirst.length >= 3 ? openFirst : nonDraft).slice(0, 3);
  }, [opportunities]);

  const upcomingEvents = React.useMemo(
    () =>
      events
        .filter((e) => e.status === "upcoming")
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 3),
    [events]
  );

  // Only show verified testimonials with recorded consent and non-minor status (Section 11.4)
  const verifiedTestimonials = React.useMemo(
    () =>
      testimonials.filter(
        (t) =>
          t.status === "approved" &&
          t.verified &&
          t.consentRecorded &&
          !t.isMinor
      ),
    [testimonials]
  );

  const organizationSchema = React.useMemo(() => buildOrganizationJsonLd(), []);

  return (
    <main id="main-content">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema),
        }}
      />
      {/* A. Hero */}
      <section className="relative overflow-hidden bg-[#14265B] text-white">
        {heroImage && (
          <Image
            src={heroImage.url}
            alt={heroImage.alt}
            fill
            unoptimized
            priority
            decoding="async"
            className="object-cover opacity-25"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#14265B]/85"
        />
        <div className="relative mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-12 lg:py-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
                {publicContent.hero.eyebrow}
              </p>
              <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                {publicContent.hero.headline}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
                {publicContent.hero.supportingText}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <PrimaryButton size="lg" asChild>
                  <Link href={publicContent.hero.primaryCtaHref}>
                    {publicContent.hero.primaryCtaLabel}
                  </Link>
                </PrimaryButton>
                <SecondaryButton size="lg" tone="light" asChild>
                  <Link href={publicContent.hero.secondaryCtaHref}>
                    {publicContent.hero.secondaryCtaLabel}
                  </Link>
                </SecondaryButton>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-[16px] border border-white/15 border-t-4 border-t-[#EF863E] bg-[#0F1D47] p-5 shadow-lg space-y-4">
                {heroImage && (
                  <div className="relative h-36 w-full overflow-hidden rounded-[10px] border border-white/10">
                    <Image
                      src={heroImage.url}
                      alt={heroImage.alt}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EF863E]">
                    Preparation Before Opportunity
                  </p>
                  <p className="font-serif text-base font-bold text-white">
                    Two Flagship Pathways · One Mission
                  </p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Link
                    href="/programs/leadership-academy"
                    className="rounded-[10px] border border-white/10 bg-white/5 p-3 transition-colors hover:bg-white/10"
                  >
                    <p className="text-xs font-bold text-white">
                      Songa Leadership Academy
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75">
                      Leadership, career &amp; communication skills
                    </p>
                  </Link>
                  <Link
                    href="/programs/girls-initiative"
                    className="rounded-[10px] border border-white/10 bg-white/5 p-3 transition-colors hover:bg-white/10"
                  >
                    <p className="text-xs font-bold text-white">
                      Songa Girls Initiative
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75">
                      Tech Sisters, coding &amp; entrepreneurship
                    </p>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. About strip (3 columns) */}
      <section className="border-b border-[#E5E7EB] bg-[#F5F6FA] py-14">
        <div className="mx-auto grid max-w-[1280px] gap-6 px-4 sm:px-6 md:grid-cols-3">
          {[
            publicContent.aboutStrip.whatWeDo,
            publicContent.aboutStrip.whyWeExist,
            publicContent.aboutStrip.whoWeServe,
          ].map((col, idx) => (
            <Card key={col.title} className="border-t-4 border-t-[#EF863E]">
              <CardHeader className="pb-2">
                <div className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#14265B] text-xs font-bold text-[#EF863E]">
                  0{idx + 1}
                </div>
                <CardTitle className="text-xl">{col.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-[#1E293B]">
                {col.body}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* C. Vision & Mission */}
      <section className="py-16">
        <div className="mx-auto grid max-w-[1280px] gap-6 px-4 sm:px-6 md:grid-cols-2">
          <div className="rounded-[16px] border-t-4 border-t-[#EF863E] bg-[#14265B] p-8 text-white shadow-sm">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              Our Vision
            </p>
            <h2 className="mt-3 font-serif text-2xl font-bold text-white">
              A Prepared Generation
            </h2>
            <p className="mt-4 text-base text-white/90">{publicContent.vision}</p>
          </div>
          <div className="rounded-[16px] border-t-4 border-t-[#EF863E] bg-[#14265B] p-8 text-white shadow-sm">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              Our Mission
            </p>
            <h2 className="mt-3 font-serif text-2xl font-bold text-white">
              Navigating Life & Opportunities
            </h2>
            <p className="mt-4 text-base text-white/90">{publicContent.mission}</p>
          </div>
        </div>
      </section>

      {/* D. Our Programs */}
      <section className="bg-[#F5F6FA] py-16">
        <div className="mx-auto max-w-[1280px] space-y-10 px-4 sm:px-6">
          <SectionHeading
            eyebrow="Our Programs"
            title="Two Focused Pathways for Youth Preparation"
            description="Songa bridges gaps in skills, mentorship, and opportunity readiness through our two programs."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            {programs.map((program) => {
              const progActivities = activities.filter(
                (a) => a.programId === program.id
              );
              const activeActs = progActivities.filter((a) => a.status === "active");
              const plannedActs = progActivities.filter(
                (a) => a.status === "planned"
              );

              return (
                <Card
                  key={program.id}
                  className="flex flex-col justify-between p-2"
                >
                  <CardHeader className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="orange">{program.audience}</Badge>
                    </div>
                    <CardTitle className="text-2xl">{program.name}</CardTitle>
                    <p className="text-sm font-bold text-[#1F3A7A]">
                      {program.mission}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-[#1E293B]">
                      {program.description}
                    </p>
                    <div className="space-y-2">
                      <p className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                        Active Activities
                      </p>
                      <ul className="space-y-1.5 text-sm">
                        {activeActs.map((act) => (
                          <li
                            key={act.id}
                            className="flex items-center justify-between gap-2 rounded-[8px] bg-[#F5F6FA] px-3 py-2"
                          >
                            <span className="font-bold text-[#14265B]">
                              {act.name}
                            </span>
                            <StatusBadge status="active" />
                          </li>
                        ))}
                      </ul>
                    </div>

                    {plannedActs.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold tracking-wider text-[#D9702A] uppercase">
                          Coming in 2027
                        </p>
                        <ul className="space-y-1.5 text-sm">
                          {plannedActs.map((act) => (
                            <li
                              key={act.id}
                              className="flex items-center justify-between gap-2 rounded-[8px] border border-[#EF863E]/40 bg-[#FDEEE3]/60 px-3 py-2"
                            >
                              <span className="font-bold text-[#14265B]">
                                {act.name}
                              </span>
                              <StatusBadge status="planned" />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="pt-2">
                      <SecondaryButton asChild>
                        <Link href={`/programs/${program.slug}`}>
                          Learn more
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </SecondaryButton>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* E. Our Philosophy */}
      <section className="bg-[#14265B] py-16 text-white">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <SectionHeading
            eyebrow={publicContent.philosophy.eyebrow}
            title={publicContent.philosophy.title}
            description={publicContent.philosophy.text}
            tone="light"
            align="center"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {publicContent.philosophy.principles.map((principle, idx) => (
              <div
                key={principle}
                className="rounded-[12px] border border-white/15 bg-[#1F3A7A]/70 p-4 text-center"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#0E1B42] text-xs font-bold text-[#EF863E]">
                  {idx + 1}
                </span>
                <p className="mt-2 font-serif text-sm font-bold text-white">
                  {principle}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* F. Core Values */}
      <section className="py-16">
        <div className="mx-auto max-w-[1280px] space-y-10 px-4 sm:px-6">
          <SectionHeading
            eyebrow="Core Values"
            title="How We Prepare and Serve"
            align="center"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {publicContent.coreValues.map((value) => {
              const Icon = VALUE_ICONS[value.icon];
              return (
                <Card key={value.id} className="text-center">
                  <CardContent className="space-y-3 pt-6">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDEEE3] text-[#14265B]">
                      <Icon className="h-6 w-6 text-[#D9702A]" aria-hidden="true" />
                    </div>
                    <h3 className="font-serif text-lg font-bold text-[#14265B]">
                      {value.title}
                    </h3>
                    <p className="text-sm text-[#64748B]">{value.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* G. Featured Opportunities */}
      <section className="bg-[#F5F6FA] py-16">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              eyebrow="Opportunities"
              title="Featured Sample Opportunities"
              description="Explore cohorts, school sessions, and volunteer mentorship openings."
            />
            <SecondaryButton asChild>
              <Link href="/opportunities">View all opportunities</Link>
            </SecondaryButton>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {featuredOpportunities.map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                program={programs.find((p) => p.id === opp.programId)}
                onNotifyClick={setNotifyOpp}
              />
            ))}
          </div>
        </div>
      </section>

      {/* H. Upcoming Events */}
      <section className="py-16">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              eyebrow="Events"
              title="Upcoming Sample Events"
              description="Join information sessions, workshops, and community gatherings."
            />
            <SecondaryButton asChild>
              <Link href="/events">View all events</Link>
            </SecondaryButton>
          </div>
          {upcomingEvents.length === 0 ? (
            <EmptyState
              title="No upcoming events scheduled"
              description="Check back soon for upcoming Songa sessions in Kigali and online."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {upcomingEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* I. Impact Stories */}
      <section className="bg-[#F5F6FA] py-16">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <SectionHeading
            eyebrow="Impact Stories"
            title="Stories of Preparation"
            align="center"
          />
          {verifiedTestimonials.length === 0 ? (
            <EmptyState
              title="Stories coming soon"
              description="Our participants' stories are coming soon. We only share stories with the full consent of the people in them."
              action={
                <SecondaryButton asChild>
                  <Link href="/contact?topic=Stories">
                    Share your Songa story
                  </Link>
                </SecondaryButton>
              }
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {verifiedTestimonials.map((item) => (
                <Card key={item.id}>
                  <CardContent className="space-y-3 pt-6">
                    <p className="text-sm italic text-[#1E293B]">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                    <div>
                      <p className="font-serif text-sm font-bold text-[#14265B]">
                        {item.personName}
                      </p>
                      {item.role && (
                        <p className="text-xs text-[#64748B]">{item.role}</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* J. Call to Action */}
      <section className="bg-[#FDEEE3] py-16">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-6 px-4 text-center sm:px-6 lg:flex-row lg:text-left">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-serif text-2xl font-bold text-[#14265B] sm:text-3xl">
              Your journey of growth and impact starts with preparation.
            </h2>
            <p className="text-sm text-[#1E293B]">
              Serving young Africans aged 15–35 from Kigali, Rwanda.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <PrimaryButton size="lg" asChild>
              <Link href="/opportunities">Apply Now</Link>
            </PrimaryButton>
            <SecondaryButton size="lg" asChild>
              <Link href="/get-involved">Get Involved</Link>
            </SecondaryButton>
          </div>
        </div>
      </section>

      <NotifyMeDialog
        opportunity={notifyOpp}
        open={Boolean(notifyOpp)}
        onOpenChange={(open) => !open && setNotifyOpp(null)}
      />
    </main>
  );
}
