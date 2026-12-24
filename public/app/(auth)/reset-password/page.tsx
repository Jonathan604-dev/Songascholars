"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { siteConfig } from "@/lib/config/site.config";
import { authService } from "@/lib/services";
import { usePageReady } from "@/lib/use-page-ready";
import { passwordSchema } from "@/lib/validations";

function ResetPasswordContent() {
  const pageReady = usePageReady();
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") ?? "";
  const token = searchParams.get("token") ?? "";
  const isLive = !siteConfig.demoMode;

  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Password is too weak.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    if (isLive && !token) {
      setError("This reset link is incomplete. Please request a new one.");
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword(isLive ? token : email, password);
      toast.success(
        isLive
          ? "Password updated. You can now sign in."
          : "Password updated locally memory (simulated). You can now sign in."
      );
      router.push("/login");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reset password. The link may have expired."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Reset Password
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Choose a new password
        </h1>
        {email && (
          <p className="text-sm text-[#64748B]">
            Resetting account for <strong className="text-[#14265B]">{email}</strong>.
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3 text-xs font-bold text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField id="rp-pass" label="New password" required>
          <PasswordInput
            id="rp-pass"
            showStrengthMeter
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
        <FormField id="rp-confirm" label="Confirm new password" required>
          <PasswordInput
            id="rp-confirm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </FormField>

        <PrimaryButton
          type="submit"
          loading={submitting}
          disabled={!pageReady}
          className="w-full"
        >
          Update Password
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-[#64748B]">
        <Link
          href="/login"
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Back to Sign in
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[#64748B]">Loading...</div>}
    >
      <ResetPasswordContent />
    </React.Suspense>
  );
}
