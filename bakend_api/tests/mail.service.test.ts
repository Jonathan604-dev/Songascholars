import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  setMailDeps,
} from "../src/services/mail.service.js";

describe("Transactional mail service", () => {
  const originalFrontend = process.env.FRONTEND_URL;

  afterEach(() => {
    setMailDeps(null);
    process.env.FRONTEND_URL = originalFrontend;
  });

  it("builds verification and reset links against FRONTEND_URL with encoded tokens", () => {
    process.env.FRONTEND_URL = "https://songa.example/";
    const verify = buildVerificationEmail({
      to: "a@b.co",
      firstName: "<Aline>",
      token: "tok/en+1",
    });
    expect(verify.text).toContain("https://songa.example/verify-email?token=tok%2Fen%2B1");
    expect(verify.html).toContain("&lt;Aline&gt;");
    expect(verify.html).not.toContain("<Aline>");

    const reset = buildPasswordResetEmail({ to: "a@b.co", token: "abc" });
    expect(reset.text).toContain("https://songa.example/reset-password?token=abc");
  });

  it("skips sending when SMTP is not configured", async () => {
    const send = vi.fn();
    setMailDeps({ isConfigured: () => false, send });
    await expect(
      sendVerificationEmail({ to: "a@b.co", firstName: "A", token: "t" })
    ).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends when configured and never throws on transport failure", async () => {
    const send = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("smtp down"));
    setMailDeps({ isConfigured: () => true, send });
    await expect(sendPasswordResetEmail({ to: "a@b.co", token: "t" })).resolves.toBe(true);
    await expect(sendPasswordResetEmail({ to: "a@b.co", token: "t" })).resolves.toBe(false);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toMatchObject({ to: "a@b.co" });
  });
});
