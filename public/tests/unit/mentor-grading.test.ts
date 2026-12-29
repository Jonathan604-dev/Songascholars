import { beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn(async (..._args: unknown[]) => ({}));
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

import { liveMentorApi } from "@/lib/api/live-services";

describe("mentor grading", () => {
  beforeEach(() => apiFetch.mockClear());

  it("uses the address and method the server listens on", async () => {
    await liveMentorApi.gradeSubmission("s1", 0, "Add the ending", "returned_for_revision");
    const [path, options] = apiFetch.mock.calls[0] as [string, { method: string; body: unknown }];
    expect(path).toBe("/learning/submissions/s1/grade");
    expect(options.method).toBe("PATCH");
    expect(options.body).toMatchObject({ status: "returned_for_revision" });
  });
});
