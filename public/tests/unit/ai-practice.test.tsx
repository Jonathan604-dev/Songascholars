import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LessonHelper } from "@/features/ai-practice/LessonHelper";
import { StaffAiPracticeView } from "@/features/ai-practice/StaffAiPracticeView";
import { StudentPracticeView } from "@/features/ai-practice/StudentPracticeView";
import {
  aiPracticeApi,
  type AiMessage,
  type AiSetup,
  type MyAi,
} from "@/lib/api/ai-practice-api";

const nav = vi.hoisted(() => ({ query: "", rerender: () => {} }));
vi.mock("next/navigation", async () => {
  const React = await import("react");
  return {
    useRouter: () => ({
      push: (href: string) => {
        nav.query = href.split("?")[1] ?? "";
        nav.rerender();
      },
    }),
    usePathname: () => "/",
    useSearchParams: () => {
      const [, set] = React.useState(0);
      nav.rerender = () => set((n) => n + 1);
      return new URLSearchParams(nav.query);
    },
  };
});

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
  reason: null,
  totals: { finished: 0, unfinished: 0 },
  programs: [{ id: "g", name: "Girls", messagesLeft: 5, limitReached: null }],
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
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    nav.query = "";
  });

  const past = {
    id: "c1",
    scenarioId: "s",
    title: "Job interview",
    updatedAt: "2026-12-01T10:00:00Z",
  };

  it("says why practice is closed and keeps past feedback", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue({
      ...mine,
      available: false,
      reason: "under_18",
      programs: [],
      scenarios: [],
      totals: { finished: 1, unfinished: 0 },
      history: [{ ...past, status: "finished", skillsDone: 2, skills: 3, canContinue: false }],
    });
    render(<StudentPracticeView />);
    expect(await screen.findByText(/aged 18 and over/)).toBeTruthy();
    expect(screen.getByText(/2 of 3 skills done well/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "See feedback" })).toBeTruthy();
  });

  it("continues an open practice, and starts no new one when the messages are used", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue({
      ...mine,
      programs: [{ id: "g", name: "Girls", messagesLeft: 0, limitReached: "day" }],
      totals: { finished: 0, unfinished: 1 },
      history: [{ ...past, status: "open", skillsDone: 0, skills: 0, canContinue: true }],
    });
    vi.spyOn(aiPracticeApi, "getConversation").mockResolvedValue({
      id: "c1",
      title: "Job interview",
      status: "open",
      feedback: null,
      concern: false,
      messages: [
        { role: "ai", content: "Welcome" },
        { role: "student", content: "one" },
        { role: "student", content: "two" },
      ],
      practice: {
        situation: "At a shop",
        criteria: ["Listens"],
        scenarioId: "s",
        canContinue: true,
        chatLeft: 28,
        messagesLeft: 0,
        limitReached: "day",
      },
    });
    render(<StudentPracticeView />);
    const again = await screen.findByRole("button", { name: "Start a new one" });
    expect(again).toHaveProperty("disabled", true);
    fireEvent.click(screen.getAllByRole("button", { name: "Continue" })[0]);
    expect(await screen.findByText(/still finish and get feedback now/)).toBeTruthy();
    expect(screen.getByLabelText("Your message")).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Finish and get feedback" })).toHaveProperty(
      "disabled",
      false
    );
  });

  it("does not ask to send again when the server already saved the message", async () => {
    nav.query = "chat=c1";
    const chat = {
      id: "c1",
      title: "Job interview",
      status: "open" as const,
      feedback: null,
      concern: false,
      messages: [{ role: "ai" as const, content: "Welcome" }],
    };
    vi.spyOn(aiPracticeApi, "getConversation")
      .mockResolvedValueOnce(chat)
      .mockResolvedValue({
        ...chat,
        messages: [
          ...chat.messages,
          { role: "student", content: "Hello" },
          { role: "ai", content: "Nice to meet you" },
        ],
      });
    vi.spyOn(aiPracticeApi, "send").mockRejectedValue(new Error("Failed to fetch"));
    render(<StudentPracticeView />);
    await screen.findByText("Welcome");
    say("Hello");
    expect(await screen.findByText("Nice to meet you")).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("Your message")).toHaveProperty("value", ""));
  });

  it("offers to try again when the page cannot load", async () => {
    const get = vi.spyOn(aiPracticeApi, "getMine").mockRejectedValueOnce(new Error("down"));
    get.mockResolvedValue(mine);
    render(<StudentPracticeView />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Start" })).toBeTruthy();
  });

  it("takes a student from the first line to feedback", async () => {
    vi.spyOn(aiPracticeApi, "getMine").mockResolvedValue(mine);
    vi.spyOn(aiPracticeApi, "start").mockResolvedValue({ id: "c" });
    const messages: AiMessage[] = [{ role: "ai", content: "Welcome" }];
    vi.spyOn(aiPracticeApi, "getConversation").mockImplementation(async () => ({
      id: "c",
      title: "Job interview",
      status: "open",
      feedback: null,
      concern: false,
      messages: [...messages],
    }));
    vi.spyOn(aiPracticeApi, "send").mockImplementation(async (_id, text) => {
      const reply = `You said ${text}`;
      messages.push({ role: "student", content: text }, { role: "ai", content: reply });
      return { conversationId: "c", reply, concern: false };
    });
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
      .mockResolvedValue({ ...mine, programs: [{ id: "o", name: "Other", messagesLeft: 5, limitReached: null }] });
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
