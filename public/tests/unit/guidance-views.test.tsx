import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LearningPathsView } from "@/features/coordinators/LearningPathsView";
import { StartingTestView } from "@/features/coordinators/StartingTestView";
import { LearningPathsSection, StartingTestCards } from "@/features/student/StudentGuidance";
import type { StudentWorkspaceData } from "@/features/student/useStudentWorkspace";
import { guidanceApi, type GuidanceSetup, type MyGuidance } from "@/lib/api/guidance-api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const course = (id: string, state: "completed" | "not_started") => ({
  id,
  title: `Course ${id}`,
  summary: "About it",
  level: "beginner" as const,
  open: false,
  cohortId: state === "completed" ? `room-${id}` : null,
  progressPercent: state === "completed" ? 100 : 0,
  state,
});

const mine: MyGuidance = {
  available: true,
  paths: [
    {
      id: "p",
      title: "Start a business",
      description: "",
      programName: "Girls",
      courses: [course("one", "completed"), course("two", "not_started")],
    },
  ],
  tests: [
    { programId: "g", programName: "Girls", title: "Find your level", questionCount: 1, result: null },
  ],
};

const setup: GuidanceSetup = {
  available: true,
  programs: [{ id: "g", name: "Girls" }],
  courses: ["a", "b"].map((id) => ({
    id,
    title: `Course ${id}`,
    programId: "g",
    publishStatus: "published",
    level: "beginner",
  })),
  paths: [],
  tests: [],
};

const data = {
  enrolledCourses: [
    { courseId: "one", cohortId: "room-one", totalLessons: 2, completedLessons: 2, isFinished: true, mentors: [] },
  ],
  catalogCourses: [
    { id: "one", availability: "open" },
    { id: "two", availability: "open", enrolmentMode: "instant" },
  ],
  applications: [],
} as unknown as StudentWorkspaceData;
const props = { data, reload: async () => undefined };

describe("learning guidance", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("shows a student the path and marks the next course", async () => {
    vi.spyOn(guidanceApi, "getMine").mockResolvedValue(mine);
    render(<LearningPathsSection {...props} />);
    expect(await screen.findByText("Start a business")).toBeTruthy();
    expect(screen.getByText(/1 of 2 courses finished/)).toBeTruthy();
    const next = document.querySelector('[aria-current="step"]');
    expect(next?.textContent).toContain("Course two");
    expect(screen.getByRole("link", { name: "Look again" }).getAttribute("href")).toBe(
      "/applicant/my-courses/room-one"
    );
  });

  it("shows nothing to students while the feature is off", async () => {
    const get = vi
      .spyOn(guidanceApi, "getMine")
      .mockResolvedValue({ available: false, paths: [], tests: [] });
    const { container } = render(<StartingTestCards {...props} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("lets a student take the starting test", async () => {
    vi.spyOn(guidanceApi, "getMine").mockResolvedValue(mine);
    vi.spyOn(guidanceApi, "getTestQuestions").mockResolvedValue({
      title: "Find your level",
      questions: [
        { id: "q1", type: "multiple_choice", prompt: "Two plus two?", options: ["3", "4"], marks: 1 },
      ],
    });
    const submit = vi
      .spyOn(guidanceApi, "submitTest")
      .mockResolvedValue({
        percent: 100,
        level: "advanced",
        score: 1,
        maxScore: 1,
        review: [
          {
            questionId: "q1",
            type: "multiple_choice",
            prompt: "Two plus two?",
            options: ["3", "4"],
            correctIndex: 1,
            selectedAnswer: 1,
            result: "right",
            marksAwarded: 1,
            maxMarks: 1,
          },
        ],
      });
    render(<StartingTestCards {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Take the test" }));
    fireEvent.click(await screen.findByLabelText("4"));
    fireEvent.click(screen.getByRole("button", { name: "See my level" }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith("g", { q1: 1 }));
    expect(await screen.findByText("Your level is Advanced")).toBeTruthy();
    expect(screen.getByText("Right (1/1)")).toBeTruthy();
  });

  it("lets staff build a path in order and show it to students", async () => {
    vi.spyOn(guidanceApi, "getSetup").mockResolvedValue(setup);
    const save = vi.spyOn(guidanceApi, "savePath").mockResolvedValue({ id: "new" });
    render(<LearningPathsView />);
    fireEvent.click(await screen.findByRole("button", { name: "New path" }));
    fireEvent.change(document.getElementById("path-title")!, { target: { value: "My path" } });
    for (const id of ["a", "b"]) {
      fireEvent.change(screen.getByLabelText("Add a course"), { target: { value: id } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Move Course b up" }));
    fireEvent.click(screen.getByRole("button", { name: "Show to students" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]).toEqual([
      null,
      { programId: "g", title: "My path", description: "", status: "published", courseIds: ["b", "a"] },
    ]);
  });

  it("tells staff when the feature is not switched on", async () => {
    vi.spyOn(guidanceApi, "getSetup").mockResolvedValue({ ...setup, available: false });
    render(<StartingTestView />);
    expect(await screen.findByText(/not switched on yet/)).toBeTruthy();
  });
});
