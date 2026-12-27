import type { Request } from "express";
import { sendEmail } from "./email";

/*
 * Account and stall-application emails. Links use APP_URL from .env (for example
 * https://tapgrabnow.com). Without it, production falls back to tapgrabnow.com and
 * development to the address the request came in on. Production never builds links from
 * the request's Host header, so a forged header can't point a reset link at another site.
 */
export function appUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return "https://tapgrabnow.com";
  return `${req.protocol}://${req.get("host")}`;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const roleName = (role: "vendor" | "organizer") => (role === "vendor" ? "vendor" : "organiser");

const formatExpiry = (date: Date) =>
  date.toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  }) + " (Sri Lanka time)";

/** One simple branded layout for every account email, plus a plain-text version. */
function layout(input: {
  to: string;
  subject: string;
  greeting: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  footnote?: string;
}) {
  const { greeting, paragraphs, button, footnote } = input;
  const text = [
    greeting,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(button ? [`${button.label}: ${button.url}`, ""] : []),
    ...(footnote ? [footnote, ""] : []),
    "Tap Grab Now",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(input.subject)}</title></head>
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:32px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
          <tr><td style="background:#0a1172;padding:22px 32px;color:#ffffff;font-size:20px;font-weight:700">Tap Grab Now</td></tr>
          <tr><td style="padding:32px">
            <p style="margin:0 0 16px;font-size:16px;line-height:1.6">${escapeHtml(greeting)}</p>
            ${paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(p)}</p>`).join("")}
            ${
              button
                ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#ff5f45;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:10px">${escapeHtml(button.label)}</a></p>
            <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#6b7280">If the button doesn’t work, copy this link into your browser:<br /><a href="${escapeHtml(button.url)}" style="color:#0a1172;word-break:break-all">${escapeHtml(button.url)}</a></p>`
                : ""
            }
            ${footnote ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#6b7280">${escapeHtml(footnote)}</p>` : ""}
          </td></tr>
        </table>
        <p style="margin:16px 0 0;font-size:12px;color:#9ca3af">Tap Grab Now · Colombo, Sri Lanka</p>
      </td></tr>
    </table>
  </body>
</html>`;

  return sendEmail({ to: input.to, subject: input.subject, text, html });
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";

export function sendApplicationReceivedEmail(input: { to: string; name: string; businessName: string }) {
  return layout({
    to: input.to,
    subject: "We’ve received your stall application",
    greeting: `Hi ${firstName(input.name)},`,
    paragraphs: [
      `Thanks for applying to sell with Tap Grab Now. We’ve received your application for ${input.businessName}.`,
      "Our team will review it and get back to you, usually within two working days.",
    ],
    footnote: "You don’t need to do anything else for now.",
  });
}

/** For applicants who already have an account: their role has been upgraded. */
export function sendApplicationApprovedEmail(input: {
  to: string;
  name: string;
  role: "vendor" | "organizer";
  loginUrl: string;
}) {
  return layout({
    to: input.to,
    subject: `You’re approved as a Tap Grab Now ${roleName(input.role)}`,
    greeting: `Hi ${firstName(input.name)},`,
    paragraphs: [
      `Good news: your application has been approved and your account now has ${roleName(input.role)} access.`,
      `Log in with your usual details to open your ${roleName(input.role)} dashboard.`,
    ],
    button: { label: "Log in", url: input.loginUrl },
  });
}

/** For approved applicants without an account: a link to set one up. */
export function sendInviteEmail(input: {
  to: string;
  name: string;
  businessName: string;
  role: "vendor" | "organizer";
  url: string;
  expiresAt: Date;
}) {
  return layout({
    to: input.to,
    subject: `Set up your Tap Grab Now ${roleName(input.role)} account`,
    greeting: `Hi ${firstName(input.name)},`,
    paragraphs: [
      `Good news: your application for ${input.businessName} has been approved.`,
      `Choose a password to set up your ${roleName(input.role)} account. It takes less than a minute.`,
    ],
    button: { label: "Set up my account", url: input.url },
    footnote: `This link works once and expires on ${formatExpiry(input.expiresAt)}. If it expires, contact us and we’ll send a new one.`,
  });
}

export function sendPasswordResetEmail(input: { to: string; name: string; url: string; expiresAt: Date }) {
  return layout({
    to: input.to,
    subject: "Reset your Tap Grab Now password",
    greeting: `Hi ${firstName(input.name)},`,
    paragraphs: ["We received a request to reset the password for your Tap Grab Now account."],
    button: { label: "Choose a new password", url: input.url },
    footnote: `This link works once and expires on ${formatExpiry(input.expiresAt)}. If you didn’t ask for this, you can ignore this email; your password won’t change.`,
  });
}

export function sendPasswordChangedEmail(input: { to: string; name: string; helpUrl: string }) {
  return layout({
    to: input.to,
    subject: "Your Tap Grab Now password was changed",
    greeting: `Hi ${firstName(input.name)},`,
    paragraphs: [
      "The password for your Tap Grab Now account was just changed.",
      "If this was you, there’s nothing else to do. If it wasn’t, contact us straight away.",
    ],
    button: { label: "Contact us", url: input.helpUrl },
  });
}

/** Sends without failing the request; returns whether it went. */
export async function trySend(label: string, send: () => Promise<void>): Promise<boolean> {
  try {
    await send();
    return true;
  } catch (error) {
    console.error(`Email failed (${label}):`, error instanceof Error ? error.message : error);
    return false;
  }
}
