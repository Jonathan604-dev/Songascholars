import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MatchingLessons } from "@/features/student/LessonSearch";

afterEach(cleanup);

describe("lessons in the search at the top of every page", () => {
  const lesson = { id: "l1", cohortId: "c1", title: "What makes a clear talk", isLocked: false };
  const data = { enrolledCourses: [{ cohortId: "c1", cohortName: "Bootcamp" }] } as never;
  const show = (over: object) =>
    render(<MatchingLessons data={data} hits={[{ lesson: { ...lesson, ...over }, excerpt: "" }] as never} />);

  it("opens the lesson in its course", () => {
    show({});
    expect(screen.getByRole("link").getAttribute("href")).toBe("/applicant/my-courses/c1?lesson=l1");
    expect(screen.getByText("Bootcamp")).toBeTruthy();
  });

  it("shows a locked lesson without a link, and nothing when nothing matches", () => {
    show({ isLocked: true });
    expect(screen.queryByRole("link")).toBeNull();
    cleanup();
    const { container } = render(<MatchingLessons data={data} hits={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
