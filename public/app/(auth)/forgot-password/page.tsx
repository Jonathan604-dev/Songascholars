"use client";

import * as React from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Input } from "@/components/ui/input";
import { siteConfig } from "@/lib/config/site.config";
import { authService } from "@/lib/services";
import { usePageReady } from "@/lib/use-page-ready";

export default function ForgotPasswordPage() {
  const pageReady = usePageReady();
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [requested, setRequested] = React.useState(false);
  const [devResetToken, setDevResetToken] = React.useState<string | null>(null);
  const isLive = !siteConfig.demoMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim().includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.requestPasswordReset(email);
      setDevResetToken(res.devResetToken ?? null);
      setRequested(true);
      if (!isLive) toast.info("Password reset simulated (no email sent).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request a reset right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Account Recovery
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Reset your password
        </h1>
        <p className="text-sm text-[#64748B]">
          {isLive
            ? "Enter your account email and we'll send you a link to choose a new password."
            : "Enter your account email to simulate receiving a password reset link."}
        </p>
      </div>

      {requested && isLive ? (
        <div className="space-y-4 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-5 text-sm text-[#14265B]">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#D9702A]" />
            <div className="space-y-1">
              <p className="font-bold">Check your inbox.</p>
              <p className="text-xs">
                If an active account exists for {email}, we&apos;ve sent a link to
                reset your password. The link expires soon, so use it promptly.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {devResetToken && (
              <PrimaryButton size="sm" asChild>
                <Link href={`/reset-password?token=${encodeURIComponent(devResetToken)}`}>
                  Open reset link (development only)
                </Link>
              </PrimaryButton>
            )}
            <SecondaryButton size="sm" asChild>
              <Link href="/login">Return to Login</Link>
            </SecondaryButton>
          </div>
        </div>
      ) : requested ? (
        <div className="space-y-4 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-5 text-sm text-[#14265B]">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#D9702A]" />
            <div className="space-y-1">
              <p className="font-bold">
                here no email is sent to {email}.
              </p>
              <p className="text-xs">
                Use the button below to simulate opening the reset link from your
                inbox.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton size="sm" asChild>
              <Link href={`/reset-password?email=${encodeURIComponent(email)}`}>
                Simulate opening the reset link
              </Link>
            </PrimaryButton>
            <SecondaryButton size="sm" asChild>
              <Link href="/login">Return to Login</Link>
            </SecondaryButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField
            id="fp-email"
            label="Email address"
            required
            error={error ?? undefined}
          >
            <Input
              id="fp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </FormField>
          <PrimaryButton
            type="submit"
            loading={submitting}
            disabled={!pageReady}
            className="w-full"
          >
            Continue
          </PrimaryButton>
        </form>
      )}

      <p className="text-center text-sm text-[#64748B]">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
