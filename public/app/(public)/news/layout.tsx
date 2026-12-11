import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "News & Stories",
  description:
    "Updates, stories, announcements, and insights from Songa Scholars Foundation in Kigali, Rwanda.",
  path: "/news",
});

export default function NewsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
