import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Contact Us",
  description:
    "Reach Songa Scholars Foundation in Kigali, Rwanda at songascholars@gmail.com for programs, partnerships, or inquiries.",
  path: "/contact",
});

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
