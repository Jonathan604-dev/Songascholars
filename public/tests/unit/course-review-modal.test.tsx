import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCourseStructure: vi.fn(),
  updateCoursePublishStatus: vi.fn(),
}));
vi.mock("@/lib/api/live-services", () => ({ liveCoordinatorApi: api }));

import { CourseStructurePreviewModal } from "@/features/coordinators/CourseStructurePreviewModal";

function structure(canPublish: boolean, publishStatus: string) {
  return {
    course: {
      id: "c1",
      title: "Course",
      summary: "Summary",
      description: "",
      category: "Course",
      programName: "Program",
      publishStatus,
      status: "draft",
      review: null,
    },
    viewer: { canPublish },
    cohort: null,
    totals: { chapters: 0, lessons: 1, quizzes: 1, assignments: 0, enrolledLearners: 0 },
    chapters: [],
    generalLessons: [
      { id: "l1", title: "Lesson one", type: "text", order: 1, isLocked: false, resourceCount: 0, contentMarkdown: "Read this first" },
    ],
    generalQuizzes: [
      { id: "q1", title: "Quiz one", questionCount: 1, totalMarks: 1, passingScore: 70, questions: [{ id: "a", prompt: "Two plus two?", options: ["3", "4"], correctIndex: 1 }] },
    ],
    generalAssignments: [],
    validation: { readyToPublish: true, checks: [] },
  };
}

async function open(canPublish: boolean, status: string) {
  api.getCourseStructure.mockResolvedValue(structure(canPublish, status));
  render(
    <CourseStructurePreviewModal open courseId="c1" onOpenChange={() => {}} onStatusChanged={async () => {}} />
  );
  await screen.findByText("View as student");
}

describe("CourseStructurePreviewModal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers a coordinator review, never publishing", async () => {
    await open(false, "draft");
    expect(screen.getByRole("button", { name: "Send to be checked" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /open to students/i })).toBeNull();
  });

  it("lets a reviewer request changes only with a comment", async () => {
    await open(true, "under_review");
    expect(screen.getByRole("button", { name: "Accept and open to students" })).toBeTruthy();
    const request = screen.getByRole("button", { name: "Ask for changes" }) as HTMLButtonElement;
    expect(request.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Comment for the coordinator/), {
      target: { value: "Add a video" },
    });
    fireEvent.click(request);
    await waitFor(() =>
      expect(api.updateCoursePublishStatus).toHaveBeenCalledWith("c1", "draft", "Add a video")
    );
  });

  it("shows lessons and quizzes as a student reads them", async () => {
    await open(false, "draft");
    fireEvent.click(screen.getByText("View as student"));
    expect(screen.getByText("Read this first")).toBeTruthy();
    fireEvent.click(screen.getByText("Quiz one"));
    expect(screen.getByText("1. Two plus two?")).toBeTruthy();
    expect(screen.getByText(/Correct answers are hidden/)).toBeTruthy();
  });
});
