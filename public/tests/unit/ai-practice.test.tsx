import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LessonHelper } from "@/features/ai-practice/LessonHelper";
import { StaffAiPracticeView } from "@/features/ai-practice/StaffAiPracticeView";
import { StudentPracticeView } from "@/features/ai-practice/StudentPracticeView";
import { aiPracticeApi, type AiSetup, type MyAi } from "@/lib/api/ai-practice-api";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

const mine: MyAi = {
  available: true,
  programs: [{ id: "g", name: "Girls", messagesLeft: 5 }],
  scenarios: [
    { id: "s", programId: "g", title: "Job interview", situation: "At a shop", criteria: ["Listens"] },
  ],
  history: [],
};
const setup: AiSetup = {
  available: true,
  connected: false,
  programs: [{ id: "g", name: "Girls" }],
  settings: [
    {
      programId: "g",
      enabled: false,
      allowMinors: false,
      dailyLimit: 30,
      monthlyLimit: 3000,
      messagesThisMonth: 0,
      studentsThisMonth: 0,
    },
  ],
  scenarios: [],
  concerns: [],
};
const say = (text: string) => {
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

describe("AI practice", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("takes a student from the first line to feedback", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue(mine);
    vi.spyOn(aiPracticeApi, "start").mockResolvedValue({ id: "c" });
    vi.spyOn(aiPracticeApi, "getConversation").mockResolvedValue({
      id: "c",
      title: "Job interview",
      status: "open",
      feedback: null,
      concern: false,
      messages: [{ role: "ai", content: "Welcome" }],
    });
    vi.spyOn(aiPracticeApi, "send").mockImplementation(async (_id, text) => ({
      conversationId: "c",
      reply: `You said ${text}`,
      concern: false,
    }));
    vi.spyOn(aiPracticeApi, "finish").mockResolvedValue({
      feedback: {
        summary: "Nice work",
        criteria: [{ criterion: "Listens", result: "partly", comment: "You asked once." }],
        strengths: ["Polite"],
        nextSteps: ["Ask more"],
      },
    });
    render(<StudentPracticeView />);
    expect(await screen.findByText(/You are talking to an AI/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(await screen.findByText("Welcome")).toBeTruthy();
    const finish = screen.getByRole("button", { name: "Finish and get feedback" });
    expect(finish).toHaveProperty("disabled", true);
    say("one");
    await screen.findByText("You said one");
    say("two");
    await screen.findByText("You said two");
    fireEvent.click(finish);
    expect(await screen.findByText("Nice work")).toBeTruthy();
    expect(screen.getByText("Partly")).toBeTruthy();
    expect(screen.queryByLabelText("Your message")).toBeNull();
  });

  it("gives the text back when a message fails", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue(mine);
    vi.spyOn(aiPracticeApi, "askHelper").mockRejectedValue(new Error("down"));
    render(<LessonHelper cohortId="k" programName="Girls" lesson={{ id: "l", title: "Budget" }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ask about this lesson" }));
    say("My question");
    await waitFor(() =>
      expect(screen.getByLabelText("Your message")).toHaveProperty("value", "My question")
    );
  });

  it("shows support when a message suggests danger", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue(mine);
    vi.spyOn(aiPracticeApi, "askHelper").mockResolvedValue({
      conversationId: "c",
      reply: "I am sorry",
      concern: true,
    });
    render(<LessonHelper cohortId="k" programName="Girls" lesson={{ id: "l", title: "Budget" }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ask about this lesson" }));
    say("help");
    expect((await screen.findByRole("alert")).textContent).toMatch(/adult you trust/);
  });

  it("hides the helper when the AI is off for the program", async () => {
    const get = vi
      .spyOn(aiPracticeApi, "getMine")
      .mockResolvedValue({ ...mine, programs: [{ id: "o", name: "Other", messagesLeft: 5 }] });
    const { container } = render(<LessonHelper cohortId="k" programName="Girls" lesson={{ id: "l", title: "B" }} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("lets staff publish an example and change settings", async () => {
    vi.spyOn(aiPracticeApi, "getSetup").mockResolvedValue(setup);
    const saveScenario = vi.spyOn(aiPracticeApi, "saveScenario").mockResolvedValue({ id: "n" });
    const saveSettings = vi
      .spyOn(aiPracticeApi, "saveSettings")
      .mockResolvedValue(undefined as never);
    render(<StaffAiPracticeView />);
    expect(await screen.findByText(/not connected yet/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Students can use the AI"));
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() =>
      expect(saveSettings).toHaveBeenCalledWith("g", {
        enabled: true,
        allowMinors: false,
        dailyLimit: 30,
        monthlyLimit: 3000,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Job interview" }));
    fireEvent.click(await screen.findByRole("button", { name: "Show to students" }));
    await waitFor(() => expect(saveScenario).toHaveBeenCalled());
    expect(saveScenario.mock.calls[0][1]).toMatchObject({
      programId: "g",
      title: "Job interview",
      status: "published",
    });
    expect(saveScenario.mock.calls[0][1].criteria).toHaveLength(3);
  });
});
