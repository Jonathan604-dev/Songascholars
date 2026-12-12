"use client";

import Link from "next/link";
import { Mail, MapPin } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import {
  InstagramLogo,
  LinkedInLogo,
} from "@/components/shared/SocialBrandIcons";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { brandConfig } from "@/lib/config/brand.config";
import { siteConfig } from "@/lib/config/site.config";

export function PublicFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#14265B] text-white">
      <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* About Songa */}
          <div className="space-y-4 lg:col-span-4">
            <Logo variant="full" tone="light" href="/" />
            <p className="text-sm text-white/85">{brandConfig.mission}</p>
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
          <div className="lg:col-span-3">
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
          <div className="lg:col-span-3">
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
        </div>
      </div>

      <div className="border-t border-white/10 bg-[#0E1B42] px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 text-xs text-white/80 sm:flex-row">
          <p>© {currentYear} Songa Scholars Foundation. All rights reserved.</p>
          <p>
            {brandConfig.location} · {brandConfig.philosophy}
          </p>
        </div>
      </div>
    </footer>
  );
}
