"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Info, Lock } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getDashboardBaseRoute } from "@/lib/config/roles.config";
import { DEMO_ACCOUNTS_LIST, DEMO_PASSWORD } from "@/lib/mock-data/users";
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

  const [demoOpen, setDemoOpen] = React.useState(true);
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
    setValue,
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

  const handleFillDemoAccount = (email: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", DEMO_PASSWORD, { shouldValidate: true });
    setFormError(null);
    toast.info(`Filled credentials for ${email} (in memory only).`);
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
          href="/register"
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Create an applicant account
        </Link>
      </p>

      {/* Collapsible Demo Accounts Panel (Section 7.2) */}
      <section className="rounded-[12px] border border-[#EF863E]/50 bg-[#F5F6FA]">
        <button
          type="button"
          onClick={() => setDemoOpen((v) => !v)}
          aria-expanded={demoOpen}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-[#14265B] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[#D9702A]" />
            <span>Demo accounts (10 fictional roles)</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${
              demoOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {demoOpen && (
          <div className="border-t border-[#E5E7EB] p-3 space-y-2">
            <p className="text-[11px] text-[#64748B]">
              Demo permission simulation – not production security. Click{" "}
              <strong>Fill</strong> to populate credentials in memory (never
              saved to storage).
            </p>
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {DEMO_ACCOUNTS_LIST.map((acc) => (
                <div
                  key={acc.userId}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#14265B]">
                        {acc.displayName}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        Fictional demo person
                      </Badge>
                    </div>
                    <p className="truncate text-[#64748B]">
                      {acc.email} · {acc.assignment}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleFillDemoAccount(acc.email)}
                  >
                    Fill
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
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
