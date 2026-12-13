// Email dispatch service using Nodemailer SMTP (with safe structured fallback when SMTP env is unset).
import nodemailer from "nodemailer";
import { logger } from "../utils/logger.js";

export interface EmailDispatchResult {
  sent: boolean;
  deliveryMode: "smtp" | "recorded";
  to: string;
  subject: string;
  courseUrl?: string;
  messageId?: string;
  error?: string;
}

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendApplicationAcceptedEmail(params: {
  to: string;
  applicantFirstName: string;
  courseTitle: string;
  courseSlug: string;
  programName: string;
  reference: string;
  reviewerNote?: string;
}): Promise<EmailDispatchResult> {
  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const courseUrl = `${frontendUrl}/applicant/courses/${params.courseSlug}`;
  const fromAddress =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    "Songa Scholars Foundation <songascholars@gmail.com>";

  const subject = `Congratulations! You are accepted to start "${params.courseTitle}"`;

  const noteBlockText = params.reviewerNote
    ? `\nNote from your Program Coordinator:\n${params.reviewerNote}\n`
    : "";

  const text = [
    `Dear ${params.applicantFirstName},`,
    "",
    `Congratulations! Your application (${params.reference}) for "${params.courseTitle}" under ${params.programName} has been ACCEPTED.`,
    "",
    "You are now allowed to start studying your course online in your Songa Scholars portal:",
    courseUrl,
    noteBlockText,
    "Log in with your applicant account to access all online course modules, track your progress, and prepare before opportunity.",
    "",
    "Warm regards,",
    "Songa Scholars Foundation",
    "Kigali, Rwanda",
  ].join("\n");

  const noteBlockHtml = params.reviewerNote
    ? `<div style="margin:16px 0;padding:12px 16px;background:#FFF7F0;border-left:4px solid #EF863E;border-radius:6px;color:#14265B;font-size:14px;"><strong>Note from your Coordinator:</strong><br/>${params.reviewerNote
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</div>`
    : "";

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">
      <div style="background:#14265B;padding:24px 28px;border-bottom:4px solid #EF863E;color:#FFFFFF;">
        <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#EF863E;font-weight:bold;">Songa Scholars Foundation</p>
        <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;">Application Accepted — Start Your Course</h1>
      </div>
      <div style="padding:24px 28px;color:#1E293B;font-size:15px;line-height:1.6;">
        <p style="margin-top:0;">Dear <strong>${params.applicantFirstName}</strong>,</p>
        <p>Congratulations! Your application (<strong>${params.reference}</strong>) for <strong>${params.courseTitle}</strong> under <strong>${params.programName}</strong> has been <strong>accepted</strong>.</p>
        <p>You are now allowed to start studying your course online directly in your Songa Scholar account.</p>
        ${noteBlockHtml}
        <p style="margin:24px 0;">
          <a href="${courseUrl}" style="display:inline-block;background:#EF863E;color:#14265B;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:8px;">Start Studying Online</a>
        </p>
        <p style="font-size:13px;color:#64748B;">Or open this link in your browser: <a href="${courseUrl}" style="color:#14265B;">${courseUrl}</a></p>
      </div>
      <div style="background:#F8FAFC;padding:16px 28px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
        Songa Scholars Foundation · Preparation Before Opportunity · Kigali, Rwanda
      </div>
    </div>
  `;

  const transporter = getSmtpTransporter();
  if (!transporter) {
    logger.info(
      {
        to: params.to,
        subject,
        courseUrl,
        reference: params.reference,
        deliveryMode: "recorded",
      },
      "Acceptance email recorded (configure SMTP_HOST, SMTP_USER, SMTP_PASS in .env for live inbox delivery)"
    );
    return {
      sent: false,
      deliveryMode: "recorded",
      to: params.to,
      subject,
      courseUrl,
    };
  }

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to: params.to,
      subject,
      text,
      html,
    });
    logger.info(
      { to: params.to, subject, messageId: info.messageId },
      "Acceptance email sent via SMTP"
    );
    return {
      sent: true,
      deliveryMode: "smtp",
      to: params.to,
      subject,
      courseUrl,
      messageId: info.messageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP send failed";
    logger.error({ err, to: params.to }, "Failed to send acceptance email via SMTP");
    return {
      sent: false,
      deliveryMode: "recorded",
      to: params.to,
      subject,
      courseUrl,
      error: message,
    };
  }
}
