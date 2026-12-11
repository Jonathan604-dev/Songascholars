"use client";

import * as React from "react";
import Link from "next/link";
import { School, Sparkles } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  NotifyMeDialog,
  OpportunityCard,
} from "@/components/public/PublicCards";
import { useDemoStore } from "@/lib/store/demo-store";
import type { Opportunity } from "@/types";

export default function LeadershipAcademyPage() {
  const { programs, activities, opportunities } = useDemoStore((s) => s.db);
  const [notifyOpp, setNotifyOpp] = React.useState<Opportunity | null>(null);

  const program = programs.find((p) => p.slug === "leadership-academy");
  const progActivities = activities.filter(
    (a) => a.programId === program?.id
  );
  const activeActs = progActivities.filter((a) => a.status === "active");
  const plannedActs = progActivities.filter((a) => a.status === "planned");
  const relatedOpps = opportunities.filter(
    (o) => o.programId === program?.id && o.status !== "draft"
  );

  return (
    <main id="main-content">
      {/* Hero */}
      <section className="bg-[#14265B] py-16 text-white">
        <div className="mx-auto max-w-[1280px] space-y-6 px-4 sm:px-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Our Programs", href: "/programs" },
              { label: "Songa Leadership Academy" },
            ]}
            className="text-white/75 [&_a]:text-white [&_span]:text-white/90"
          />
          <Logo variant="full" tone="light" subBrand="leadership-academy" />
          <h1 className="font-serif text-3xl font-bold text-white sm:text-4xl">
            {program?.name ?? "Songa Leadership Academy"}
          </h1>
          <p className="max-w-2xl text-base text-white/90">
            {program?.description}
          </p>
          <p className="text-sm font-bold text-[#EF863E]">
            Mission: {program?.mission}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] space-y-14 px-4 py-12 sm:px-6">
        {/* Active Activities */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Active Initiatives"
            title="What We Run Today"
            description="For young men and women aged 15–35 willing to learn, grow, and lead with integrity."
          />
          <div className="grid gap-6 md:grid-cols-2">
            {activeActs.map((act) => (
              <Card key={act.id} className="border-t-4 border-t-[#14265B]">
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>{act.name}</CardTitle>
                    <StatusBadge status="active" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-[#1E293B]">
                  <p>{act.description}</p>
                  <div className="rounded-[8px] bg-[#F5F6FA] p-4 space-y-1.5 text-xs text-[#64748B]">
                    <p>
                      <strong className="text-[#14265B]">Who it is for:</strong>{" "}
                      {act.type === "school_sessions"
                        ? "Secondary school learners across Kigali."
                        : "Young men and women aged 15–35."}
                    </p>
                    <p>
                      <strong className="text-[#14265B]">What you gain:</strong>{" "}
                      Practical skills, self-leadership clarity, mentorship, and peer networks.
                    </p>
                    <p>
                      <strong className="text-[#14265B]">How to join:</strong>{" "}
                      Apply through an open opportunity or request a school visit.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* For Schools Box */}
        <section className="rounded-[16px] border border-[#14265B]/20 bg-[#E6EAF4] p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#14265B] text-[#EF863E]">
                <School className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-bold text-[#14265B]">
                  For Secondary Schools: Host Career Compass
                </h2>
                <p className="mt-1 text-sm text-[#1E293B]">
                  Schools in Kigali and Rwanda can request a Career Compass career
                  guidance session for their students.
                </p>
              </div>
            </div>
            <PrimaryButton asChild className="shrink-0">
              <Link href="/contact?topic=Programs">Request a School Visit</Link>
            </PrimaryButton>
          </div>
        </section>

        {/* Planned for 2027 */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Planned for 2027"
            title="Coming in 2027"
            description="These courses are currently in planning for 2027 and are not yet open for applications. Register for updates below."
          />
          <div className="grid gap-6 md:grid-cols-2">
            {plannedActs.map((act) => {
              const matchingOpp =
                opportunities.find((o) => o.activityId === act.id) ?? null;
              return (
                <Card
                  key={act.id}
                  className="border border-[#EF863E] bg-[#FDEEE3]/50"
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <Sparkles className="h-4 w-4 text-[#D9702A]" />
                        <span>{act.name}</span>
                      </CardTitle>
                      <StatusBadge status="planned" />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm text-[#1E293B]">
                    <p>{act.description}</p>
                    <PrimaryButton
                      size="sm"
                      onClick={() =>
                        setNotifyOpp(
                          matchingOpp ?? {
                            id: act.id,
                            slug: act.id,
                            title: act.name,
                            programId: act.programId,
                            activityId: act.id,
                            category: "Course",
                            summary: act.description,
                            description: act.description,
                            eligibility: ["Ages 15–35"],
                            benefits: [],
                            requirements: [],
                            ageMin: 15,
                            ageMax: 35,
                            location: "Kigali, Rwanda",
                            mode: "in_person",
                            opensAt: "",
                            deadline: "",
                            status: "coming_soon",
                            isDemo: true,
                          }
                        )
                      }
                    >
                      Notify me when it opens
                    </PrimaryButton>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Related Opportunities */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Openings"
            title="Related Opportunities"
          />
          <div className="grid gap-6 md:grid-cols-3">
            {relatedOpps.slice(0, 3).map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                program={program}
                onNotifyClick={setNotifyOpp}
              />
            ))}
          </div>
          <div className="pt-2">
            <SecondaryButton asChild>
              <Link href="/opportunities">Browse all opportunities</Link>
            </SecondaryButton>
          </div>
        </section>
      </div>

      <NotifyMeDialog
        opportunity={notifyOpp}
        open={Boolean(notifyOpp)}
        onOpenChange={(open) => !open && setNotifyOpp(null)}
      />
    </main>
  );
}
