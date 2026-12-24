import type { Metadata } from "next";
import { Mail, MapPin, Sparkles } from "lucide-react";
import { AuthBackButton } from "@/components/auth/AuthBackButton";
import { Logo } from "@/components/shared/Logo";
import { brandConfig } from "@/lib/config/brand.config";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div data-app className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-12 bg-[#FFF7F0]">
      {/* Desktop Deep Navy Brand Panel (minimal & clean, zero gradients) */}
      <aside className="hidden lg:flex lg:col-span-5 lg:h-screen flex-col bg-[#14265B] text-white border-r border-[#0E1B42] overflow-hidden">
        <div className="h-1.5 w-full shrink-0 bg-[#EF863E]" />

        <div className="flex-1 flex flex-col justify-between px-8 xl:px-10 py-7">
          {/* Top Brand Bar */}
          <div className="flex items-center justify-between gap-3">
            <Logo variant="full" tone="light" href="/" />
            <AuthBackButton variant="pill-on-dark" />
          </div>

          {/* Center Encouraging Content */}
          <div className="space-y-4 my-auto max-w-md">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EF863E] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[#14265B] uppercase">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>Preparation Before Opportunity</span>
            </div>

            <h2 className="font-serif text-[34px] xl:text-[42px] leading-[1.1] font-bold tracking-tight text-white">
              Prepare today.
              <br />
              Lead tomorrow.
            </h2>

            <div className="h-1 w-14 rounded-full bg-[#EF863E]" />

            <p className="text-sm xl:text-base leading-relaxed text-white/85">
              Empowering young Africans to learn, grow, and step into
              opportunity with confidence.
            </p>
          </div>

          {/* Clean Footer Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-4 text-xs text-white/75">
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

      {/* Warm Form Canvas (responsive across mobile, tablet, and desktop; never clips top) */}
      <main
        id="main-content"
        className="lg:col-span-7 lg:h-screen lg:overflow-y-auto flex flex-col bg-[#FFF7F0] px-4 py-5 sm:px-6 md:px-10 lg:px-10"
      >
        <div className="mx-auto my-auto w-full max-w-[540px] space-y-4">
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
