import type { MetadataRoute } from "next";
import { API_BASE_URL } from "@/lib/api/client";
import { siteConfig } from "@/lib/config/site.config";

/** Search engines see new courses, events and news within an hour. */
export const revalidate = 3600;

const STATIC_PUBLIC_ROUTES = [
  "/",
  "/about",
  "/programs",
  "/programs/leadership-academy",
  "/programs/girls-initiative",
  "/opportunities",
  "/events",
  "/news",
  "/get-involved",
  "/shop",
  "/contact",
  "/faq",
  "/privacy",
  "/terms",
  "/safeguarding",
  "/accessibility",
];

/** Pages of published items. An unreachable server only leaves them out of the list. */
async function itemRoutes(section: "opportunities" | "events" | "news"): Promise<string[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/public/${section}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return [];
    const { items } = (await res.json()) as { items?: Array<{ slug?: string }> };
    return (items ?? []).flatMap((item) =>
      item.slug ? [`/${section}/${encodeURIComponent(item.slug)}`] : []
    );
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.siteUrl.replace(/\/+$/, "");
  const items = await Promise.all([
    itemRoutes("opportunities"),
    itemRoutes("events"),
    itemRoutes("news"),
  ]);

  return [...STATIC_PUBLIC_ROUTES, ...items.flat()].map((route) => ({
    url: `${baseUrl}${route === "/" ? "" : route}`,
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : 0.8,
  }));
}
