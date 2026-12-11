import { PageHeader } from "@/components/shared/PageHeader";
import { LegalTemplateBanner } from "@/components/public/PublicCards";
import { Badge } from "@/components/ui/badge";
import { brandConfig } from "@/lib/config/brand.config";

export default function SafeguardingPage() {
  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[900px] space-y-6 px-4 sm:px-6">
        <PageHeader
          title="Safeguarding & Child Protection Statement"
          description="Our commitment to the safety, dignity, and wellbeing of all young people participating in Songa programs."
        />
        <Badge variant="orange">Draft – to be approved by Songa leadership</Badge>
        <LegalTemplateBanner extraNote="Referenced alongside Rwanda's Law No. 058/2021 relating to the protection of personal data and privacy." />

        <div className="space-y-5 text-sm leading-relaxed text-[#1E293B]">
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Our Commitment
            </h2>
            <p>
              Songa Scholars Foundation is committed to protecting the safety,
              dignity, and wellbeing of every young person aged 15–35 who
              engages with our programs, events, and online platform.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Safeguards for Minors (Ages 15–17)
            </h2>
            <p>
              Participation by minors aged 15–17 requires parent or guardian
              consent. Songa does not publish photos, full names, or stories of
              minors on public pages, and restricts sensitive contact details
              to authorized coordinators and managers.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Raising a Concern
            </h2>
            <p>
              To raise a safeguarding concern or request the full safeguarding
              policy once approved, email{" "}
              <a
                href={`mailto:${brandConfig.email}`}
                className="font-bold text-[#14265B] underline decoration-[#EF863E]"
              >
                {brandConfig.email}
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
