import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildPublicMetadata({
    title: "Course & Opportunity Details",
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
