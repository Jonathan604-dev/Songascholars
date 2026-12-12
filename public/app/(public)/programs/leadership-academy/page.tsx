"use client";

import Link from "next/link";
import { School } from "lucide-react";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { ProgramCourseShowcase } from "@/components/public/ProgramCourseShowcase";

export default function LeadershipAcademyPage() {
  return (
    <ProgramCourseShowcase
      programSlug="leadership-academy"
      defaultTitle="Songa Leadership Academy"
      breadcrumbLabel="Songa Leadership Academy"
      coursesHeadingTitle="Available Leadership Academy Courses"
      coursesHeadingDescription="Select View Details on any course posted by Songa administration to inspect full eligibility, curriculum, cohorts, and requirements, or click Apply to Start to begin your application."
      highlightSection={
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
      }
    />
  );
}
