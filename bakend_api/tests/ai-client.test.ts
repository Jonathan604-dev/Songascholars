import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { askAi, isAiConfigured } from "../src/services/ai-client.js";
import { chatTurnSchema, feedbackPrompt, hidePersonalDetails } from "../src/services/ai-prompts.js";

const saved = { ...process.env };
let server: http.Server;
let received: Record<string, unknown> = {};
let headers: http.IncomingHttpHeaders = {};
let next: { status: number; body: unknown };

const message = (stop: string, text?: string) => ({
  status: 200,
  body: {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: text === undefined ? [] : [{ type: "text", text }],
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 },
  },
});
const ask = () =>
  askAi({ system: "Rules", messages: [{ role: "user", content: "Hi" }], schema: chatTurnSchema });

describe("AI client", () => {
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        received = JSON.parse(raw);
        headers = req.headers;
        res.writeHead(next.status, { "content-type": "application/json", "x-should-retry": "false" });
        res.end(JSON.stringify(next.body));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.ANTHROPIC_API_KEY = "test-key";
    delete process.env.ANTHROPIC_MODEL;
  });
  afterAll(() => {
    process.env = saved;
    server.close();
  });
  beforeEach(() => {
    received = {};
  });

  it("sends the request in the expected shape and reads the answer", async () => {
    next = message("end_turn", JSON.stringify({ reply: "Hello", concern: false }));
    const res = await ask();
    expect(res).toEqual({
      output: { reply: "Hello", concern: false },
      inputTokens: 110,
      outputTokens: 5,
    });
    expect(received.model).toBe("claude-opus-5-6");
    expect(received.fallbacks).toBe("default");
    expect(received.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    expect(headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
  });

  it("returns no output when the AI declines", async () => {
    next = message("refusal");
    expect((await ask()).output).toBeNull();
  });

  it("gives a plain error for cut-off answers and provider errors", async () => {
    next = message("max_tokens", '{"reply":"Hel');
    await expect(ask()).rejects.toThrow(/did not answer/);
    next = message("schema_enforcement_failed", "{}");
    await expect(ask()).rejects.toThrow(/did not answer/);
    next = { status: 401, body: { type: "error", error: { type: "authentication_error", message: "x" } } };
    await expect(ask()).rejects.toThrow(/key is not valid/);
  });

  it("is off without a key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect(isAiConfigured()).toBe(false);
    await expect(ask()).rejects.toThrow(/not connected/);
    process.env.ANTHROPIC_API_KEY = "test-key";
  });
});

describe("messages sent to the AI", () => {
  it("hides contact details and the student's name", () => {
    const safe = hidePersonalDetails(
      "I am Hope Uwase, call 0788 123 456 or +250 788 123 456, mail hope@mail.rw",
      ["Hope", "Uwase"]
    );
    expect(safe).toBe("I am [name] [name], call [phone] or [phone], mail [email]");
  });

  it("keeps ordinary words and amounts of money", () => {
    const text = "I hope to earn 15 000 000 RWF in 2026, or 2,500,000 at least";
    expect(hidePersonalDetails(text, ["Hope"])).toBe(text);
  });

  it("lists every skill for the feedback", () => {
    const prompt = feedbackPrompt({ title: "T", situation: "S", aiRole: "R", criteria: ["One", "Two"] });
    expect(prompt).toContain("- One\n- Two");
  });
});
