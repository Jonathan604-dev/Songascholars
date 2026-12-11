import type { Metadata } from "next";
import { createSeedCms } from "@/lib/mock-data/cms";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const art = createSeedCms().articles.find((a) => a.slug === slug);
  return buildPublicMetadata({
    title: art?.title ?? "Article",
    description: art?.excerpt,
    path: `/news/${slug}`,
  });
}

export default function NewsDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
