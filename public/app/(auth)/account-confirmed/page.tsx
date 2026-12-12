"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";

function AccountConfirmedContent() {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") ? rawNext : null;

  return (
    <div className="space-y-6">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
        <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#15803D] uppercase">
          Demo Account Confirmed
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Welcome to Songa Scholars Foundation
        </h1>
        <p className="text-sm text-[#64748B]">
          {nextPath
            ? "Your demo applicant profile is active and signed in. You can now continue directly to your course application."
            : "Your demo applicant profile is active and signed in. You can now explore opportunities and begin an application draft."}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {nextPath ? (
          <>
            <PrimaryButton asChild>
              <Link href={nextPath}>Continue to Course Application</Link>
            </PrimaryButton>
            <SecondaryButton asChild>
              <Link href="/applicant">Go to Applicant Dashboard</Link>
            </SecondaryButton>
          </>
        ) : (
          <>
            <PrimaryButton asChild>
              <Link href="/applicant">Go to Applicant Dashboard</Link>
            </PrimaryButton>
            <SecondaryButton asChild>
              <Link href="/opportunities">Browse Opportunities</Link>
            </SecondaryButton>
          </>
        )}
      </div>
    </div>
  );
}

export default function AccountConfirmedPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[#64748B]">Loading...</div>}
    >
      <AccountConfirmedContent />
    </React.Suspense>
  );
}
