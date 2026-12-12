"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Check, ChevronsUpDown, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthBackButton } from "@/components/auth/AuthBackButton";
import { PrimaryButton } from "@/components/shared/ActionButtons";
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
      toast.success("Demo account created. Please simulate email verification.");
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
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-[#D9702A] uppercase">
          Applicant Registration
        </p>
        <h1 className="font-serif text-3xl font-bold text-[#14265B]">
          Create your Songa account
        </h1>
        <p className="text-sm text-[#64748B]">
          For young Africans aged 15–35 ready to prepare before opportunity.
        </p>
      </div>

      {nextPath && (
        <div className="rounded-[12px] border border-[#EF863E] bg-[#FDEEE3] p-3.5 text-xs text-[#14265B]">
          <p className="font-bold">Create an account to start your course</p>
          <p className="mt-1 text-[#1E293B]">
            Complete registration to continue to your course application, or{" "}
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
            >
              sign in here
            </Link>{" "}
            if you already have an account.
          </p>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#B91C1C]/30 bg-[#FEE2E2] p-3 text-sm font-bold text-[#B91C1C]"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="reg-first"
            label="First name"
            required
            error={errors.firstName?.message}
          >
            <Input id="reg-first" {...register("firstName")} placeholder="Aline" />
          </FormField>
          <FormField
            id="reg-last"
            label="Last name"
            required
            error={errors.lastName?.message}
          >
            <Input id="reg-last" {...register("lastName")} placeholder="Uwase" />
          </FormField>
        </div>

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
          />
        </FormField>

        {/* Country searchable select */}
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
              <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                <PopoverTrigger asChild>
                  <Button
                    id="reg-country"
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={countryOpen}
                    className="w-full justify-between font-normal"
                  >
                    <span>{field.value || "Select country"}</span>
                    <ChevronsUpDown className="h-4 w-4 text-[#64748B]" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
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

        {/* Phone with country code */}
        <FormField
          id="reg-phone"
          label="Phone number"
          required
          hint="Default +250 (Rwanda: 9 digits starting with 7)"
          error={errors.phoneNumber?.message}
        >
          <div className="flex gap-2">
            <Controller
              name="countryCode"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-[130px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALL_COUNTRIES.map((c) => (
                      <SelectItem key={`${c.iso2}-${c.dialCode}`} value={c.dialCode}>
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
              {...register("phoneNumber")}
            />
          </div>
        </FormField>

        {/* Date of Birth + Safeguarding live age calculation */}
        <FormField
          id="reg-dob"
          label="Date of birth"
          required
          error={errors.dateOfBirth?.message}
        >
          <Input id="reg-dob" type="date" {...register("dateOfBirth")} />
        </FormField>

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
              <p className="mt-1">
                Songa programs serve young Africans aged 15–35. If you or a
                parent has questions, please email{" "}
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
              You are welcome to register, though please note Songa&apos;s core
              scholar programs specifically target young Africans aged 15–35.
            </span>
          </div>
        )}

        {/* Guardian Consent Section for ages 15-17 */}
        {isMinor && (
          <section className="space-y-3 rounded-[12px] border-2 border-[#EF863E] bg-[#FDEEE3]/60 p-4">
            <div className="space-y-1">
              <p className="text-xs font-bold tracking-wider text-[#D9702A] uppercase">
                Safeguarding · Ages 15–17
              </p>
              <h2 className="font-serif text-base font-bold text-[#14265B]">
                Parent or Guardian Consent
              </h2>
              <p className="text-xs text-[#1E293B]">
                Because you are {age} years old, parent or guardian details and
                consent are required.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
                  placeholder="e.g. Mother, Father, Guardian"
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
                      I confirm that my parent or guardian has agreed to me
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

        {/* Passwords */}
        <div className="grid gap-4 sm:grid-cols-2">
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
                  Send me updates about Songa opportunities (optional, simulated
                  in this demo).
                </label>
              </div>
            )}
          />
        </div>

        <PrimaryButton
          type="submit"
          loading={isSubmitting}
          disabled={isUnder15}
          className="w-full"
        >
          Create Account
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-[#64748B]">
        Already have an account?{" "}
        <Link
          href={
            nextPath
              ? `/login?next=${encodeURIComponent(nextPath)}`
              : "/login"
          }
          className="font-bold text-[#14265B] underline decoration-[#EF863E] underline-offset-4"
        >
          Sign in
        </Link>
      </p>

      <div className="pt-2">
        <AuthBackButton variant="full-button" />
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="text-sm text-[#64748B]">Loading registration...</div>
      }
    >
      <RegisterPageContent />
    </React.Suspense>
  );
}
