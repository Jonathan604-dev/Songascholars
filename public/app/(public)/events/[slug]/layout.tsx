import type { Metadata } from "next";
import { createSeedCms } from "@/lib/mock-data/cms";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const evt = createSeedCms().events.find((e) => e.slug === slug);
  return buildPublicMetadata({
    title: evt?.title ?? "Event Details",
    description: evt?.description,
    path: `/events/${slug}`,
  });
}

export default function EventDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
