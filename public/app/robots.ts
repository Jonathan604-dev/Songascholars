import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/config/site.config";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = siteConfig.siteUrl.replace(/\/+$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: [
          "/admin/",
          "/applicant/",
          "/content/",
          "/coordinator/",
          "/finance/",
          "/manager/",
          "/mentor/",
          "/participant/",
          "/super-admin/",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify-email",
          "/unsubscribe",
          "/account-confirmed",
          "/access-denied",
          "/dev/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
