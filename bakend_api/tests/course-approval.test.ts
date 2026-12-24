import { describe, expect, it } from "vitest";
import {
  decideCourseTransition,
  publishStatusForStatusChange,
  type CoursePublishStatus,
} from "../src/services/course-rules.js";

const move = (
  role: string,
  current: CoursePublishStatus,
  next: CoursePublishStatus,
  note = "",
  submittedById = "coordinator-1"
) => decideCourseTransition({ role, userId: `${role}-1`, current, next, note, submittedById });

describe("course approval", () => {
  it("lets only managers and administrators publish", () => {
    for (const role of ["manager", "admin", "super_admin"]) {
      expect(move(role, "under_review", "published")).toBe("approved");
    }
    for (const role of ["coordinator", "content_editor", "mentor"]) {
      expect(() => move(role, "draft", "published")).toThrow(/Only a manager/);
    }
  });

  it("requires a comment when a reviewer sends a course back", () => {
    expect(() => move("manager", "under_review", "draft")).toThrow(/needs to change/);
    expect(move("manager", "under_review", "draft", "Add a video")).toBe("changes_requested");
  });

  it("lets the submitter withdraw without a comment", () => {
    expect(move("coordinator", "under_review", "draft")).toBe("withdrawn");
    expect(move("super_admin", "under_review", "draft", "", "super_admin-1")).toBe("withdrawn");
  });

  it("does not take a published course offline by submitting it again", () => {
    expect(() => move("coordinator", "published", "under_review")).toThrow(/already published/);
  });

  it("does not let a plain status change skip approval", () => {
    expect(publishStatusForStatusChange("coordinator", "draft", "open")).toBe("under_review");
    expect(publishStatusForStatusChange("coordinator", "unpublished", "coming_soon")).toBe("under_review");
    expect(publishStatusForStatusChange("coordinator", "published", "closing_soon")).toBe("published");
    expect(publishStatusForStatusChange("admin", "draft", "open")).toBe("published");
  });
});
