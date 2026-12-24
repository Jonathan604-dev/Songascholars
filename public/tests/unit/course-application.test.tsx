import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { courseAction, joinBlock } from "@/features/student/course-application";
import { GettingStarted } from "@/features/student/GettingStarted";
import type {
  StudentApplicationItem,
  StudentCatalogCourse,
} from "@/features/student/useStudentWorkspace";

const course = { id: "c1", isFree: true } as StudentCatalogCourse;
const application = (status: string) =>
  ({ id: "a1", opportunityId: "c1", opportunityTitle: "Money", status }) as StudentApplicationItem;

describe("how a learner joins a course", () => {
  it("asks to apply unless staff chose to start at once", () => {
    expect(courseAction(course, [], false)).toBe("Apply");
    const instant = { ...course, enrolmentMode: "instant" as const };
    expect(courseAction(instant, [], false)).toBe("Start Studying");
    expect(courseAction(instant, [], true)).toBe("Apply");
    expect(courseAction({ ...instant, isFree: false, priceAmount: 500 }, [], false)).toBe("Apply");
  });

  it("says why a course cannot be joined", () => {
    expect(joinBlock({ ...course, availability: "open" })).toBeNull();
    expect(joinBlock({ ...course, availability: "full" })?.label).toBe("Full");
    expect(
      joinBlock({ ...course, availability: "too_young", ageMin: 15, ageMax: 35 })?.reason
    ).toBe("This course is for people aged 15 to 35.");
  });

  it("follows the application that is still going", () => {
    expect(courseAction(course, [application("draft")], false)).toBe("Continue Application");
    expect(courseAction(course, [application("submitted")], false)).toBe("View Application");
    expect(courseAction(course, [application("rejected")], false)).toBe("Apply");
  });

  it("shows the next step on the dashboard", () => {
    const { rerender } = render(<GettingStarted applications={[]} />);
    expect(screen.getByRole("link", { name: /Browse Courses/ }).getAttribute("href")).toBe(
      "/applicant/courses"
    );
    rerender(<GettingStarted applications={[application("information_required")]} />);
    expect(screen.getByRole("link", { name: /Answer Request/ }).getAttribute("href")).toBe(
      "/applicant/applications/a1"
    );
    expect(screen.getByText(/needs more information/)).toBeTruthy();
  });
});
