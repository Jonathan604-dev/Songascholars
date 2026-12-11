import type { Metadata } from "next";
import { brandConfig } from "@/lib/config/brand.config";
import { siteConfig } from "@/lib/config/site.config";

export function buildPublicMetadata(input: {
  title: string;
  description?: string;
  path: string;
}): Metadata {
  const description = input.description ?? siteConfig.defaultDescription;
  const fullTitle =
    input.path === "/"
      ? `${siteConfig.siteName} | ${brandConfig.philosophy}`
      : `${input.title} | ${siteConfig.siteName}`;

  return {
    title: input.title,
    description,
    alternates: {
      canonical: input.path,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: input.path,
      siteName: siteConfig.siteName,
      type: "website",
      locale: "en_RW",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${siteConfig.siteName} — ${brandConfig.philosophy}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: ["/opengraph-image"],
    },
  };
}

export function buildOrganizationJsonLd() {
  const suppliedSocialUrls = [
    ...brandConfig.socials.linkedin,
    ...brandConfig.socials.instagram,
  ]
    .filter((s) => !s.comingSoon && s.url && s.url !== "#")
    .map((s) => s.url);

  return {
    "@context": "https://schema.org",
    "@type": "NGO",
    name: brandConfig.organizationName,
    url: siteConfig.siteUrl,
    email: brandConfig.email,
    description: siteConfig.defaultDescription,
    slogan: brandConfig.philosophy,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Kigali",
      addressCountry: "RW",
    },
    ...(suppliedSocialUrls.length > 0 ? { sameAs: suppliedSocialUrls } : {}),
  };
}
