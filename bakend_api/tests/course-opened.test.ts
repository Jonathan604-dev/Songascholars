import { describe, expect, it, vi } from "vitest";
import { notifyCourseOpened } from "../src/services/notifications.service.js";

describe("telling learners that a course opened", () => {
  it("sends one notification to each learner who asked", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          { user_id: "u1", title: "Money & me" },
          { user_id: "u2", title: "Money & me" },
        ],
      })
      .mockResolvedValue({ rows: [] });
    await notifyCourseOpened(query as never, "c1");
    expect(query).toHaveBeenCalledTimes(2);
    const params = query.mock.calls[1][1];
    expect(params[0]).toEqual(["u1", "u2"]);
    expect(params[4]).toBe("/applicant/courses?q=Money%20%26%20me");
  });

  it("sends nothing when nobody asked, and never breaks the course update", async () => {
    const nobody = vi.fn().mockResolvedValue({ rows: [] });
    await notifyCourseOpened(nobody as never, "c1");
    expect(nobody).toHaveBeenCalledTimes(1);
    const broken = vi.fn().mockRejectedValue(new Error("down"));
    await expect(notifyCourseOpened(broken as never, "c1")).resolves.toBeUndefined();
  });
});
