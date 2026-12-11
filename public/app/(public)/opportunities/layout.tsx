import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Opportunities",
  description:
    "Browse open leadership cohorts, Tech Sisters training, mentorship, and volunteer opportunities at Songa Scholars Foundation.",
  path: "/opportunities",
});

export default function OpportunitiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
