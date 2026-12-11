import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildOrganizationJsonLd, buildPublicMetadata } from "@/lib/seo/metadata";

describe("Phase 14 SEO, sitemap, robots, and JSON-LD integrity", () => {
  it("generates public metadata with canonical, Open Graph, and Twitter cards", () => {
    const meta = buildPublicMetadata({
      title: "About Us",
      description: "About Songa Scholars Foundation.",
      path: "/about",
    });
    expect(meta.title).toBe("About Us");
    expect(meta.alternates?.canonical).toBe("/about");
    expect(meta.openGraph?.title).toBe("About Us | Songa Scholars Foundation");
    expect(meta.twitter).toBeTruthy();
  });

  it("includes Kigali Rwanda NGO JSON-LD without placeholder # social URLs", () => {
    const jsonLd = buildOrganizationJsonLd();
    expect(jsonLd["@type"]).toBe("NGO");
    expect(jsonLd.email).toBe("songascholars@gmail.com");
    expect(jsonLd.address.addressLocality).toBe("Kigali");
    expect(jsonLd.address.addressCountry).toBe("RW");
    expect("sameAs" in jsonLd).toBe(false);
  });

  it("builds sitemap with static routes and published content slugs, and robots disallows portals", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/about"))).toBe(true);
    expect(urls.some((u) => u.includes("/opportunities/"))).toBe(true);
    expect(urls.some((u) => u.includes("/events/"))).toBe(true);
    expect(urls.some((u) => u.includes("/news/"))).toBe(true);

    const robotsConfig = robots();
    const firstRule = Array.isArray(robotsConfig.rules)
      ? robotsConfig.rules[0]
      : robotsConfig.rules;
    const disallow = Array.isArray(firstRule.disallow)
      ? firstRule.disallow
      : [];
    expect(disallow).toContain("/admin/");
    expect(disallow).toContain("/super-admin/");
    expect(disallow).toContain("/login");
    expect(robotsConfig.sitemap).toContain("/sitemap.xml");
  });
});
