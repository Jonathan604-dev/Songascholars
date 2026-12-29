// The API on Render, with the website on another domain (Vercel).
import { afterEach, describe, expect, it, vi } from "vitest";
import { backendPublicUrl, trustedProxyHops } from "../src/utils/public-url.js";

describe("hosting", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the configured address first, then Render's own, then this computer", () => {
    vi.stubEnv("BACKEND_PUBLIC_URL", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "");
    vi.stubEnv("PORT", "4000");
    expect(backendPublicUrl()).toBe("http://localhost:4000");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://api-on-render.example/");
    expect(backendPublicUrl()).toBe("https://api-on-render.example");
    vi.stubEnv("BACKEND_PUBLIC_URL", "https://api.example.org/");
    expect(backendPublicUrl()).toBe("https://api.example.org");
  });

  it("looks past Render's proxies to find the visitor's address", () => {
    vi.stubEnv("TRUST_PROXY_HOPS", "");
    vi.stubEnv("RENDER", "");
    expect(trustedProxyHops()).toBe(1);
    vi.stubEnv("RENDER", "true");
    expect(trustedProxyHops()).toBe(3);
    vi.stubEnv("TRUST_PROXY_HOPS", "2");
    expect(trustedProxyHops()).toBe(2);
  });
});
