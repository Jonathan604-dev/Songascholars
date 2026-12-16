import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/config/site.config";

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

  return STATIC_PUBLIC_ROUTES.map((route) => ({
    url: `${baseUrl}${route === "/" ? "" : route}`,
    lastModified: now,
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : 0.8,
  }));
}
