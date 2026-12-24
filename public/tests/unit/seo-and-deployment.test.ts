import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildOrganizationJsonLd, buildPublicMetadata } from "@/lib/seo/metadata";

describe("Phase 14 SEO, sitemap, robots, and JSON-LD integrity", () => {
  afterEach(() => vi.unstubAllGlobals());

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

  it("builds sitemap with static routes and published content slugs, and robots disallows portals", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => Response.json({ items: [{ slug: `one-${url.split("/").pop()}` }] }))
    );
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/about"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/opportunities/one-opportunities"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/events/one-events"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/news/one-news"))).toBe(true);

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

  it("still lists the fixed pages when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/about"))).toBe(true);
    expect(urls.some((u) => u.includes("/events/"))).toBe(false);
  });
});
