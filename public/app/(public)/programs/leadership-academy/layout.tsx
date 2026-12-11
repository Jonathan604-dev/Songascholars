import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Songa Leadership Academy",
  description:
    "Leadership, personal development, and career guidance preparing young Africans aged 15–35 to lead with clarity and integrity.",
  path: "/programs/leadership-academy",
});

export default function LeadershipAcademyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
