"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { authService } from "@/lib/services";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = searchParams.get("userId");
  const email = searchParams.get("email");
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") ? rawNext : null;
  const [verifying, setVerifying] = React.useState(false);

  const handleSimulateVerify = async () => {
    if (!userId) {
      toast.error("No pending demo user ID found. Please register again.");
      return;
    }
    setVerifying(true);
    try {
      await authService.verifyEmail(userId);
      toast.success("Email verification simulated in this demo.");
      router.push(
        nextPath
          ? `/account-confirmed?next=${encodeURIComponent(nextPath)}`
          : "/account-confirmed"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not verify demo account."
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FDEEE3] text-[#D9702A]">
        <MailCheck className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Simulated Verification
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Verify your email address
        </h1>
        <p className="text-sm text-[#64748B]">
          {email ? (
            <>
              Account prepared for <strong className="text-[#14265B]">{email}</strong>.
            </>
          ) : (
            "Your demo applicant account has been created."
          )}
        </p>
      </div>

      <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-sm text-[#14265B]">
        <strong>In this demo no email is sent.</strong> Click below to simulate
        verifying your email.
      </div>

      <div className="flex flex-wrap gap-3">
        <PrimaryButton
          onClick={() => void handleSimulateVerify()}
          loading={verifying}
          disabled={!userId}
        >
          Simulate verifying email
        </PrimaryButton>
        <SecondaryButton asChild>
          <Link
            href={
              nextPath
                ? `/login?next=${encodeURIComponent(nextPath)}`
                : "/login"
            }
          >
            Back to Login
          </Link>
        </SecondaryButton>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[#64748B]">Loading...</div>}
    >
      <VerifyEmailContent />
    </React.Suspense>
  );
}
