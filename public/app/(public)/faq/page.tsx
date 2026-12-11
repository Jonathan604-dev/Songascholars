"use client";

import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { SecondaryButton } from "@/components/shared/ActionButtons";
import { EmptyState } from "@/components/shared/States";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { useDemoStore } from "@/lib/store/demo-store";

export default function FaqPage() {
  const faq = useDemoStore((s) => s.db.publicContent.faq);
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return faq;
    return faq.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
    );
  }, [faq, search]);

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[960px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Frequently Asked Questions"
          description="Answers about Songa Scholars Foundation programs, eligibility, Career Compass school visits, and 2027 plans."
        />

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search questions..."
        />

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching questions"
            description="Try a different keyword or reach out to us directly."
            action={
              <SecondaryButton asChild>
                <Link href="/contact">Contact Songa</Link>
              </SecondaryButton>
            }
          />
        ) : (
          <Accordion
            type="single"
            collapsible
            className="rounded-[12px] border border-[#E5E7EB] bg-white px-6 shadow-sm"
          >
            {filtered.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger>{item.question}</AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <p>{item.answer}</p>
                  {item.flagNote && (
                    <Badge variant="orange">{item.flagNote}</Badge>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </main>
  );
}
