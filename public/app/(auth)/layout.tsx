import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { brandConfig } from "@/lib/config/brand.config";
import { DEFAULT_PUBLIC_CONTENT } from "@/lib/content/public-copy";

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
    <div className="min-h-screen grid lg:grid-cols-12 bg-white">
      {/* Desktop Dark Blue Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#14265B] p-10 text-white">
        <div className="space-y-8">
          <Logo variant="full" tone="light" href="/" />
          <div className="space-y-3">
            <p className="text-xs font-bold tracking-widest text-[#EF863E] uppercase">
              {brandConfig.location}
            </p>
            <h2 className="font-serif text-3xl font-bold text-white">
              {brandConfig.philosophy}
            </h2>
            <p className="text-sm text-white/85">{brandConfig.mission}</p>
          </div>

          <div className="space-y-3 rounded-[16px] border border-white/15 bg-[#1F3A7A]/60 p-6">
            <p className="text-xs font-bold tracking-wider text-[#EF863E] uppercase">
              Core Values
            </p>
            <ul className="space-y-2.5 text-sm">
              {DEFAULT_PUBLIC_CONTENT.coreValues.map((val) => (
                <li key={val.id} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF863E]" />
                  <span>
                    <strong className="text-white">{val.title}</strong> —{" "}
                    <span className="text-white/80">{val.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-white/75">
          <span>{brandConfig.email}</span>
          <Link
            href="/"
            className="font-bold text-[#FDEEE3] underline decoration-[#EF863E] underline-offset-4"
          >
            Back to public site
          </Link>
        </div>
      </aside>

      {/* Form Panel */}
      <main
        id="main-content"
        className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14"
      >
        <div className="mx-auto w-full max-w-lg space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="lg:hidden">
              <Logo variant="full" tone="dark" href="/" />
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F5F6FA] px-3.5 py-1.5 text-xs font-bold text-[#14265B] transition-colors hover:bg-[#E6EAF4]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#D9702A]" aria-hidden="true" />
              <span>Back to Homepage</span>
            </Link>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
