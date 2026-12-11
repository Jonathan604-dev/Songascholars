import type { Metadata } from "next";
import { createSeedOpportunities } from "@/lib/mock-data/programs";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const opp = createSeedOpportunities().find((o) => o.slug === slug);
  return buildPublicMetadata({
    title: opp?.title ?? "Opportunity Details",
    description: opp?.summary,
    path: `/opportunities/${slug}`,
  });
}

export default function OpportunityDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
