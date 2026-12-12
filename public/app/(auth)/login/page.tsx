"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthBackButton } from "@/components/auth/AuthBackButton";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getDashboardBaseRoute } from "@/lib/config/roles.config";
import { authService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { loginSchema } from "@/lib/validations";

type LoginFormValues = z.input<typeof loginSchema>;

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");

  const session = useDemoStore((s) => s.session);
  const loginLockedUntil = useDemoStore((s) => s.loginLockedUntil);
  const failedLoginAttempts = useDemoStore((s) => s.failedLoginAttempts);

  const [formError, setFormError] = React.useState<string | null>(null);
  const [nowTick, setNowTick] = React.useState(() => Date.now());

  // Redirect if already authenticated
  React.useEffect(() => {
    if (session?.role) {
      router.replace(getDashboardBaseRoute(session.role));
    }
  }, [session, router]);

  React.useEffect(() => {
    if (!loginLockedUntil || loginLockedUntil <= Date.now()) return;
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [loginLockedUntil]);

  const remainingLockSeconds =
    loginLockedUntil && loginLockedUntil > nowTick
      ? Math.ceil((loginLockedUntil - nowTick) / 1000)
      : 0;

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      const createdSession = await authService.login(
        values.email,
        values.password,
        Boolean(values.rememberMe)
      );
      toast.success("Signed in to Songa demo session.");
      const base = getDashboardBaseRoute(createdSession.role);
      const safeNext =
        nextPath && nextPath.startsWith(base) ? nextPath : base;
      router.push(safeNext);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Email or password is incorrect"
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Portal Access
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Sign in to Songa
        </h1>
        <p className="text-sm text-[#64748B]">
          Access your applicant, participant, mentor, or staff dashboard.
        </p>
      </div>

      {nextPath && nextPath.startsWith("/") && (
        <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-3.5 text-xs text-[#14265B]">
          <p className="font-bold">Account required to start your course</p>
          <p className="mt-1 text-[#1E293B]">
            Please sign in or{" "}
            <Link
              href={`/register?next=${encodeURIComponent(nextPath)}`}
              className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
            >
              create an applicant account
            </Link>{" "}
            so you can apply and take the course inside your account.
          </p>
        </div>
      )}

      {remainingLockSeconds > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3 text-xs font-bold text-[#B91C1C]"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Demo lockout active after {failedLoginAttempts} failed attempts. Try
            again in {remainingLockSeconds}s.
          </span>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3 text-sm font-bold text-[#B91C1C]"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          id="login-email"
          label="Email address"
          required
          error={errors.email?.message}
        >
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...register("email")}
          />
        </FormField>

        <FormField
          id="login-password"
          label="Password"
          required
          error={errors.password?.message}
        >
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </FormField>

        <div className="flex items-center justify-between gap-2">
          <Controller
            name="rememberMe"
            control={control}
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="remember-me"
                  checked={Boolean(field.value)}
                  onCheckedChange={(v) => field.onChange(Boolean(v))}
                />
                <label
                  htmlFor="remember-me"
                  className="text-xs font-medium text-[#1E293B] cursor-pointer"
                >
                  Remember me (30 days in demo storage)
                </label>
              </div>
            )}
          />
          <Link
            href="/forgot-password"
            className="text-xs font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
          >
            Forgot password?
          </Link>
        </div>

        <PrimaryButton
          type="submit"
          loading={isSubmitting}
          disabled={remainingLockSeconds > 0}
          className="w-full"
        >
          Sign in
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-[#64748B]">
        New to Songa?{" "}
        <Link
          href={
            nextPath && nextPath.startsWith("/")
              ? `/register?next=${encodeURIComponent(nextPath)}`
              : "/register"
          }
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Create an applicant account
        </Link>
      </p>

      <div className="pt-2">
        <AuthBackButton variant="full-button" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[#64748B]">Loading sign in...</div>}
    >
      <LoginPageContent />
    </React.Suspense>
  );
}
