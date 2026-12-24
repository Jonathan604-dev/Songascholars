import { describe, expect, it, vi } from "vitest";
import { livePublicApi } from "@/lib/api/live-services";

describe("course list for the application form", () => {
  it("reads every page and never asks for more than the server allows", async () => {
    const all = Array.from({ length: 63 }, (_, id) => ({ id }));
    const get = vi
      .spyOn(livePublicApi, "getOpportunities")
      .mockImplementation(async (query = "") => {
        const params = new URLSearchParams(query);
        const size = Number(params.get("pageSize"));
        const page = Number(params.get("page"));
        if (size > 50) throw new Error("Request validation failed");
        return { items: all.slice((page - 1) * size, page * size) };
      });
    const { items } = await livePublicApi.getAllOpportunities();
    expect(items).toHaveLength(63);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
