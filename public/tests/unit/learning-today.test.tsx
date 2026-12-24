import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LearningTodayCards } from "@/features/coordinators/LearningTodayCards";
import { studentProgressApi, type StaffDashboard } from "@/lib/api/student-progress-api";

const live = vi.hoisted(() => ({ activity: [] as Array<() => void> }));
vi.mock("@/lib/realtime/socket-client", () => ({
  connectRealtimeSocket: () => ({ on: vi.fn(), off: vi.fn() }),
  subscribeCacheInvalidation: () => () => undefined,
  subscribeLiveNotifications: () => () => undefined,
  subscribeStaffActivity: (listener: () => void) => {
    live.activity.push(listener);
    return () => {
      live.activity = live.activity.filter((l) => l !== listener);
    };
  },
}));

const numbers: StaffDashboard = {
  activeStudents: 12,
  lessonsToday: 1,
  fallingBehind: 3,
  needHelpFirst: 2,
  assignmentsToMark: 0,
  quizzesToMark: 4,
  classesNext7Days: 5,
  classesToday: 1,
  completions: 7,
  certificatesToApprove: 0,
  chatsToCheck: null,
};
const card = (name: RegExp) => screen.getByRole("link", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("learning numbers on the staff home page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    live.activity = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows the numbers and links to the matching pages", async () => {
    vi.spyOn(studentProgressApi, "getDashboard").mockResolvedValue(numbers);
    render(<LearningTodayCards portalBase="/girls-initiative" />);
    await wait(0);
    expect(card(/Active students/).textContent).toContain("12");
    expect(card(/Active students/).textContent).toContain("1 lesson finished today");
    expect(card(/Falling behind/).getAttribute("href")).toBe("/girls-initiative/falling-behind");
    expect(card(/Work to mark/).getAttribute("href")).toBe(
      "/girls-initiative/assessments?tab=quiz_attempts"
    );
    expect(screen.queryByText("AI chats to check")).toBeNull();
  });

  it("updates by itself once when several changes arrive together", async () => {
    const get = vi
      .spyOn(studentProgressApi, "getDashboard")
      .mockResolvedValueOnce(numbers)
      .mockResolvedValue({ ...numbers, activeStudents: 13, chatsToCheck: 1 });
    render(<LearningTodayCards portalBase="/coordinator" />);
    await wait(0);
    act(() => {
      for (let i = 0; i < 5; i += 1) live.activity.forEach((listener) => listener());
    });
    await wait(1_000);
    expect(get).toHaveBeenCalledTimes(2);
    expect(card(/Active students/).textContent).toContain("13");
    expect(card(/AI chats to check/).textContent).toContain("A student may need help");
  });

  it("keeps the last numbers when an update fails, and stops after leaving", async () => {
    const get = vi
      .spyOn(studentProgressApi, "getDashboard")
      .mockResolvedValueOnce(numbers)
      .mockRejectedValue(new Error("down"));
    const { unmount } = render(<LearningTodayCards portalBase="/coordinator" />);
    await wait(0);
    await wait(61_000);
    expect(screen.getByRole("alert").textContent).toMatch(/out of date/);
    expect(card(/Active students/).textContent).toContain("12");
    unmount();
    const calls = get.mock.calls.length;
    await wait(200_000);
    expect(get).toHaveBeenCalledTimes(calls);
    expect(live.activity).toHaveLength(0);
  });
});
