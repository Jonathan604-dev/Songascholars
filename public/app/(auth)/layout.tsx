import type { Metadata } from "next";
import {
  Award,
  Compass,
  GraduationCap,
  HeartHandshake,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Users,
} from "lucide-react";
import { AuthBackButton } from "@/components/auth/AuthBackButton";
import { Logo } from "@/components/shared/Logo";
import { brandConfig } from "@/lib/config/brand.config";
import { DEFAULT_PUBLIC_CONTENT } from "@/lib/content/public-copy";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

const VALUE_ICONS = {
  Sunrise,
  ShieldCheck,
  HeartHandshake,
  Users,
  Award,
} as const;

const PROGRAMS_HIGHLIGHT = [
  { label: "Leadership Academy", icon: GraduationCap },
  { label: "Girls' Initiative", icon: HeartHandshake },
  { label: "Career Compass", icon: Compass },
] as const;

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-12 bg-[#FFF7F0]">
      {/* Desktop Deep Navy Brand Panel (50% width, concise & balanced, zero gradients) */}
      <aside className="hidden lg:flex lg:col-span-6 lg:h-screen flex-col bg-[#14265B] text-white border-r border-[#0E1B42] overflow-hidden">
        <div className="h-1.5 w-full shrink-0 bg-[#EF863E]" />

        <div className="flex-1 flex flex-col justify-between px-10 py-7">
          {/* Top Brand Bar */}
          <div className="flex items-center justify-between gap-3">
            <Logo variant="full" tone="light" href="/" />
            <AuthBackButton variant="pill-on-dark" />
          </div>

          {/* Center Encouraging Content */}
          <div className="space-y-6 my-auto">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EF863E] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[#14265B] uppercase">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>Preparation Before Opportunity</span>
              </div>

              <h2 className="font-serif text-[34px] xl:text-[40px] leading-[1.1] font-bold tracking-tight text-white">
                Prepare today.
                <br />
                Lead tomorrow.
              </h2>

              <p className="text-sm leading-relaxed text-white/80 max-w-md">
                Empowering young Africans to learn, grow, and step into
                opportunity with confidence.
              </p>
            </div>

            {/* Compact Core Values Pills */}
            <div className="space-y-2.5">
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#EF863E] uppercase">
                Our Core Values
              </p>
              <div className="flex flex-wrap gap-2">
                {DEFAULT_PUBLIC_CONTENT.coreValues.map((val) => {
                  const Icon = VALUE_ICONS[val.icon] ?? ShieldCheck;
                  return (
                    <span
                      key={val.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1B42] border border-white/12 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#EF863E]" />
                      {val.title}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Three Program Tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              {PROGRAMS_HIGHLIGHT.map(({ label, icon: Icon }) => (
                <div
                  key={label}
                  className="rounded-[12px] bg-[#0E1B42] border border-white/10 p-3 space-y-2"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#EF863E]/15 text-[#EF863E]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="text-xs font-bold text-white leading-snug">
                    {label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Clean Footer Strip */}
          <div className="flex items-center justify-between gap-4 border-t border-white/12 pt-4 text-xs text-white/75">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-[#EF863E]" />
              {brandConfig.email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#EF863E]" />
              {brandConfig.location}
            </span>
          </div>
        </div>
      </aside>

      {/* Warm Form Canvas (50% width, centered, zero scroll on login) */}
      <main
        id="main-content"
        className="lg:col-span-6 lg:h-screen lg:overflow-y-auto flex flex-col justify-center bg-[#FFF7F0] px-5 py-6 sm:px-8 lg:px-12"
      >
        <div className="mx-auto w-full max-w-[460px] space-y-4">
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <Logo variant="full" tone="dark" href="/" />
            <AuthBackButton variant="pill-on-light" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
