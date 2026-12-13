"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  HeartHandshake,
  Layers,
  MapPin,
  ShieldCheck,
  Sunrise,
  Users,
} from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { CoverFlyerBanner } from "@/components/shared/CoverFlyerBanner";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  EventCard,
  NotifyMeDialog,
} from "@/components/public/PublicCards";
import { EmptyState } from "@/components/shared/States";
import {
  livePublicApi,
  type PublicCourseItem,
} from "@/lib/api/live-services";
import {
  connectRealtimeSocket,
  subscribeCacheInvalidation,
} from "@/lib/realtime/socket-client";
import { buildOrganizationJsonLd } from "@/lib/seo/metadata";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { formatDate } from "@/lib/utils/formatters";
import type { Opportunity } from "@/types";

const VALUE_ICONS = {
  Sunrise,
  ShieldCheck,
  HeartHandshake,
  Users,
  Award,
};

export default function HomePage() {
  const state = useDemoStore();
  const activeUser = getActiveDemoUser(state);
  const { publicContent, programs, activities, events, testimonials, mediaItems } =
    state.db;

  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);
  const [liveCourses, setLiveCourses] = React.useState<PublicCourseItem[]>([]);
  const [loadingCourses, setLoadingCourses] = React.useState(true);

  const loadLiveCourses = React.useCallback(async () => {
    try {
      const res = await livePublicApi.getOpportunities("?pageSize=6");
      setLiveCourses(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // Keep previous list on temporary offline state
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  React.useEffect(() => {
    void loadLiveCourses();
    connectRealtimeSocket();
    const unsub = subscribeCacheInvalidation((ev) => {
      if (ev.entity === "opportunities" || ev.entity === "programs") {
        void loadLiveCourses();
      }
    });
    return () => unsub();
  }, [loadLiveCourses]);

  const heroImage = mediaItems[0];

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
        <div className="relative mx-auto max-w-[1280px] px-4 py-20 sm:px-6 lg:py-28">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              {publicContent.hero.eyebrow}
            </p>
            <h1 className="font-serif text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
              {publicContent.hero.headline}
            </h1>
            <p className="text-base text-white/90 sm:text-lg">
              {publicContent.hero.supportingText}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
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

      {/* G. Live Courses & Opportunities from Neon PostgreSQL */}
      <section className="bg-[#F5F6FA] py-16">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              eyebrow="Courses & Opportunities"
              title="Available Courses to Study & Apply"
              description="Live courses posted by Songa Girls' Initiative and Songa Leadership Academy. Create an applicant account to study online at your own pace."
            />
            <SecondaryButton asChild>
              <Link href="/opportunities">View all courses</Link>
            </SecondaryButton>
          </div>

          {loadingCourses ? (
            <div className="grid gap-6 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Card key={idx} className="overflow-hidden">
                  <Skeleton className="h-44 w-full rounded-none" />
                  <CardContent className="p-5 space-y-3">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : liveCourses.length === 0 ? (
            <EmptyState
              title="New courses opening soon"
              description="Courses posted by Songa program coordinators will appear here in real time."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {liveCourses.map((course) => {
                const studyHref = activeUser
                  ? `/applicant/courses/${course.slug}`
                  : `/register?next=${encodeURIComponent(
                      `/applicant/courses/${course.slug}`
                    )}`;
                const lessonCount = Array.isArray(course.lessons)
                  ? course.lessons.length
                  : 0;
                return (
                  <Card
                    key={course.id}
                    className="flex flex-col overflow-hidden border border-[#E2E8F0] bg-white shadow-sm"
                  >
                    <CoverFlyerBanner
                      src={course.cover_image_url}
                      alt={course.title}
                      size="card"
                      topLeftSlot={
                        <span className="rounded-full bg-[#14265B] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {course.category}
                        </span>
                      }
                    />
                    <CardHeader className="pb-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="text-[11px]">
                          {course.program_name}
                        </Badge>
                        <StatusBadge status={course.status} />
                      </div>
                      <CardTitle className="text-lg leading-snug text-[#14265B]">
                        {course.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-3 text-xs text-[#64748B]">
                      <p className="line-clamp-2 text-sm text-[#334155]">
                        {course.summary}
                      </p>
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
                          {course.location} · {course.mode.replace("_", " ")}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#EF863E]" />
                          Deadline: {formatDate(course.deadline)}
                        </p>
                        <p className="flex items-center gap-1.5 font-semibold text-[#14265B]">
                          <Layers className="h-3.5 w-3.5 text-[#EF863E]" />
                          {lessonCount}{" "}
                          {lessonCount === 1
                            ? "online lesson"
                            : "online lessons"}
                        </p>
                      </div>
                    </CardContent>
                    <CardFooter className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-4">
                      <PrimaryButton size="sm" asChild className="flex-1">
                        <Link href={studyHref}>
                          <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                          Start Studying
                        </Link>
                      </PrimaryButton>
                      <SecondaryButton size="sm" asChild>
                        <Link href={`/opportunities/${course.slug}`}>
                          View Details
                        </Link>
                      </SecondaryButton>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* H. Upcoming Events */}
      <section className="py-16">
        <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              eyebrow="Events"
              title="Upcoming Events"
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
