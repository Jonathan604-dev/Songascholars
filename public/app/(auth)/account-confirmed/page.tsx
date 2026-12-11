import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";

export default function AccountConfirmedPage() {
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
          Your demo applicant profile is active and signed in. You can now
          explore opportunities and begin an application draft.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <PrimaryButton asChild>
          <Link href="/applicant">Go to Applicant Dashboard</Link>
        </PrimaryButton>
        <SecondaryButton asChild>
          <Link href="/opportunities">Browse Opportunities</Link>
        </SecondaryButton>
      </div>
    </div>
  );
}
