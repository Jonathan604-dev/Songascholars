"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useDemoStore } from "@/lib/store/demo-store";

export default function ProgramsOverviewPage() {
  const { publicContent, programs, activities } = useDemoStore((s) => s.db);

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-14 px-4 sm:px-6">
        <PageHeader
          title="Our Programs"
          description="Songa Scholars Foundation addresses youth opportunity gaps through two dedicated programs in Kigali, Rwanda."
        />

        {/* Problem -> Solution */}
        <section className="grid gap-6 rounded-[16px] bg-[#14265B] p-8 text-white md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              The Challenge
            </p>
            <h2 className="font-serif text-2xl font-bold text-white">
              Potential Alone Is Not Enough Without Preparation
            </h2>
            <p className="text-sm text-white/85">
              {publicContent.aboutStrip.whyWeExist.body}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              Our Response
            </p>
            <h2 className="font-serif text-2xl font-bold text-white">
              Preparation Before Opportunity
            </h2>
            <p className="text-sm text-white/85">
              {publicContent.philosophy.text}
            </p>
          </div>
        </section>

        {/* Detailed Program Cards */}
        <section className="grid gap-6 lg:grid-cols-2">
          {programs.map((program) => (
            <Card key={program.id} className="border-t-4 border-t-[#EF863E]">
              <CardHeader className="space-y-2">
                <Badge variant="orange" className="w-fit">
                  {program.audience}
                </Badge>
                <CardTitle className="text-2xl">{program.name}</CardTitle>
                <p className="text-sm font-bold text-[#1F3A7A]">
                  {program.mission}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-[#1E293B]">{program.description}</p>
                <PrimaryButton asChild>
                  <Link href={`/programs/${program.slug}`}>
                    Explore {program.shortName}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </PrimaryButton>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Audience Comparison */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Who Each Program Serves"
            title="Program Comparison"
          />
          <div className="grid gap-4 md:grid-cols-2">
            {programs.map((program) => (
              <div
                key={program.id}
                className="rounded-[12px] border border-[#E5E7EB] bg-[#F5F6FA] p-6 space-y-2"
              >
                <h3 className="font-serif text-lg font-bold text-[#14265B]">
                  {program.name}
                </h3>
                <p className="text-sm font-bold text-[#D9702A]">
                  Audience: {program.audience}
                </p>
                <p className="text-sm text-[#1E293B]">{program.mission}</p>
              </div>
            ))}
          </div>
        </section>

        {/* All Activities */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Activities"
            title="Active & Planned 2027 Activities"
            description="Activities planned for 2027 are clearly marked and accept interest notifications rather than applications."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activities.map((activity) => {
              const parent = programs.find((p) => p.id === activity.programId);
              return (
                <Card key={activity.id}>
                  <CardHeader className="space-y-2 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#64748B]">
                        {parent?.shortName}
                      </span>
                      <StatusBadge
                        status={
                          activity.status === "planned" ? "planned" : activity.status
                        }
                      />
                    </div>
                    <CardTitle className="text-lg">{activity.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-[#64748B]">
                    {activity.description}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[#FDEEE3] p-8">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Ready to explore open cohorts?
            </h2>
            <p className="text-sm text-[#1E293B]">
              Browse active opportunities or register your interest for 2027.
            </p>
          </div>
          <div className="flex gap-3">
            <PrimaryButton asChild>
              <Link href="/opportunities">View Opportunities</Link>
            </PrimaryButton>
            <SecondaryButton asChild>
              <Link href="/contact">Ask a Question</Link>
            </SecondaryButton>
          </div>
        </div>
      </div>
    </main>
  );
}
