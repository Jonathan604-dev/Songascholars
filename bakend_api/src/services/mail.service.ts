// Transactional email (verification + password reset) over SMTP via nodemailer.
// When SMTP_HOST is not configured, emails are skipped with a warning so local
// development keeps working (non-production responses still expose the tokens).
import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { logger } from "../utils/logger.js";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

export interface MailDeps {
  send: (message: MailMessage) => Promise<void>;
  isConfigured: () => boolean;
}

let transporter: Transporter | null = null;
let customDeps: MailDeps | null = null;

export function setMailDeps(deps: MailDeps | null): void {
  customDeps = deps;
}

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim());
}

function getTransporter(): Transporter {
  if (!transporter) {
    const user = process.env.SMTP_USER?.trim();
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE ?? "false").toLowerCase() === "true",
      ...(user ? { auth: { user, pass: process.env.SMTP_PASS ?? "" } } : {}),
    });
  }
  return transporter;
}

const defaultDeps: MailDeps = {
  isConfigured: smtpConfigured,
  async send(message) {
    await getTransporter().sendMail({
      from:
        process.env.EMAIL_FROM ||
        "Songa Scholars Foundation <songascholars@gmail.com>",
      ...message,
    });
  },
};

function deps(): MailDeps {
  return customDeps ?? defaultDeps;
}

export function frontendUrl(path: string): string {
  const base = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout(heading: string, body: string, ctaLabel: string, ctaUrl: string): string {
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1E293B;background:#F5F6FA;padding:24px">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border-top:4px solid #EF863E">
<h1 style="color:#14265B;font-size:22px;margin:0 0 12px">${escapeHtml(heading)}</h1>
<p style="font-size:14px;line-height:1.6">${body}</p>
<p style="margin:24px 0"><a href="${escapeHtml(ctaUrl)}" style="background:#14265B;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(ctaLabel)}</a></p>
<p style="font-size:12px;color:#64748B">If the button doesn't work, copy this link into your browser:<br>${escapeHtml(ctaUrl)}</p>
<p style="font-size:12px;color:#64748B">Songa Scholars Foundation · Preparation Before Opportunity</p>
</div></body></html>`;
}

/** Never throws: a mail failure must not fail registration or reveal account existence. */
async function deliver(kind: string, message: MailMessage): Promise<boolean> {
  const d = deps();
  if (!d.isConfigured()) {
    logger.warn({ kind }, "SMTP not configured; transactional email skipped");
    return false;
  }
  try {
    await d.send(message);
    return true;
  } catch (err) {
    logger.error({ err, kind }, "Failed to send transactional email");
    return false;
  }
}

export function buildVerificationEmail(input: {
  to: string;
  firstName: string;
  token: string;
}): MailMessage {
  const url = frontendUrl(`/verify-email?token=${encodeURIComponent(input.token)}`);
  const greeting = `Hello ${input.firstName},`;
  return {
    to: input.to,
    subject: "Verify your Songa Scholars Foundation account",
    text: `${greeting}\n\nPlease verify your email address to activate your account:\n${url}\n\nIf you did not create this account, you can ignore this email.`,
    html: layout(
      "Verify your email address",
      `${escapeHtml(greeting)}<br><br>Thank you for creating a Songa Scholars Foundation account. Please confirm your email address to activate it. If you did not create this account, you can ignore this email.`,
      "Verify email",
      url
    ),
  };
}

export function buildPasswordResetEmail(input: { to: string; token: string }): MailMessage {
  const url = frontendUrl(`/reset-password?token=${encodeURIComponent(input.token)}`);
  return {
    to: input.to,
    subject: "Reset your Songa Scholars Foundation password",
    text: `We received a request to reset your password. Use this link to choose a new one:\n${url}\n\nIf you did not request this, you can ignore this email.`,
    html: layout(
      "Reset your password",
      "We received a request to reset your password. Use the button below to choose a new one. If you did not request this, you can ignore this email.",
      "Choose a new password",
      url
    ),
  };
}

export function isMailConfigured(): boolean {
  return deps().isConfigured();
}

function unsubscribeSignature(subscriberId: string): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error("JWT_ACCESS_SECRET is required to sign unsubscribe links");
  return crypto
    .createHmac("sha256", secret)
    .update(`newsletter-unsubscribe:${subscriberId}`)
    .digest("base64url");
}

/** Signed value for the unsubscribe link, so nobody can unsubscribe someone else. */
export function createUnsubscribeToken(subscriberId: string): string {
  return `${subscriberId}.${unsubscribeSignature(subscriberId)}`;
}

/** The subscriber the token was made for, or null when it was changed or is incomplete. */
export function readUnsubscribeToken(token: string): string | null {
  const [subscriberId = "", signature = ""] = token.split(".");
  if (!/^[0-9a-f-]{36}$/i.test(subscriberId)) return null;
  const expected = Buffer.from(unsubscribeSignature(subscriberId));
  const given = Buffer.from(signature);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given)
    ? subscriberId
    : null;
}

export interface NewsletterContent {
  subject: string;
  preheader?: string;
  headline?: string;
  body: string;
}

export function buildNewsletterEmail(
  input: NewsletterContent & { to: string; subscriberId: string }
): MailMessage {
  const unsubscribeUrl = frontendUrl(
    `/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(input.subscriberId))}`
  );
  const programsUrl = frontendUrl("/programs");
  const headline = input.headline || input.subject;
  return {
    to: input.to,
    subject: input.subject,
    text: `${headline}\n\n${input.body}\n\nExplore Songa programs: ${programsUrl}\n\nTo stop receiving this newsletter: ${unsubscribeUrl}`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1E293B;background:#F5F6FA;padding:24px">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.preheader ?? "")}</div>
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border-top:4px solid #EF863E">
<h1 style="color:#14265B;font-size:22px;margin:0 0 12px">${escapeHtml(headline)}</h1>
<p style="font-size:14px;line-height:1.6">${escapeHtml(input.body).replace(/\r?\n/g, "<br>")}</p>
<p style="margin:24px 0"><a href="${escapeHtml(programsUrl)}" style="background:#14265B;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Explore Songa Programs</a></p>
<p style="font-size:12px;color:#64748B">Songa Scholars Foundation · Preparation Before Opportunity</p>
<p style="font-size:12px;color:#64748B">You receive this because you subscribed to our newsletter. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748B">Unsubscribe</a></p>
</div></body></html>`,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
  };
}

export function sendNewsletterEmail(
  input: NewsletterContent & { to: string; subscriberId: string }
): Promise<boolean> {
  return deliver("newsletter", buildNewsletterEmail(input));
}

export function buildAlertEmail(input: {
  to: string;
  firstName: string;
  title: string;
  body: string;
  link: string;
}): MailMessage {
  const url = frontendUrl(input.link);
  const greeting = `Hello ${input.firstName},`;
  const why = "You can turn these emails off in your account settings.";
  return {
    to: input.to,
    subject: input.title,
    text: `${greeting}\n\n${input.body}\n${url}\n\n${why}`,
    html: layout(
      input.title,
      `${escapeHtml(greeting)}<br><br>${escapeHtml(input.body)}<br><br><span style="font-size:12px;color:#64748B">${why}</span>`,
      "Open Songa Academy",
      url
    ),
  };
}

export function sendAlertEmail(input: Parameters<typeof buildAlertEmail>[0]): Promise<boolean> {
  return deliver("alert", buildAlertEmail(input));
}

export function sendWelcomeEmail(input: {
  to: string;
  name: string;
  url: string;
}): Promise<boolean> {
  const greeting = `Hello ${input.name},`;
  const body =
    "Songa Scholars Foundation made an account for you. Choose your password to sign in. The link works for 7 days.";
  return deliver("welcome", {
    to: input.to,
    subject: "Your Songa Academy account is ready",
    text: `${greeting}\n\n${body}\n${input.url}`,
    html: layout(
      "Your account is ready",
      `${escapeHtml(greeting)}<br><br>${escapeHtml(body)}`,
      "Choose my password",
      input.url
    ),
  });
}

export function sendVerificationEmail(input: {
  to: string;
  firstName: string;
  token: string;
}): Promise<boolean> {
  return deliver("email_verification", buildVerificationEmail(input));
}

export function sendPasswordResetEmail(input: {
  to: string;
  token: string;
}): Promise<boolean> {
  return deliver("password_reset", buildPasswordResetEmail(input));
}
