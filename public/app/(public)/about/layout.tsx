import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "About Us",
  description:
    "Learn about Songa Scholars Foundation's vision, mission, core values, and Preparation Before Opportunity philosophy in Kigali, Rwanda.",
  path: "/about",
});

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
