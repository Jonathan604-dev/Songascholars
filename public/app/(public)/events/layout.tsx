import type { Metadata } from "next";
import { buildPublicMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPublicMetadata({
  title: "Events",
  description:
    "Upcoming workshops, information sessions, bootcamps, and community gatherings hosted by Songa Scholars Foundation.",
  path: "/events",
});

export default function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
