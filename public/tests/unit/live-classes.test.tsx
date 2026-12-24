import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseSeats } from "@/features/live-classes/BookingFields";
import { LiveClassButton } from "@/features/live-classes/LiveClassButton";
import { StudentClassActions } from "@/features/live-classes/StudentClassActions";
import { classDayLabel } from "@/features/student/learner-data";
import type { StudentSessionItem } from "@/features/student/useStudentWorkspace";
import { liveClassesApi } from "@/lib/api/live-classes-api";

// The switch measures itself with this, and the test browser does not have it.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

const live = {
  bookingOpen: true,
  seats: 2,
  booked: 1,
  mine: false,
  started: false,
  recordingUrl: null as string | null,
};
const session = (patch: Partial<StudentSessionItem> = {}): StudentSessionItem => ({
  id: "s1",
  cohortId: "c1",
  cohortName: "Course",
  title: "Budgeting",
  date: "2030-01-01",
  startTime: "10:00",
  endTime: "11:00",
  location: "",
  meetingLink: null,
  trainerName: "",
  status: "scheduled",
  rescheduleReason: null,
  live,
  ...patch,
});
const show = (s: StudentSessionItem, onChanged = vi.fn(async () => undefined)) => {
  render(<StudentClassActions session={s} onChanged={onChanged} />);
  return onChanged;
};

describe("live classes", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("lets a student book and then reloads the page data", async () => {
    const book = vi.spyOn(liveClassesApi, "book").mockResolvedValue(undefined as never);
    const onChanged = show(session());
    expect(screen.getByText("1 place left")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Book a place" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(book).toHaveBeenCalledWith("s1");
  });

  it("does not let students book a full class", () => {
    show(session({ live: { ...live, booked: 2 } }));
    expect(screen.getByRole("button", { name: "Class full" })).toHaveProperty("disabled", true);
  });

  it("shows join and cancel to a student with a place", () => {
    show(session({ meetingLink: "https://meet.test/a", live: { ...live, mine: true } }));
    expect(screen.getByRole("link", { name: "Join class" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel my place" })).toBeTruthy();
  });

  it("asks before giving a place away", async () => {
    const cancel = vi.spyOn(liveClassesApi, "cancel").mockResolvedValue(undefined as never);
    const onChanged = show(session({ live: { ...live, mine: true } }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel my place" }));
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Yes, cancel it" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(cancel).toHaveBeenCalledWith("s1");
  });

  it("closes booking when the class starts, and joining when it ends", () => {
    const s = session({
      startsAt: "2030-01-01T08:00:00Z",
      endsAt: "2030-01-01T09:00:00Z",
      meetingLink: "https://meet.test/a",
    });
    const at = (now: string) => (
      <StudentClassActions session={s} now={new Date(now)} onChanged={async () => undefined} />
    );
    const { rerender } = render(at("2030-01-01T07:59:00Z"));
    expect(screen.getByRole("button", { name: "Book a place" })).toBeTruthy();
    rerender(at("2030-01-01T08:00:00Z"));
    expect(screen.queryByRole("button", { name: "Book a place" })).toBeNull();
    expect(screen.getByRole("link", { name: "Join class" })).toBeTruthy();
    rerender(at("2030-01-01T09:00:00Z"));
    expect(screen.queryByRole("link", { name: "Join class" })).toBeNull();
  });

  it("names today and tomorrow", () => {
    const now = new Date("2030-01-01T10:00:00Z");
    expect(classDayLabel("2030-01-01", now)).toBe("Today");
    expect(classDayLabel("2030-01-02", now)).toBe("Tomorrow");
    expect(classDayLabel("2030-01-03", now)).toBe("03 Jan 2030");
  });

  it("shows only the recording after the class", () => {
    show(
      session({
        status: "completed",
        meetingLink: "https://meet.test/a",
        live: { ...live, started: true, recordingUrl: "https://youtu.be/abc" },
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Watch recording" }));
    expect(document.querySelector("iframe")?.src).toBe("https://www.youtube.com/embed/abc");
    expect(screen.queryByText("Join class")).toBeNull();
  });

  it("works as before for a session without booking", () => {
    show(session({ meetingLink: "https://meet.test/a", live: null }));
    expect(screen.getByRole("link", { name: "Join class" })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("lets staff set places and add a recording", async () => {
    vi.spyOn(liveClassesApi, "get").mockResolvedValue({
      available: true,
      bookingOpen: true,
      seats: 5,
      recordingUrl: null,
      students: [{ id: "u", name: "Aline", bookedAt: "2030-01-01" }],
    });
    const save = vi.spyOn(liveClassesApi, "save").mockResolvedValue(undefined as never);
    render(<LiveClassButton session={{ id: "s1", title: "Budgeting" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Booking and recording" }));
    expect(await screen.findByText("Aline")).toBeTruthy();
    fireEvent.change(document.getElementById("lc-seats")!, { target: { value: "" } });
    fireEvent.change(document.getElementById("lc-recording")!, {
      target: { value: "https://youtu.be/abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith("s1", {
        bookingOpen: true,
        seats: null,
        recordingUrl: "https://youtu.be/abc",
      })
    );
  });

  it("reads the number of places", () => {
    expect(parseSeats("")).toBeNull();
    expect(parseSeats("20")).toBe(20);
    expect(parseSeats("0")).toBeUndefined();
    expect(parseSeats("1.5")).toBeUndefined();
  });
});
