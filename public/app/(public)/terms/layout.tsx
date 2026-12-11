import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Terms of Use",
  description:
    "Terms of Use (Template) for Songa Scholars Foundation's web platform.",
  path: "/terms",
});

export default function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
