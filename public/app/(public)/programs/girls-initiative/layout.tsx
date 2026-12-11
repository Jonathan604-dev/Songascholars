import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Songa Girls Initiative",
  description:
    "Equipping girls and young women with practical digital, communication, confidence, and craft skills to create opportunities.",
  path: "/programs/girls-initiative",
});

export default function GirlsInitiativeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
