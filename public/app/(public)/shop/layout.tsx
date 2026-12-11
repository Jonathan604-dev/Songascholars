import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Girls' Scrunchies Shop",
  description:
    "Handmade scrunchies crafted by participants of the Songa Girls Initiative in Kigali, Rwanda.",
  path: "/shop",
});

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return children;
}
