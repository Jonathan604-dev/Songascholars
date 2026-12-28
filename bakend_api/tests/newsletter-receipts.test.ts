import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendNewsletterCampaign, setCmsServiceDeps } from "../src/services/cms.service.js";
import { attachReceipt, setFinanceServiceDeps } from "../src/services/finance.service.js";
import {
  buildNewsletterEmail,
  createUnsubscribeToken,
  readUnsubscribeToken,
  setMailDeps,
  type MailMessage,
} from "../src/services/mail.service.js";
import { getPrivateDocumentDownloadUrl, setMediaServiceDeps } from "../src/services/media.service.js";

type Handler = (sql: string, params: readonly unknown[]) => unknown[];
const fakeQuery =
  (handler: Handler) =>
  async <T extends QueryResultRow = QueryResultRow>(text: string, params: readonly unknown[] = []) => {
    const rows = handler(text.replace(/\s+/g, " ").trim(), params);
    return { rows, rowCount: rows.length } as unknown as QueryResult<T>;
  };

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const editor = { id: "editor", role: "content_editor" } as Parameters<typeof sendNewsletterCampaign>[0];
const content = { subject: "News", headline: "Hello", body: "First line\nSecond <b>line</b>" };
const savedSecret = process.env.JWT_ACCESS_SECRET;

beforeEach(() => {
  process.env.JWT_ACCESS_SECRET = "newsletter-test-secret-minimum-32-characters";
});
afterEach(() => {
  process.env.JWT_ACCESS_SECRET = savedSecret;
  setMailDeps(null);
  setCmsServiceDeps(null);
  setFinanceServiceDeps(null);
  setMediaServiceDeps(null);
});

describe("newsletter", () => {
  it("accepts only unsubscribe links that were not changed", () => {
    const token = createUnsubscribeToken(ID);
    expect(readUnsubscribeToken(token)).toBe(ID);
    expect(readUnsubscribeToken(token.replace(ID, OTHER))).toBeNull();
    expect(readUnsubscribeToken(ID)).toBeNull();
    expect(readUnsubscribeToken("nonsense")).toBeNull();
  });

  it("escapes the text and always has an unsubscribe link", () => {
    const mail = buildNewsletterEmail({ ...content, to: "a@b.co", subscriberId: ID });
    expect(mail.html).toContain("First line<br>Second &lt;b&gt;line&lt;/b&gt;");
    expect(mail.html).toContain("/unsubscribe?token=");
    expect(mail.text).toContain("/unsubscribe?token=");
    expect(mail.headers?.["List-Unsubscribe"]).toContain("/unsubscribe?token=");
  });

  it("sends nothing when email is not set up", async () => {
    setMailDeps({ isConfigured: () => false, send: vi.fn() });
    setCmsServiceDeps({ query: fakeQuery(() => []) });
    await expect(sendNewsletterCampaign(editor, content)).rejects.toThrow(/not set up/);
  });

  it("emails each subscriber once, refuses a second send meanwhile and reports failures", async () => {
    const sent: MailMessage[] = [];
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    setMailDeps({
      isConfigured: () => true,
      send: async (message) => {
        await gate;
        if (message.to.startsWith("bad")) throw new Error("rejected");
        sent.push(message);
      },
    });
    const logs: unknown[][] = [];
    const notices: unknown[][] = [];
    setCmsServiceDeps({
      query: fakeQuery((sql, params) => {
        if (sql.includes("FROM newsletter_subscribers")) {
          expect(sql).toContain("status = 'subscribed'");
          return ["a@x.co", "bad@x.co", "c@x.co"].map((email) => ({ id: ID, email }));
        }
        if (sql.startsWith("INSERT INTO audit_logs")) logs.push([...params]);
        if (sql.startsWith("INSERT INTO notifications")) notices.push([...params]);
        return [];
      }),
    });

    await expect(sendNewsletterCampaign(editor, content)).resolves.toMatchObject({ recipientCount: 3 });
    await expect(sendNewsletterCampaign(editor, content)).rejects.toThrow(/being sent now/);
    release();
    await vi.waitFor(() => expect(notices).toHaveLength(1));
    expect(sent.map((m) => m.to)).toEqual(["a@x.co", "c@x.co"]);
    expect(logs.at(-1)?.slice(1)).toEqual([
      "newsletter_sent",
      "'News' was sent to 2 of 3 subscribers",
      "failed",
    ]);
    expect(notices[0]?.[2]).toContain("1 could not be delivered");
  });
});

describe("receipts", () => {
  const finance = { id: "fin", role: "finance" } as Parameters<typeof attachReceipt>[0];

  function useFinance(linked: boolean, found = true) {
    const ran: Array<{ sql: string; params: readonly unknown[] }> = [];
    const query = fakeQuery((sql, params) => {
      ran.push({ sql, params });
      if (sql.startsWith("SELECT id FROM transactions")) return found ? [{ id: ID }] : [];
      if (sql.startsWith("UPDATE uploaded_documents")) return linked ? [{ id: OTHER }] : [];
      return [];
    });
    setFinanceServiceDeps({ query, transaction: (fn) => fn({ query }) });
    return ran;
  }

  it("links only the user's own unused file", async () => {
    const ran = useFinance(true);
    await attachReceipt(finance, ID, { documentId: OTHER, category: "Receipt" });
    const update = ran.find((q) => q.sql.startsWith("UPDATE uploaded_documents"));
    expect(update?.params).toEqual([ID, "Receipt", OTHER, "fin"]);
    expect(update?.sql).toContain("owner_id = $4");
    expect(update?.sql).toContain("application_id IS NULL AND submission_id IS NULL");
  });

  it("refuses other files and unknown transactions", async () => {
    useFinance(false);
    await expect(attachReceipt(finance, ID, { documentId: OTHER })).rejects.toThrow(/cannot be added/);
    useFinance(true, false);
    await expect(attachReceipt(finance, ID, { documentId: OTHER })).rejects.toThrow(/not found/);
  });

  it("does not open receipts for coordinators and managers", async () => {
    setMediaServiceDeps({
      query: fakeQuery((sql) =>
        sql.includes("FROM uploaded_documents d")
          ? [{ id: OTHER, owner_id: "fin", transaction_id: ID, program_id: null }]
          : []
      ),
    });
    const manager = { id: "m", role: "manager", assignedProgramIds: [] } as unknown as Parameters<
      typeof getPrivateDocumentDownloadUrl
    >[0];
    await expect(getPrivateDocumentDownloadUrl(manager, OTHER)).rejects.toThrow(/permission/);
  });
});
