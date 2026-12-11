"use client";

import * as React from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Input } from "@/components/ui/input";
import { authService } from "@/lib/services";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [requested, setRequested] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim().includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      await authService.requestPasswordReset(email);
      setRequested(true);
      toast.info("Password reset simulated (no email sent).");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Account Recovery (Demo)
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Reset your password
        </h1>
        <p className="text-sm text-[#64748B]">
          Enter your account email to simulate receiving a password reset link.
        </p>
      </div>

      {requested ? (
        <div className="space-y-4 rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-5 text-sm text-[#14265B]">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#D9702A]" />
            <div className="space-y-1">
              <p className="font-bold">
                In this demo no email is sent to {email}.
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
          <PrimaryButton type="submit" loading={submitting} className="w-full">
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
