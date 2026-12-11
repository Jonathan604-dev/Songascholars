import { PageHeader } from "@/components/shared/PageHeader";
import { LegalTemplateBanner } from "@/components/public/PublicCards";
import { brandConfig } from "@/lib/config/brand.config";

export default function AccessibilityPage() {
  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[900px] space-y-6 px-4 sm:px-6">
        <PageHeader
          title="Accessibility Statement"
          description="Our commitment to accessible digital experiences aligned with WCAG 2.2 AA standards."
        />
        <LegalTemplateBanner extraNote="Includes alignment review with Rwanda's Law No. 058/2021 and organizational accessibility standards prior to launch." />

        <div className="space-y-5 text-sm leading-relaxed text-[#1E293B]">
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Accessibility Measures
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Semantic landmarks, single H1 headings, and skip-to-content navigation.</li>
              <li>Keyboard-accessible menus, tabs, dialogs, and high-visibility orange focus outlines.</li>
              <li>Text contrast verified against WCAG 2.2 AA thresholds across primary surfaces.</li>
              <li>Respect for browser <code>prefers-reduced-motion</code> settings.</li>
            </ul>
          </section>
          <section className="space-y-2">
            <h2 className="font-serif text-xl font-bold text-[#14265B]">
              Feedback
            </h2>
            <p>
              If you encounter an accessibility barrier, please contact{" "}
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
