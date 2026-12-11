import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Get Involved",
  description:
    "Volunteer, mentor young Africans, partner with Songa Scholars Foundation, or support Songa Girls Initiative.",
  path: "/get-involved",
});

export default function GetInvolvedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
