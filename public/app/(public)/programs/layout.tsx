import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Our Programs",
  description:
    "Explore Songa Leadership Academy and Songa Girls Initiative empowering young Africans aged 15–35.",
  path: "/programs",
});

export default function ProgramsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
