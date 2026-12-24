import { PageHeader } from "@/components/shared/PageHeader";
import { LegalTemplateBanner } from "@/components/public/PublicCards";
import { brandConfig } from "@/lib/config/brand.config";

export default function TermsPage() {
  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[900px] space-y-6 px-4 sm:px-6">
        <PageHeader
          title="Terms of Use"
          description="General terms governing use of the Songa Scholars Foundation web platform."
        />
        <LegalTemplateBanner extraNote="Subject to alignment with Rwanda's Law No. 058/2021 and organizational governance review before launch." />

        <div className="space-y-5 text-sm leading-relaxed text-[#1E293B]">
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              1. Using This Site
            </h2>
            <p>
              Please give correct information when you create an account, apply or
              hand in work, and keep your password private. Sending an application
              does not guarantee a place in a program.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              2. Eligibility & Conduct
            </h2>
            <p>
              Songa programs target young Africans aged 15–35. Users are expected
              to uphold Songa&apos;s values of Hope, Integrity, Service,
              Collaboration, and Excellence.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              3. Contact
            </h2>
            <p>
              Questions about these template terms may be directed to{" "}
              {brandConfig.email}.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
