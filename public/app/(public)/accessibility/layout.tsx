import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Accessibility",
  description:
    "WCAG 2.1 Level AA accessibility statement for Songa Scholars Foundation.",
  path: "/accessibility",
});

export default function AccessibilityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
