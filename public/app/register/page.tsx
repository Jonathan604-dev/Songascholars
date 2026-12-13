"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronsUpDown,
  Lock,
  Mail,
  MapPin,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthBackButton } from "@/components/auth/AuthBackButton";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Logo } from "@/components/shared/Logo";
import { FormField } from "@/components/forms/FormField";
import { PasswordInput } from "@/components/auth/PasswordStrengthInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { brandConfig } from "@/lib/config/brand.config";
import { authService } from "@/lib/services";
import { ALL_COUNTRIES } from "@/lib/utils/countries";
import { calculateAge } from "@/lib/utils/formatters";
import { cn } from "@/lib/utils/cn";
import { registerSchema } from "@/lib/validations";

type RegisterFormValues = z.input<typeof registerSchema>;

function RegisterPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") ? rawNext : null;
  const [countryOpen, setCountryOpen] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      countryCode: brandConfig.defaultCountryCode,
      phoneNumber: "",
      country: "Rwanda",
      dateOfBirth: "",
      password: "",
      confirmPassword: "",
      acceptPrivacyAndTerms: false,
      newsletterOptIn: false,
    },
  });

  const dobValue = watch("dateOfBirth");
  const age = calculateAge(dobValue);
  const isUnder15 = age !== null && age < brandConfig.ageRange.min;
  const isMinor =
    age !== null &&
    age >= brandConfig.ageRange.min &&
    age <= brandConfig.ageRange.minorUpperBound;
  const isOver35 = age !== null && age > brandConfig.ageRange.max;

  const loginHref = nextPath
    ? `/login?next=${encodeURIComponent(nextPath)}`
    : "/login";

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    const parsed = registerSchema.parse(values);
    try {
      const created = await authService.register({
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        email: parsed.email,
        phone: `${parsed.countryCode}${parsed.phoneNumber.replace(/\s+/g, "")}`,
        country: parsed.country,
        dateOfBirth: parsed.dateOfBirth,
        password: parsed.password,
        guardian: isMinor ? parsed.guardian : undefined,
        newsletterOptIn: Boolean(parsed.newsletterOptIn),
      });
      if (created.status === "active") {
        toast.success("Account created! Welcome to Songa Scholars.");
        router.push(nextPath || "/applicant/courses");
        return;
      }

      toast.success("Account created. Please verify your email.");
      const nextParam = nextPath
        ? `&next=${encodeURIComponent(nextPath)}`
        : "";
      router.push(
        `/verify-email?userId=${encodeURIComponent(
          created.id
        )}&email=${encodeURIComponent(created.email)}${nextParam}`
      );
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Could not complete registration."
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF7F0]">
      {/* Dedicated Standalone Top Navigation Bar */}
      <header className="sticky top-0 z-20 bg-[#14265B] text-white border-b-2 border-[#EF863E]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <Logo variant="full" tone="light" href="/" />
            <AuthBackButton variant="pill-on-dark" />
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline text-xs text-white/75">
              Already registered?
            </span>
            <Link
              href={loginHref}
              className="inline-flex items-center justify-center rounded-full bg-[#EF863E] px-4 py-1.5 text-xs font-bold text-[#14265B] hover:bg-[#F39A5B] transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Main Centered Standalone Registration Container */}
      <main
        id="main-content"
        className="flex-1 flex flex-col justify-center px-4 py-6 sm:px-6 sm:py-8"
      >
        <div className="mx-auto w-full max-w-[680px]">
          <div className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_14px_40px_rgba(20,38,91,0.10)]">
            {/* Card Header */}
            <div className="bg-[#14265B] px-5 py-5 sm:px-8 text-white border-b-4 border-[#EF863E]">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#EF863E] text-[#14265B]">
                  <UserPlus className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold tracking-[0.16em] text-[#EF863E] uppercase">
                    Applicant Registration
                  </p>
                  <h1 className="font-serif text-[22px] sm:text-[26px] leading-tight font-bold text-white">
                    Create your Songa account
                  </h1>
                </div>
              </div>
              <p className="mt-2 text-xs sm:text-sm text-white/80">
                Begin your journey — open to young Africans aged 15–35 ready to
                prepare before opportunity.
              </p>
            </div>

            {/* Registration Form Body */}
            <div className="p-5 sm:p-8 space-y-4">
              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              <form
                onSubmit={handleSubmit(onSubmit)}
                className="space-y-4"
                noValidate
              >
                {/* Row 1: First + Last name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="reg-first"
                    label="First name"
                    required
                    error={errors.firstName?.message}
                  >
                    <Input
                      id="reg-first"
                      {...register("firstName")}
                      placeholder="Aline"
                      className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                    />
                  </FormField>
                  <FormField
                    id="reg-last"
                    label="Last name"
                    required
                    error={errors.lastName?.message}
                  >
                    <Input
                      id="reg-last"
                      {...register("lastName")}
                      placeholder="Uwase"
                      className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                    />
                  </FormField>
                </div>

                {/* Row 2: Email + Date of birth */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="reg-email"
                    label="Email address"
                    required
                    error={errors.email?.message}
                  >
                    <Input
                      id="reg-email"
                      type="email"
                      {...register("email")}
                      placeholder="you@example.com"
                      className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                    />
                  </FormField>

                  <FormField
                    id="reg-dob"
                    label="Date of birth"
                    required
                    error={errors.dateOfBirth?.message}
                  >
                    <Input
                      id="reg-dob"
                      type="date"
                      {...register("dateOfBirth")}
                      className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                    />
                  </FormField>
                </div>

                {/* Row 3: Country + Phone number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="reg-country"
                    label="Country"
                    required
                    error={errors.country?.message}
                  >
                    <Controller
                      name="country"
                      control={control}
                      render={({ field }) => (
                        <Popover
                          open={countryOpen}
                          onOpenChange={setCountryOpen}
                        >
                          <PopoverTrigger asChild>
                            <Button
                              id="reg-country"
                              type="button"
                              variant="outline"
                              role="combobox"
                              aria-expanded={countryOpen}
                              className="h-10 w-full justify-between rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] font-normal hover:bg-white"
                            >
                              <span className="truncate">
                                {field.value || "Select country"}
                              </span>
                              <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#64748B]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-[280px] p-0"
                            align="start"
                          >
                            <Command>
                              <CommandInput placeholder="Search African countries..." />
                              <CommandList>
                                <CommandEmpty>No country found.</CommandEmpty>
                                <CommandGroup heading="African Countries & Other">
                                  {ALL_COUNTRIES.map((c) => (
                                    <CommandItem
                                      key={c.iso2}
                                      value={c.name}
                                      onSelect={() => {
                                        field.onChange(c.name);
                                        setValue("countryCode", c.dialCode);
                                        setCountryOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "h-4 w-4",
                                          field.value === c.name
                                            ? "opacity-100 text-[#14265B]"
                                            : "opacity-0"
                                        )}
                                      />
                                      <span>{c.name}</span>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      )}
                    />
                  </FormField>

                  <FormField
                    id="reg-phone"
                    label="Phone number"
                    required
                    error={errors.phoneNumber?.message}
                  >
                    <div className="flex gap-2">
                      <Controller
                        name="countryCode"
                        control={control}
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger className="h-10 w-[108px] shrink-0 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ALL_COUNTRIES.map((c) => (
                                <SelectItem
                                  key={`${c.iso2}-${c.dialCode}`}
                                  value={c.dialCode}
                                >
                                  {c.iso2} ({c.dialCode})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <Input
                        id="reg-phone"
                        type="tel"
                        placeholder="788123456"
                        className="h-10 min-w-0 flex-1 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                        {...register("phoneNumber")}
                      />
                    </div>
                  </FormField>
                </div>

                {isUnder15 && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3.5 text-xs text-[#1E293B]"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                    <div>
                      <p className="font-bold text-[#B91C1C]">
                        Registration is currently for ages 15–35.
                      </p>
                      <p className="mt-0.5">
                        Questions? Email{" "}
                        <a
                          href={`mailto:${brandConfig.email}`}
                          className="font-bold underline"
                        >
                          {brandConfig.email}
                        </a>
                        .
                      </p>
                    </div>
                  </div>
                )}

                {isOver35 && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-[10px] border border-[#EF863E] bg-[#FDEEE3] p-3.5 text-xs text-[#14265B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9702A]" />
                    <span>
                      You are welcome to register, though core scholar programs
                      target ages 15–35.
                    </span>
                  </div>
                )}

                {/* Guardian Consent Section for ages 15-17 */}
                {isMinor && (
                  <section className="space-y-3 rounded-[12px] border-2 border-[#EF863E] bg-[#FDEEE3]/60 p-4">
                    <div>
                      <p className="text-[10px] font-bold tracking-wider text-[#D9702A] uppercase">
                        Safeguarding · Ages 15–17
                      </p>
                      <h2 className="font-serif text-base font-bold text-[#14265B]">
                        Parent or Guardian Consent
                      </h2>
                      <p className="text-xs text-[#1E293B]">
                        Because you are {age}, parent or guardian details are
                        required.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        id="guard-name"
                        label="Guardian full name"
                        required
                        error={errors.guardian?.guardianName?.message}
                      >
                        <Input
                          id="guard-name"
                          {...register("guardian.guardianName")}
                          placeholder="Full name"
                          className="h-9.5 rounded-[8px] bg-white"
                        />
                      </FormField>
                      <FormField
                        id="guard-rel"
                        label="Relationship"
                        required
                        error={errors.guardian?.relationship?.message}
                      >
                        <Input
                          id="guard-rel"
                          {...register("guardian.relationship")}
                          placeholder="Mother, Father, Guardian"
                          className="h-9.5 rounded-[8px] bg-white"
                        />
                      </FormField>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        id="guard-phone"
                        label="Guardian phone"
                        required
                        error={errors.guardian?.guardianPhone?.message}
                      >
                        <Input
                          id="guard-phone"
                          {...register("guardian.guardianPhone")}
                          placeholder="+250 7XX XXX XXX"
                          className="h-9.5 rounded-[8px] bg-white"
                        />
                      </FormField>
                      <FormField
                        id="guard-email"
                        label="Guardian email (optional)"
                        error={errors.guardian?.guardianEmail?.message}
                      >
                        <Input
                          id="guard-email"
                          type="email"
                          {...register("guardian.guardianEmail")}
                          placeholder="guardian@example.com"
                          className="h-9.5 rounded-[8px] bg-white"
                        />
                      </FormField>
                    </div>

                    <div className="space-y-1">
                      <Controller
                        name="guardian.consentGiven"
                        control={control}
                        render={({ field }) => (
                          <div className="flex items-start gap-2">
                            <Checkbox
                              id="guard-consent"
                              checked={Boolean(field.value)}
                              onCheckedChange={(v) => field.onChange(Boolean(v))}
                              className="mt-0.5"
                            />
                            <label
                              htmlFor="guard-consent"
                              className="text-xs font-bold text-[#14265B] cursor-pointer"
                            >
                              I confirm my parent or guardian has agreed to me
                              registering and applying.
                            </label>
                          </div>
                        )}
                      />
                      {errors.guardian?.consentGiven?.message && (
                        <p className="text-xs font-bold text-[#B91C1C]">
                          {errors.guardian.consentGiven.message}
                        </p>
                      )}
                    </div>
                  </section>
                )}

                {/* Row 4: Passwords */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="reg-pass"
                    label="Password"
                    required
                    error={errors.password?.message}
                  >
                    <Controller
                      name="password"
                      control={control}
                      render={({ field }) => (
                        <PasswordInput
                          id="reg-pass"
                          showStrengthMeter
                          autoComplete="new-password"
                          placeholder="Create password"
                          className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                        />
                      )}
                    />
                  </FormField>

                  <FormField
                    id="reg-confirm"
                    label="Confirm password"
                    required
                    error={errors.confirmPassword?.message}
                  >
                    <Controller
                      name="confirmPassword"
                      control={control}
                      render={({ field }) => (
                        <PasswordInput
                          id="reg-confirm"
                          autoComplete="new-password"
                          placeholder="Repeat password"
                          className="h-10 rounded-[10px] border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#14265B]"
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                        />
                      )}
                    />
                  </FormField>
                </div>

                {/* Legal & Newsletter consents */}
                <div className="space-y-2.5 pt-1">
                  <div className="space-y-1">
                    <Controller
                      name="acceptPrivacyAndTerms"
                      control={control}
                      render={({ field }) => (
                        <div className="flex items-start gap-2">
                          <Checkbox
                            id="reg-terms"
                            checked={Boolean(field.value)}
                            onCheckedChange={(v) => field.onChange(Boolean(v))}
                            className="mt-0.5"
                          />
                          <label
                            htmlFor="reg-terms"
                            className="text-xs text-[#1E293B] cursor-pointer"
                          >
                            I agree to the{" "}
                            <Link
                              href="/privacy"
                              className="font-bold text-[#14265B] underline decoration-[#EF863E]"
                            >
                              Privacy Notice
                            </Link>{" "}
                            and{" "}
                            <Link
                              href="/terms"
                              className="font-bold text-[#14265B] underline decoration-[#EF863E]"
                            >
                              Terms of Use
                            </Link>
                            .
                          </label>
                        </div>
                      )}
                    />
                    {errors.acceptPrivacyAndTerms?.message && (
                      <p className="text-xs font-bold text-[#B91C1C]">
                        {errors.acceptPrivacyAndTerms.message}
                      </p>
                    )}
                  </div>

                  <Controller
                    name="newsletterOptIn"
                    control={control}
                    render={({ field }) => (
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="reg-newsletter"
                          checked={Boolean(field.value)}
                          onCheckedChange={(v) => field.onChange(Boolean(v))}
                          className="mt-0.5"
                        />
                        <label
                          htmlFor="reg-newsletter"
                          className="text-xs text-[#64748B] cursor-pointer"
                        >
                          Send me updates about Songa opportunities (optional).
                        </label>
                      </div>
                    )}
                  />
                </div>

                <PrimaryButton
                  type="submit"
                  loading={isSubmitting}
                  disabled={isUnder15}
                  className="h-11 w-full rounded-[10px] text-sm font-bold shadow-sm"
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <span>Create Account</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </span>
                </PrimaryButton>
              </form>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
                <p className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#14265B]" />
                  <span>Protected by encrypted sessions</span>
                </p>
                <p>
                  Already have an account?{" "}
                  <Link
                    href={loginHref}
                    className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4 hover:text-[#D9702A]"
                  >
                    Sign in
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-3 px-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
            {brandConfig.email}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
            {brandConfig.location}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF7F0] text-sm text-[#64748B]">
          Loading registration...
        </div>
      }
    >
      <RegisterPageContent />
    </React.Suspense>
  );
}
