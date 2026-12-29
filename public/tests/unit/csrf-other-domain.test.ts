import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/client";

describe("security token when the API is on another domain", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = "songa_csrf_token=; max-age=0";
  });

  function mockApi(handler: (url: string) => Response) {
    const mock = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      return handler(url);
    });
    vi.stubGlobal("fetch", mock);
    return mock;
  }
  const sentToken = (mock: ReturnType<typeof mockApi>, call: number) =>
    (mock.mock.calls[call][1]?.headers as Record<string, string>)["x-songa-csrf"];

  it("sends the token from the sign-in answer, and the new one after a renewal", async () => {
    let expired = false;
    const mock = mockApi((url) => {
      if (url.endsWith("/auth/login")) return Response.json({ csrfToken: "first" });
      if (url.endsWith("/auth/refresh")) {
        expired = false;
        return Response.json({ csrfToken: "second" });
      }
      return expired ? Response.json({}, { status: 401 }) : Response.json({});
    });
    await apiFetch("/auth/login", { method: "POST", body: {} });
    await apiFetch("/thing", { method: "POST", body: {} });
    expect(sentToken(mock, 1)).toBe("first");

    expired = true;
    await apiFetch("/thing", { method: "POST", body: {} });
    expect(sentToken(mock, 3)).toBe("first"); // the renewal itself
    expect(sentToken(mock, 4)).toBe("second"); // the repeated request
  });

  it("still prefers the cookie when it can be read", async () => {
    window.localStorage.setItem("songa_csrf_token", "old");
    document.cookie = "songa_csrf_token=from-cookie";
    const mock = mockApi(() => Response.json({}));
    await apiFetch("/thing", { method: "POST", body: {} });
    expect(sentToken(mock, 0)).toBe("from-cookie");
  });
});
