"use client";

import * as React from "react";
import Link from "next/link";
import { Mail, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/shared/Logo";
import {
  InstagramLogo,
  LinkedInLogo,
} from "@/components/shared/SocialBrandIcons";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { brandConfig } from "@/lib/config/brand.config";
import { siteConfig } from "@/lib/config/site.config";
import { contentService } from "@/lib/services";
import { newsletterSchema } from "@/lib/validations";

export function PublicFooter() {
  const [email, setEmail] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [subscribed, setSubscribed] = React.useState(false);

  const currentYear = new Date().getFullYear();

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = newsletterSchema.safeParse({ email, consent });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setSubmitting(true);
    try {
      await contentService.subscribeNewsletter(parsed.data.email);
      setSubscribed(true);
      setEmail("");
      setConsent(false);
      toast.success(
        "Subscribed in this demo (simulated – no emails are delivered)."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete signup."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-[#14265B] text-white">
      <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* About Songa */}
          <div className="space-y-4 lg:col-span-3">
            <Logo variant="full" tone="light" href="/" />
            <p className="text-sm text-white/85">
              {brandConfig.mission}
            </p>
            <div className="space-y-2 text-sm text-white/85">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#EF863E]" aria-hidden="true" />
                <span>{brandConfig.location}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-[#EF863E]" aria-hidden="true" />
                <a
                  href={`mailto:${brandConfig.email}`}
                  className="underline decoration-[#EF863E] underline-offset-4 hover:text-[#FDEEE3]"
                >
                  {brandConfig.email}
                </a>
              </p>
            </div>
          </div>

          {/* Explore */}
          <div className="lg:col-span-2">
            <h2 className="font-serif text-sm font-bold tracking-wider text-[#FDEEE3] uppercase">
              Explore
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {siteConfig.footerNav.explore.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-white/85 hover:text-white hover:underline decoration-[#EF863E] underline-offset-4"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Get Involved */}
          <div className="lg:col-span-2">
            <h2 className="font-serif text-sm font-bold tracking-wider text-[#FDEEE3] uppercase">
              Get Involved
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {siteConfig.footerNav.getInvolved.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-white/85 hover:text-white hover:underline decoration-[#EF863E] underline-offset-4"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <h3 className="mt-6 font-serif text-sm font-bold tracking-wider text-[#FDEEE3] uppercase">
              Legal
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {siteConfig.footerNav.legal.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-white/85 hover:text-white hover:underline decoration-[#EF863E] underline-offset-4"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Follow Us */}
          <div className="lg:col-span-2">
            <h2 className="font-serif text-sm font-bold tracking-wider text-[#FDEEE3] uppercase">
              Follow Us
            </h2>
            <TooltipProvider delayDuration={150}>
              <div className="mt-4 space-y-4 text-xs">
                <div>
                  <p className="flex items-center gap-1.5 font-bold text-[#EF863E]">
                    <LinkedInLogo className="h-4 w-4" />
                    <span>LinkedIn</span>
                  </p>
                  <ul className="mt-2 space-y-2">
                    {brandConfig.socials.linkedin.map((acc) => (
                      <li key={acc.label}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a
                              href={acc.url}
                              onClick={(e) => {
                                if (acc.comingSoon) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-2 text-white/85 hover:text-white underline decoration-white/30 underline-offset-4"
                            >
                              <LinkedInLogo className="h-3.5 w-3.5" />
                              <span>{acc.label}</span>
                            </a>
                          </TooltipTrigger>
                          <TooltipContent>Link coming soon</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 font-bold text-[#EF863E]">
                    <InstagramLogo className="h-4 w-4" />
                    <span>Instagram</span>
                  </p>
                  <ul className="mt-2 space-y-2">
                    {brandConfig.socials.instagram.map((acc) => (
                      <li key={acc.label}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a
                              href={acc.url}
                              onClick={(e) => {
                                if (acc.comingSoon) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-2 text-white/85 hover:text-white underline decoration-white/30 underline-offset-4"
                            >
                              <InstagramLogo className="h-3.5 w-3.5" />
                              <span>{acc.label}</span>
                            </a>
                          </TooltipTrigger>
                          <TooltipContent>Link coming soon</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </TooltipProvider>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-3">
            <h2 className="font-serif text-sm font-bold tracking-wider text-[#FDEEE3] uppercase">
              Newsletter
            </h2>
            <p className="mt-4 text-xs text-white/80">
              Stay updated on Songa opportunities and news. (Demo notice: this
              form simulates signup locally and does not send emails. Reach us
              directly at {brandConfig.email}.)
            </p>
            <form onSubmit={handleSubscribe} className="mt-3 space-y-3" noValidate>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Newsletter email address"
                className="border-white/20 bg-white text-[#1E293B]"
              />
              <div className="flex items-start gap-2">
                <Checkbox
                  id="footer-newsletter-consent"
                  checked={consent}
                  onCheckedChange={(v) => setConsent(Boolean(v))}
                  className="mt-0.5 border-white data-[state=checked]:bg-[#EF863E] data-[state=checked]:text-[#14265B]"
                />
                <label
                  htmlFor="footer-newsletter-consent"
                  className="text-xs text-white/85 cursor-pointer"
                >
                  I agree to opt in to Songa updates (simulated in this demo).
                </label>
              </div>
              {error && (
                <p role="alert" className="text-xs font-bold text-[#FDEEE3]">
                  {error}
                </p>
              )}
              {subscribed && (
                <p className="text-xs font-bold text-[#FDEEE3]">
                  Saved in demo subscriber list (no email sent).
                </p>
              )}
              <PrimaryButton type="submit" size="sm" loading={submitting} className="w-full">
                Subscribe
              </PrimaryButton>
            </form>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 bg-[#0E1B42] px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 text-xs text-white/80 sm:flex-row">
          <p>© {currentYear} Songa Scholars Foundation. All rights reserved.</p>
          <p>{brandConfig.location} · {brandConfig.philosophy}</p>
        </div>
      </div>
    </footer>
  );
}
