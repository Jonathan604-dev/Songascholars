import Link from "next/link";
import { Logo } from "@/components/shared/Logo";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { brandConfig } from "@/lib/config/brand.config";
import { siteConfig } from "@/lib/config/site.config";

export default function HomePage() {
  return (
    <main id="main-content" className="min-h-screen bg-white">
      <div className="bg-[#14265B] text-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-6 py-16">
          <Logo variant="full" tone="light" />
          <SectionHeading
            eyebrow="SONGA SCHOLARS FOUNDATION · KIGALI, RWANDA"
            title="Prepare Today. Lead Tomorrow."
            description="Phase 0 Foundation & Design System initialized. Public website pages will be built in Phase 1."
            tone="light"
          />
          <div className="flex flex-wrap gap-3">
            {siteConfig.demoMode && (
              <PrimaryButton asChild>
                <Link href="/dev/components">Open Component Gallery</Link>
              </PrimaryButton>
            )}
            <SecondaryButton tone="light" asChild>
              <a href={`mailto:${brandConfig.email}`}>
                {brandConfig.email}
              </a>
            </SecondaryButton>
          </div>
        </div>
      </div>
    </main>
  );
}
