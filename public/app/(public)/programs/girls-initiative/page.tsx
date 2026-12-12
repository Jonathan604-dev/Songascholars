"use client";

import Link from "next/link";
import { Code2, ShoppingBag } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { ProgramCourseShowcase } from "@/components/public/ProgramCourseShowcase";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const TYPICAL_CURRICULUM = [
  "HTML & Semantic Web Structure",
  "CSS & Responsive Design",
  "JavaScript Fundamentals",
  "Front-End Framework Basics",
  "Back-End Concepts & APIs",
  "Databases & Project Deployment",
];

export default function GirlsInitiativePage() {
  return (
    <ProgramCourseShowcase
      programSlug="girls-initiative"
      defaultTitle="Songa Girls Initiative"
      breadcrumbLabel="Songa Girls Initiative"
      coursesHeadingTitle="Available Girls Initiative Courses"
      coursesHeadingDescription="Select View Details on any course posted by Songa administration to inspect full eligibility, curriculum, cohorts, and requirements, or click Apply to Start to begin your application."
      heroExtraAction={
        <SecondaryButton tone="light" asChild>
          <Link href="/shop">Visit Scrunchies Shop</Link>
        </SecondaryButton>
      }
      highlightSection={
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Tech Sisters Curriculum Highlights */}
          <Card className="border-t-4 border-t-[#EF863E] bg-[#F5F6FA]">
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold text-[#14265B]">
                  <Code2 className="h-5 w-5 text-[#EF863E]" aria-hidden="true" />
                  <span>Tech Sisters Track</span>
                </span>
                <Badge variant="orange">Typical curriculum – to be confirmed</Badge>
              </div>
              <CardTitle className="text-xl text-[#14265B]">
                Front-End &amp; Back-End Web Development Focus
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-[#1E293B]">
              <p className="text-[#475569]">
                Hands-on digital training building confidence, real coding
                projects, and supportive peer mentorship for girls and young
                women.
              </p>
              <ul className="grid gap-2 sm:grid-cols-2 text-xs text-[#1E293B]">
                {TYPICAL_CURRICULUM.map((topic) => (
                  <li key={topic} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#EF863E]" />
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Girls' Scrunchies Business */}
          <Card className="border-t-4 border-t-[#14265B] bg-[#E6EAF4]">
            <CardHeader className="space-y-2">
              <span className="inline-flex items-center gap-2 font-bold text-[#14265B]">
                <ShoppingBag className="h-5 w-5 text-[#EF863E]" aria-hidden="true" />
                <span>Social Enterprise</span>
              </span>
              <CardTitle className="text-xl text-[#14265B]">
                Girls&apos; Scrunchies Business
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[#1E293B]">
              <p>
                A side project supporting Songa&apos;s financial sustainability
                while helping young women build practical enterprise,
                collaboration, and customer skills.
              </p>
              <PrimaryButton asChild>
                <Link href="/shop">Visit Scrunchies Shop</Link>
              </PrimaryButton>
            </CardContent>
          </Card>
        </section>
      }
    />
  );
}
