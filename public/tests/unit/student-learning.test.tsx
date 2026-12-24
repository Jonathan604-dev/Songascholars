import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubmitAssignmentDialog } from "@/features/student/AssignmentParts";
import {
  assignmentStage,
  prepareSubmissionFile,
  submitLabel,
} from "@/features/student/assignment-status";
import {
  classStatus,
  classroomHref,
  courseStage,
  courseToContinue,
  formatLearningTime,
  isUpcomingClass,
  onlyTasksLeft,
  waitingApplications,
  workLeft,
} from "@/features/student/learner-data";
import { LessonText } from "@/features/student/LessonText";
import { useLessonNote } from "@/features/student/useLessonNote";
import type {
  StudentAssignmentItem,
  StudentEnrolledCourse,
  StudentSessionItem,
  StudentWorkspaceData,
} from "@/features/student/useStudentWorkspace";
import { formatPersonName } from "@/lib/utils/formatters";

const api = vi.hoisted(() => ({
  submitAssignment: vi.fn(),
  saveLessonNote: vi.fn(),
  uploadFileToNeonS3: vi.fn(),
}));
vi.mock("@/lib/api/live-services", () => ({
  liveLearningApi: {
    submitAssignment: api.submitAssignment,
    saveLessonNote: api.saveLessonNote,
  },
}));
vi.mock("@/lib/api/media-upload", () => ({
  uploadFileToNeonS3: api.uploadFileToNeonS3,
  getPrivateDocumentDownloadUrl: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  api.submitAssignment.mockResolvedValue({});
  api.saveLessonNote.mockResolvedValue({});
  api.uploadFileToNeonS3.mockResolvedValue({ recordId: "doc-1", sizeBytes: 3 });
});

const assignment = (over: Partial<StudentAssignmentItem> = {}) =>
  ({
    id: "a1",
    title: "My budget",
    description: "Write a budget.",
    dueDate: "2027-01-10",
    maxScore: 100,
    maxAttempts: 2,
    attemptsUsed: 0,
    canSubmit: true,
    submission: null,
    ...over,
  }) as StudentAssignmentItem;

const sent = (status: string) =>
  ({ status, score: null, submittedAt: "2026-12-20" }) as StudentAssignmentItem["submission"];

describe("live classes", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  const session = (status: string, endsAt: string) => ({ status, endsAt }) as StudentSessionItem;

  it("uses the real time, not only the saved status", () => {
    const over = session("scheduled", "2026-12-24T09:00:00Z");
    const goingOn = session("scheduled", "2026-12-24T10:30:00Z");
    expect(isUpcomingClass(over, now)).toBe(false);
    expect(classStatus(over, now)).toBe("completed");
    expect(isUpcomingClass(goingOn, now)).toBe(true);
    expect(classStatus(session("cancelled", "2026-12-25T09:00:00Z"), now)).toBe("cancelled");
  });
});

describe("courses", () => {
  const course = (id: string, completedLessons: number, progressPercent: number) =>
    ({
      cohortId: id,
      completedLessons,
      progressPercent,
      totalLessons: 4,
      isFinished: progressPercent === 100,
      enrollmentStatus: "active",
      nextLessonId: "l 2",
    }) as StudentEnrolledCourse;

  it("goes on with the started course and opens its next lesson", () => {
    const next = courseToContinue([course("done", 4, 100), course("new", 0, 0), course("on", 1, 25)]);
    expect(next?.cohortId).toBe("on");
    expect(classroomHref(next!)).toBe("/applicant/my-courses/on?lesson=l%202");
    expect(classroomHref({ cohortId: "x", nextLessonId: null })).toBe("/applicant/my-courses/x");
  });

  it("tells finished, ended, empty and started courses apart", () => {
    const tasks = { ...course("t", 4, 100), isFinished: false, nextLessonId: null };
    expect(courseStage(course("a", 4, 100))).toBe("finished");
    expect(courseStage({ ...course("b", 1, 25), accessExpired: true })).toBe("ended");
    expect(courseStage({ ...course("c", 0, 0), totalLessons: 0 })).toBe("soon");
    expect(courseStage(course("d", 0, 0))).toBe("not_started");
    expect(courseStage(tasks)).toBe("in_progress");
    expect(onlyTasksLeft(tasks)).toBe(true);
    expect(workLeft({ ...tasks, openQuizzes: 1, openAssignments: 2 })).toBe("1 quiz and 2 assignments");
    expect(workLeft(tasks)).toBe("");
  });

  it("lists only applications for courses not joined yet", () => {
    const app = (id: string, status: string) => ({ id, opportunityId: id, status });
    const data = {
      enrolledCourses: [{ ...course("x", 0, 0), courseId: "o1" }],
      applications: [app("o1", "accepted"), app("o2", "submitted"), app("o3", "rejected")],
    } as unknown as StudentWorkspaceData;
    expect(waitingApplications(data).map((a) => a.id)).toEqual(["o2"]);
  });

  it("writes times and names in a readable way", () => {
    expect(formatLearningTime(45)).toBe("45 min");
    expect(formatLearningTime(90)).toBe("1 h 30 min");
    expect(formatPersonName("ALINE", "uwase")).toBe("Aline Uwase");
  });
});

describe("assignment rules", () => {
  it("shows the right stage and button", () => {
    expect(assignmentStage(assignment())).toBe("todo");
    expect(assignmentStage(assignment({ canSubmit: false }))).toBe("closed");
    expect(submitLabel(assignment({ canSubmit: false }))).toBeNull();
    expect(submitLabel(assignment())).toBe("Send my work");
    expect(submitLabel(assignment({ submission: sent("submitted") }))).toBe("Change my work");
    expect(submitLabel(assignment({ submission: sent("returned_for_revision") }))).toBe("Send again");
    expect(submitLabel(assignment({ submission: sent("graded") }))).toBeNull();
  });

  it("checks the file and gives it a type when the browser does not", () => {
    const pdfOnly = assignment({ allowedFileTypes: [".PDF"], maxFileSizeMb: 1 });
    const ready = prepareSubmissionFile(pdfOnly, new File(["x"], "work.pdf"));
    expect(ready).toBeInstanceOf(File);
    expect((ready as File).type).toBe("application/pdf");
    expect(prepareSubmissionFile(pdfOnly, new File(["x"], "work.png"))).toMatch(/pdf/);
    expect(prepareSubmissionFile(pdfOnly, new File([], "work.pdf"))).toMatch(/empty/);
    const big = new File([new Uint8Array(1024 * 1024 + 1)], "work.pdf");
    expect(prepareSubmissionFile(pdfOnly, big)).toMatch(/1 MB/);
  });
});

describe("sending an assignment", () => {
  const open = (a: StudentAssignmentItem) => {
    const onClose = vi.fn();
    const onSubmitted = vi.fn().mockResolvedValue(undefined);
    render(<SubmitAssignmentDialog assignment={a} onClose={onClose} onSubmitted={onSubmitted} />);
    return { onClose, onSubmitted };
  };
  const send = () => fireEvent.click(screen.getByRole("button", { name: "Send my work" }));

  it("sends the text and the file, and uploads the file once when sending fails", async () => {
    api.submitAssignment.mockRejectedValueOnce(new Error("No internet"));
    const { onClose, onSubmitted } = open(assignment());
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: " My plan " } });
    fireEvent.change(screen.getByLabelText("Choose a file"), {
      target: { files: [new File(["x"], "work.pdf")] },
    });
    send();
    await waitFor(() => expect(api.submitAssignment).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Send my work" }).disabled
      ).toBe(false));
    expect(onClose).not.toHaveBeenCalled();
    send();
    expect(await screen.findByText("Your work was sent")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalled();
    expect(onSubmitted).toHaveBeenCalledTimes(1);
    expect(api.uploadFileToNeonS3).toHaveBeenCalledTimes(1);
    expect(api.submitAssignment).toHaveBeenLastCalledWith("a1", {
      textResponse: "My plan",
      documentId: "doc-1",
    });
  });

  it("does not send an empty answer, and hides the file button for text work", () => {
    open(assignment({ submissionFormat: "text_only" }));
    send();
    expect(api.submitAssignment).not.toHaveBeenCalled();
    expect(screen.queryByText("Add a file")).toBeNull();
  });

  it("hides the text box for file work", () => {
    open(assignment({ submissionFormat: "file_only" }));
    expect(screen.queryByLabelText("Your answer")).toBeNull();
    expect(screen.queryByText("Add a file")).not.toBeNull();
  });
});

describe("lesson notes", () => {
  it("saves the note of the lesson that is left and keeps it when coming back", async () => {
    const { result, rerender } = renderHook(({ id, saved }) => useLessonNote(id, saved), {
      initialProps: { id: "l1", saved: "" },
    });
    act(() => result.current.change("remember this"));
    expect(api.saveLessonNote).not.toHaveBeenCalled();

    rerender({ id: "l2", saved: "other note" });
    await waitFor(() => expect(api.saveLessonNote).toHaveBeenCalledWith("l1", "remember this"));
    expect(result.current.note).toBe("other note");

    rerender({ id: "l1", saved: "" });
    expect(result.current.note).toBe("remember this");
  });

  it("saves when the page is left and says when saving failed", async () => {
    api.saveLessonNote.mockRejectedValue(new Error("offline"));
    const { result, unmount } = renderHook(() => useLessonNote("l1", ""));
    act(() => result.current.change("draft"));
    let ok = true;
    await act(async () => {
      ok = await result.current.saveNow();
    });
    expect(ok).toBe(false);
    expect(result.current.status).toBe("failed");
    act(() => result.current.change("draft 2"));
    unmount();
    await waitFor(() => expect(api.saveLessonNote).toHaveBeenLastCalledWith("l1", "draft 2"));
  });
});

describe("lesson text", () => {
  it("shows simple formatting and never runs HTML or script links", () => {
    const { container } = render(
      <LessonText
        text={
          "## Saving\nPut **money** aside.\n\n- one\n- two\n\n1. first\n\n[More](https://example.com) [Bad](javascript:alert(1)) <img src=x onerror=alert(1)>"
        }
      />
    );
    expect(screen.queryByRole("heading", { name: "Saving" })).not.toBeNull();
    expect(container.querySelector("strong")?.textContent).toBe("money");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelectorAll("ol li")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "More" }).getAttribute("href")).toBe(
      "https://example.com"
    );
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(container.querySelector("img")).toBeNull();
  });
});
