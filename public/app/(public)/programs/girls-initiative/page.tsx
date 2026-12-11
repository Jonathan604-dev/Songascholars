"use client";

import Link from "next/link";
import { Code2, ShoppingBag } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OpportunityCard } from "@/components/public/PublicCards";
import { useDemoStore } from "@/lib/store/demo-store";

const TYPICAL_CURRICULUM = [
  "HTML & Semantic Web Structure",
  "CSS & Responsive Design",
  "JavaScript Fundamentals",
  "Front-End Framework Basics",
  "Back-End Concepts & APIs",
  "Databases & Project Deployment",
];

export default function GirlsInitiativePage() {
  const { programs, activities, opportunities } = useDemoStore((s) => s.db);

  const program = programs.find((p) => p.slug === "girls-initiative");
  const progActivities = activities.filter(
    (a) => a.programId === program?.id
  );
  const relatedOpps = opportunities.filter(
    (o) => o.programId === program?.id && o.status !== "draft"
  );

  return (
    <main id="main-content">
      <section className="bg-[#14265B] py-16 text-white">
        <div className="mx-auto max-w-[1280px] space-y-6 px-4 sm:px-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Our Programs", href: "/programs" },
              { label: "Songa Girls Initiative" },
            ]}
            className="text-white/75 [&_a]:text-white [&_span]:text-white/90"
          />
          <Logo variant="full" tone="light" subBrand="girls-initiative" />
          <h1 className="font-serif text-3xl font-bold text-white sm:text-4xl">
            {program?.name ?? "Songa Girls Initiative"}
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
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Tech Sisters */}
          <Card className="border-t-4 border-t-[#EF863E]">
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold text-[#14265B]">
                  <Code2 className="h-5 w-5 text-[#EF863E]" />
                  <span>Tech Sisters</span>
                </span>
                <StatusBadge status="active" />
              </div>
              <CardTitle>Front-End & Back-End Web Development</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#1E293B]">
              <p>
                {progActivities.find((a) => a.id === "act_tech_sisters")
                  ?.description ??
                  "Front-end and back-end web development training for girls and young women."}
              </p>
              <div className="rounded-[12px] bg-[#F5F6FA] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#14265B] uppercase">
                    Typical Curriculum
                  </p>
                  <Badge variant="orange">Typical curriculum – to be confirmed</Badge>
                </div>
                <ul className="grid gap-1.5 sm:grid-cols-2 text-xs text-[#1E293B]">
                  {TYPICAL_CURRICULUM.map((topic) => (
                    <li key={topic} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#EF863E]" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          {/* Girls' Scrunchies Business */}
          <Card className="border-t-4 border-t-[#14265B]">
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold text-[#14265B]">
                  <ShoppingBag className="h-5 w-5 text-[#EF863E]" />
                  <span>Social Enterprise</span>
                </span>
                <StatusBadge status="active" />
              </div>
              <CardTitle>Girls&apos; Scrunchies Business</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#1E293B]">
              <p>
                A side project supporting Songa&apos;s financial sustainability
                while helping young women build practical enterprise,
                collaboration, and customer skills.
              </p>
              <p className="text-xs text-[#64748B]">
                Every scrunchie order enquiry helps sustain Songa Girls
                Initiative activities in Kigali.
              </p>
              <SecondaryButton asChild>
                <Link href="/shop">Visit Scrunchies Shop</Link>
              </SecondaryButton>
            </CardContent>
          </Card>
        </section>

        {/* Related Opportunities */}
        <section className="space-y-6">
          <SectionHeading
            eyebrow="Opportunities"
            title="Girls Initiative Openings"
          />
          <div className="grid gap-6 md:grid-cols-3">
            {relatedOpps.map((opp) => (
              <OpportunityCard key={opp.id} opportunity={opp} program={program} />
            ))}
          </div>
          <PrimaryButton asChild>
            <Link href="/opportunities">Apply Through Opportunities</Link>
          </PrimaryButton>
        </section>
      </div>
    </main>
  );
}
