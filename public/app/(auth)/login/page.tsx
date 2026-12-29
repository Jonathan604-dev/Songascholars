"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiClientError } from "@/lib/api/client";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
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
import { usePageReady } from "@/lib/use-page-ready";
import { useDemoStore } from "@/lib/store/demo-store";
import { loginSchema } from "@/lib/validations";

type LoginFormValues = z.input<typeof loginSchema>;

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const pageReady = usePageReady();

  const session = useDemoStore((s) => s.session);
  const loginLockedUntil = useDemoStore((s) => s.loginLockedUntil);
  const failedLoginAttempts = useDemoStore((s) => s.failedLoginAttempts);

  const [formError, setFormError] = React.useState<string | null>(null);
  const [nowTick, setNowTick] = React.useState(() => Date.now());

  // Redirect if already authenticated
  React.useEffect(() => {
    if (session?.role) {
      const store = useDemoStore.getState();
      const activeUser = store.db.users.find((u) => u.id === session.userId);
      router.replace(
        getDashboardBaseRoute(session.role, activeUser, store.db.programs)
      );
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
      toast.success("Signed in successfully.");
      const store = useDemoStore.getState();
      const activeUser = store.db.users.find(
        (u) => u.id === createdSession.userId
      );
      const base = getDashboardBaseRoute(
        createdSession.role,
        activeUser,
        store.db.programs
      );
      const safeNext =
        nextPath && nextPath.startsWith(base) ? nextPath : base;
      router.push(safeNext);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError && err.status === 401
          ? `${err.message}. After several wrong tries the account closes for 15 minutes. You can wait, or choose “Forgot password?”.`
          : err instanceof Error
            ? err.message
            : "Email or password is incorrect"
      );
    }
  };

  const registerHref =
    nextPath && nextPath.startsWith("/")
      ? `/register?next=${encodeURIComponent(nextPath)}`
      : "/register";

  return (
    <div className="overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-[0_14px_38px_rgba(20,38,91,0.10)]">
      {/* Bold Navy Card Header */}
      <div className="bg-[#14265B] px-6 py-5 text-white border-b-4 border-[#EF863E]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EF863E] text-[#14265B]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold tracking-[0.16em] text-[#EF863E] uppercase">
              Welcome Back
            </p>
            <h1 className="font-serif text-[22px] leading-tight font-bold text-white">
              Sign in to Songa
            </h1>
          </div>
        </div>
        <p className="mt-2 text-xs text-white/80">
          Continue your learning and impact journey.
        </p>
      </div>

      <div className="p-6 space-y-4">
        {/* Lockout Alert */}
        {remainingLockSeconds > 0 && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]"
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Account locked after {failedLoginAttempts} attempts. Retry in{" "}
              {remainingLockSeconds}s.
            </span>
          </div>
        )}

        {/* Form Error Alert */}
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Sign In Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-3.5"
          noValidate
        >
          <FormField
            id="login-email"
            label="Email address"
            required
            error={errors.email?.message}
          >
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#14265B]/60" />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@songascholars.org"
                className="h-10 pl-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                {...register("email")}
              />
            </div>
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
                  className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </FormField>

          <div className="flex items-center justify-between gap-2 pt-0.5">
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
                    className="text-xs font-medium text-[#334155] cursor-pointer select-none"
                  >
                    Remember me
                  </label>
                </div>
              )}
            />
            <Link
              href="/forgot-password"
              className="inline-flex items-center pointer-coarse:min-h-10 text-xs font-bold text-[#14265B] hover:text-[#D9702A] transition-colors"
            >
              Forgot password?
            </Link>
          </div>

          <PrimaryButton
            type="submit"
            loading={isSubmitting}
            disabled={!pageReady || remainingLockSeconds > 0}
            className="h-11 w-full rounded-[10px] text-sm font-bold shadow-sm"
          >
            <span className="inline-flex items-center justify-center gap-2">
              <span>Sign in</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </span>
          </PrimaryButton>
        </form>

        {/* Divider */}
        <div className="relative py-0.5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#E2E8F0]" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 font-medium text-[#64748B]">
              New to Songa?
            </span>
          </div>
        </div>

        {/* Secondary CTA */}
        <Link
          href={registerHref}
          className="flex items-center justify-center gap-2 h-10 w-full rounded-[10px] border-2 border-[#14265B] bg-[#EEF2FF] px-4 text-sm font-bold text-[#14265B] hover:bg-[#14265B] hover:text-white transition-colors"
        >
          <UserPlus className="h-4 w-4 text-[#EF863E]" />
          <span>Create an account</span>
        </Link>

        {/* Mobile Back & Security Line */}
        <div className="space-y-2">
          <div className="lg:hidden">
            <AuthBackButton variant="full-button" />
          </div>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
            <Lock className="h-3.5 w-3.5 text-[#14265B]" />
            <span>Secure, encrypted portal</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-8 text-sm text-[#64748B] shadow-sm">
          Loading sign in...
        </div>
      }
    >
      <LoginPageContent />
    </React.Suspense>
  );
}
