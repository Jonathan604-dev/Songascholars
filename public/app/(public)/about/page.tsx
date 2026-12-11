"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDemoStore } from "@/lib/store/demo-store";
import { brandConfig } from "@/lib/config/brand.config";

export default function AboutPage() {
  const { publicContent, programs } = useDemoStore((s) => s.db);

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-16 px-4 sm:px-6">
        <PageHeader
          title="About Songa Scholars Foundation"
          description={publicContent.aboutStrip.whatWeDo.body}
        />

        {/* Why Songa Exists: Six Gaps + Three Outcomes */}
        <section className="space-y-8">
          <SectionHeading
            eyebrow="Why We Exist"
            title="Bridging Six Gaps Before Opportunity Arrives"
            description={publicContent.aboutStrip.whyWeExist.body}
            numberBadge="01"
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {publicContent.sixGaps.map((gap, idx) => (
              <Card key={gap} className="bg-[#F5F6FA]">
                <CardContent className="flex items-center gap-3 pt-6">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#14265B] text-xs font-bold text-[#EF863E]">
                    {idx + 1}
                  </span>
                  <span className="font-serif text-base font-bold text-[#14265B]">
                    {gap}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="rounded-[16px] bg-[#14265B] p-8 text-white">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              Outcomes We Prepare Young People For
            </p>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {publicContent.threeOutcomes.map((outcome, idx) => (
                <div
                  key={outcome}
                  className="flex items-center justify-between rounded-[12px] border border-white/15 bg-[#1F3A7A]/70 px-5 py-4"
                >
                  <div>
                    <span className="text-xs font-bold text-[#EF863E]">
                      Step 0{idx + 1}
                    </span>
                    <p className="font-serif text-xl font-bold text-white">
                      {outcome} opportunities
                    </p>
                  </div>
                  {idx < 2 && (
                    <ArrowRight
                      className="hidden h-5 w-5 text-[#EF863E] md:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Who We Serve + Vision & Mission */}
        <section className="grid gap-6 md:grid-cols-3">
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader>
              <CardTitle>Who We Serve</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#1E293B]">
              {publicContent.aboutStrip.whoWeServe.body}
            </CardContent>
          </Card>
          <Card className="border-t-4 border-t-[#14265B]">
            <CardHeader>
              <CardTitle>Our Vision</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#1E293B]">
              {publicContent.vision}
            </CardContent>
          </Card>
          <Card className="border-t-4 border-t-[#14265B]">
            <CardHeader>
              <CardTitle>Our Mission</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#1E293B]">
              {publicContent.mission}
            </CardContent>
          </Card>
        </section>

        {/* Philosophy & Core Values */}
        <section className="space-y-8">
          <SectionHeading
            eyebrow={publicContent.philosophy.eyebrow}
            title={publicContent.philosophy.title}
            description={publicContent.philosophy.text}
            numberBadge="02"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {publicContent.philosophy.principles.map((p) => (
              <div
                key={p}
                className="flex items-start gap-2.5 rounded-[12px] border border-[#E5E7EB] bg-white p-4"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                <span className="text-sm font-bold text-[#14265B]">{p}</span>
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {publicContent.coreValues.map((v) => (
              <Card key={v.id} className="bg-[#F5F6FA]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{v.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-[#64748B]">
                  {v.description}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Approach to Youth Development */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Our Approach"
            title="How Songa Approaches Youth Development"
            numberBadge="03"
          />
          <div className="grid gap-4 md:grid-cols-5">
            {publicContent.approachPillars.map((pillar) => (
              <Card key={pillar.title}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{pillar.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-[#64748B]">
                  {pillar.description}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Hidden Team / History placeholders behind content flags (Section 12.2) */}
        {publicContent.featureFlags.showHistorySection && (
          <section className="rounded-[12px] border border-[#E5E7EB] p-6">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Our Story
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Verified organizational history pending from Songa leadership.
            </p>
          </section>
        )}

        {publicContent.featureFlags.showTeamSection && (
          <section className="rounded-[12px] border border-[#E5E7EB] p-6">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Our Team
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Verified staff profiles pending from Songa leadership.
            </p>
          </section>
        )}

        {/* Our Programs links & Contact CTA */}
        <section className="rounded-[16px] bg-[#FDEEE3] p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <h2 className="font-serif text-2xl font-bold text-[#14265B]">
                Explore Our Programs or Connect With Us
              </h2>
              <p className="text-sm text-[#1E293B]">
                Based in {brandConfig.location} · Official email:{" "}
                {brandConfig.email}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {programs.map((program) => (
                <SecondaryButton key={program.id} asChild>
                  <Link href={`/programs/${program.slug}`}>
                    {program.shortName}
                  </Link>
                </SecondaryButton>
              ))}
              <PrimaryButton asChild>
                <Link href="/contact">Contact Us</Link>
              </PrimaryButton>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
