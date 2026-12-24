import { PageHeader } from "@/components/shared/PageHeader";
import { LegalTemplateBanner } from "@/components/public/PublicCards";
import { brandConfig } from "@/lib/config/brand.config";

export default function PrivacyPage() {
  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[900px] space-y-6 px-4 sm:px-6">
        <PageHeader
          title="Privacy Notice"
          description="What personal information Songa Scholars Foundation keeps, and how we protect it."
        />
        <LegalTemplateBanner extraNote="Applicable legal framework reference: Rwanda's Law No. 058/2021 relating to the protection of personal data and privacy (to be confirmed by legal counsel)." />

        <div className="space-y-5 text-sm leading-relaxed text-[#1E293B]">
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              1. Who We Are
            </h2>
            <p>
              {brandConfig.organizationName} is a youth development organization
              based in {brandConfig.location}. Inquiries regarding privacy can
              be sent to {brandConfig.email}.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              2. Applicable Data Protection Framework
            </h2>
            <p>
              This template notice references Rwanda&apos;s Law No. 058/2021
              relating to the protection of personal data and privacy as the
              applicable framework, subject to final review by Songa leadership
              and legal counsel before production launch.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              3. Information We Keep
            </h2>
            <p>
              When you create an account, apply or learn with us, we keep the
              details you give us, such as your name, contact details, date of
              birth, applications, documents, coursework and progress. They are
              stored with our hosting providers and are used to run our
              programs. Only staff who need them for their work can see them.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              4. Cookies and Browser Storage
            </h2>
            <p>
              We use cookies to keep you signed in. Your browser also keeps some
              pages and choices, such as light or dark mode, so the site opens
              faster. Your password is never kept in the browser by us.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              5. Artificial Intelligence (AI)
            </h2>
            <p>
              Some programs may offer practice conversations and a study helper
              that use AI. When you use them, your messages are sent to
              Anthropic, an outside AI company, which writes the answers and
              keeps the messages for up to 30 days. We do not send your account
              name or contact details, and we try to remove them from your
              messages. Please do not write private information.
            </p>
            <p>
              AI can be wrong. It is switched off for students under 18 unless
              the program team turns it on after parents or guardians agree. If
              a message suggests that a student is in danger, Songa staff can
              read that conversation to help them.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              6. Protection of Young People & Minors
            </h2>
            <p>
              Songa serves young Africans aged 15–35. Applicants aged 15–17
              require parent or guardian consent, and personal details of minors
              are minimized and restricted within staff interfaces.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
