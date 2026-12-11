import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Safeguarding Policy",
  description:
    "Youth and minor safeguarding commitments at Songa Scholars Foundation, including ages 15–17 parental consent requirements.",
  path: "/safeguarding",
});

export default function SafeguardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
