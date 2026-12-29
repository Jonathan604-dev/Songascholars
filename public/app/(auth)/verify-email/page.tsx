"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { siteConfig } from "@/lib/config/site.config";
import { authService } from "@/lib/services";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = searchParams.get("userId");
  const email = searchParams.get("email");
  // Live: `token` arrives from the emailed link; `devToken` only in non-production (no SMTP needed)
  const token = searchParams.get("token");
  const devToken = searchParams.get("devToken");
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") ? rawNext : null;
  const isLive = !siteConfig.demoMode;
  const [verifying, setVerifying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const autoStartedRef = React.useRef(false);

  const confirmedHref = nextPath
    ? `/account-confirmed?next=${encodeURIComponent(nextPath)}`
    : "/account-confirmed";
  const loginHref = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login";

  const verify = React.useCallback(
    async (credential: string | null) => {
      if (!credential) {
        toast.error(
          isLive
            ? "This verification link is incomplete. Please use the link from your email."
            : "No pending user ID found. Please register again."
        );
        return;
      }
      setVerifying(true);
      setError(null);
      try {
        await authService.verifyEmail(credential);
        toast.success(isLive ? "Email verified." : "Email verification simulated here.");
        router.push(confirmedHref);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not verify account. The link may have expired."
        );
      } finally {
        setVerifying(false);
      }
    },
    [confirmedHref, isLive, router]
  );

  // Opening the emailed link verifies automatically
  React.useEffect(() => {
    if (!isLive || !token || autoStartedRef.current) return;
    const timer = setTimeout(() => {
      autoStartedRef.current = true;
      void verify(token);
    }, 0);
    return () => clearTimeout(timer);
  }, [isLive, token, verify]);

  return (
    <div className="space-y-6">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FDEEE3] text-[#D9702A]">
        <MailCheck className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          {isLive ? "Email Verification" : "Simulated Verification"}
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          {isLive && token
            ? error
              ? "We could not confirm your email"
              : "Verifying your email…"
            : "Verify your email address"}
        </h1>
        <p className="text-sm text-[#64748B]">
          {email ? (
            <>
              Account created for <strong className="text-[#14265B]">{email}</strong>.
            </>
          ) : isLive && token && error ? (
            "Your account is safe. Read what to do next below."
          ) : isLive && token ? (
            "Please wait while we confirm your email address."
          ) : (
            "Your applicant account has been created."
          )}
        </p>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[#B91C1C] bg-[#FEE2E2] p-4 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {isLive ? (
        !token && (
          <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-sm text-[#14265B]">
            We sent a verification link to your email. Open it to activate your
            account, then sign in. Check your spam folder if it doesn&apos;t arrive
            within a few minutes.
          </div>
        )
      ) : (
        <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-4 text-sm text-[#14265B]">
          <strong>here no email is sent.</strong> Click below to simulate
          verifying your email.
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!isLive && (
          <PrimaryButton
            onClick={() => void verify(userId)}
            loading={verifying}
            disabled={!userId}
          >
            Simulate verifying email
          </PrimaryButton>
        )}
        {isLive && token && error && (
          <PrimaryButton onClick={() => void verify(token)} loading={verifying}>
            Try again
          </PrimaryButton>
        )}
        {isLive && !token && devToken && (
          <PrimaryButton onClick={() => void verify(devToken)} loading={verifying}>
            Verify now (development only)
          </PrimaryButton>
        )}
        <SecondaryButton asChild>
          <Link href={loginHref}>Back to Login</Link>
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
