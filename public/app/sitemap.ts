import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/config/site.config";
import { createSeedCms } from "@/lib/mock-data/cms";
import { createSeedOpportunities } from "@/lib/mock-data/programs";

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

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.siteUrl.replace(/\/+$/, "");
  const now = new Date();
  const opportunities = createSeedOpportunities(now).filter(
    (o) => o.status !== "draft"
  );
  const cms = createSeedCms(now);
  const publishedArticles = cms.articles.filter(
    (a) => a.status === "published"
  );
  const activeEvents = cms.events.filter((e) => e.status !== "cancelled");

  const entries: MetadataRoute.Sitemap = STATIC_PUBLIC_ROUTES.map((route) => ({
    url: `${baseUrl}${route === "/" ? "" : route}`,
    lastModified: now,
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : 0.8,
  }));

  for (const opp of opportunities) {
    entries.push({
      url: `${baseUrl}/opportunities/${opp.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  for (const evt of activeEvents) {
    entries.push({
      url: `${baseUrl}/events/${evt.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  for (const art of publishedArticles) {
    entries.push({
      url: `${baseUrl}/news/${art.slug}`,
      lastModified: art.publishAt ? new Date(art.publishAt) : now,
      changeFrequency: "monthly",
      priority: 0.65,
    });
  }

  return entries;
}
