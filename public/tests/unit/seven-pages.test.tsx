import { describe, expect, it } from "vitest";
import {
  shownSubject,
  toConversations,
  type ChatMessage,
} from "@/features/messages/conversations";
import {
  applicationLabel,
  canWithdraw,
  isWaitingForAnswer,
  needsLearner,
} from "@/features/student/application-status";
import { buildCertificatePdfBytes } from "@/lib/utils/pdf-export";

const msg = (
  id: string,
  from: string,
  to: string,
  createdAt: string,
  extra: Partial<ChatMessage> = {}
): ChatMessage => ({
  id,
  senderId: from,
  recipientId: to,
  senderName: `Name ${from}`,
  senderRole: "admin",
  recipientName: `Name ${to}`,
  recipientRole: "admin",
  subject: "Message",
  body: id,
  readAt: null,
  createdAt,
  ...extra,
});

describe("chats", () => {
  it("makes one chat per person, newest chat first and oldest message first", () => {
    const chats = toConversations(
      [
        msg("3", "b", "me", "2026-01-03T00:00:00Z"),
        msg("2", "me", "a", "2026-01-02T00:00:00Z"),
        msg("1", "a", "me", "2026-01-01T00:00:00Z", { readAt: "2026-01-01T01:00:00Z" }),
      ],
      [{ id: "a", name: "A", role: "admin", label: "Songa Scholars Foundation" }],
      "me"
    );
    expect(chats.map((c) => c.id)).toEqual(["b", "a"]);
    expect(chats[1]?.messages.map((m) => m.id)).toEqual(["1", "2"]);
    expect(chats[1]?.name).toBe("Name a");
    expect(chats.map((c) => c.unread)).toEqual([1, 0]);
    expect(chats[1]?.label).toBe("Songa Scholars Foundation");
  });

  it("shows a subject only when it says something new", () => {
    const first = msg("1", "a", "me", "x", { subject: "Course welcome" });
    expect(shownSubject(first)).toBe("Course welcome");
    expect(shownSubject(msg("2", "me", "a", "x", { subject: "Re: Course welcome" }), first)).toBeNull();
    expect(shownSubject(msg("3", "me", "a", "x"))).toBeNull();
  });
});

describe("application words", () => {
  it("says who has to act", () => {
    expect(needsLearner("information_required")).toBe(true);
    expect(isWaitingForAnswer("information_required")).toBe(false);
    expect(isWaitingForAnswer("under_review")).toBe(true);
    expect(canWithdraw("accepted")).toBe(false);
    expect(applicationLabel("something_new")).toBe("something new");
  });
});

describe("certificate PDF", () => {
  const text = (studentName: string, extra = {}) =>
    new TextDecoder("latin1").decode(
      buildCertificatePdfBytes({
        studentName,
        programName: "Songa Girls Initiative",
        cohortName: "Money basics",
        issuedDate: "1 Jan 2026",
        verificationCode: "SONGA-2026-ABCD1234",
        ...extra,
      })
    );

  it("keeps accents in names and has a correct file index", () => {
    const pdf = text("Éric Uwāse");
    expect(pdf).toContain("(\\311ric Uwase) Tj");
    const start = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    expect(pdf.slice(start, start + 4)).toBe("xref");
    const stream = /<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/.exec(pdf);
    expect(stream?.[2]?.length).toBe(Number(stream?.[1]));
  });

  it("makes long names smaller and shows who signs", () => {
    const size = (pdf: string, name: string) =>
      Number(new RegExp(`F2 ([\\d.]+) Tf [\\d.]+ \\d+ Td \\(${name}\\)`).exec(pdf)?.[1]);
    const long = "Marie Claire Uwimana Mukandayisenga Nyiransabimana";
    expect(size(text("Aline"), "Aline")).toBe(30);
    expect(size(text(long), long)).toBeLessThan(30);
    expect(text("Aline", { signatoryName: "Grace M." })).toContain("(Grace M.) Tj");
  });
});
