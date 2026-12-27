import { createHash, createHmac } from "crypto";
import nodemailer, { type Transporter } from "nodemailer";

/*
 * How email leaves the app, chosen by EMAIL_TRANSPORT in .env:
 *   ses  (default)  Amazon SES, for production. Needs AWS_REGION, AWS_ACCESS_KEY_ID,
 *                   AWS_SECRET_ACCESS_KEY (and AWS_SESSION_TOKEN if temporary).
 *   smtp            Any SMTP server, e.g. a Mailtrap testing inbox, which catches every
 *                   email so nothing reaches real people. Needs SMTP_HOST, SMTP_PORT,
 *                   SMTP_USER, SMTP_PASS; SMTP_SECURE=true for port 465.
 *   log             Prints emails to the server console instead of sending them.
 * EMAIL_FROM is the sender address for all of them.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

const getRequiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Email is not configured. Set ${name}.`);
  return value;
};

const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const hmac = (key: Buffer | string, value: string) => createHmac("sha256", key).update(value, "utf8").digest();

const getSignatureKey = (secret: string, date: string, region: string) => {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, "ses");
  return hmac(serviceKey, "aws4_request");
};

/** Sends an email using the transport set by EMAIL_TRANSPORT (see the top of this file). */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const transport = (process.env.EMAIL_TRANSPORT || "ses").trim().toLowerCase();
  switch (transport) {
    case "ses":
      return sendWithSes(message);
    case "smtp":
      return sendWithSmtp(message);
    case "log":
      return logEmail(message);
    default:
      throw new Error(`Unknown EMAIL_TRANSPORT "${transport}". Use ses, smtp or log.`);
  }
}

let smtpTransporter: Transporter | undefined;

function getSmtpTransporter(): Transporter {
  if (!smtpTransporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    smtpTransporter = nodemailer.createTransport({
      host: getRequiredEnv("SMTP_HOST"),
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: { user: getRequiredEnv("SMTP_USER"), pass: getRequiredEnv("SMTP_PASS") },
    });
  }
  return smtpTransporter;
}

async function sendWithSmtp(message: EmailMessage): Promise<void> {
  await getSmtpTransporter().sendMail({
    from: getRequiredEnv("EMAIL_FROM"),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

async function logEmail(message: EmailMessage): Promise<void> {
  console.log(
    [
      "----- Email (EMAIL_TRANSPORT=log, not sent) -----",
      `From: ${process.env.EMAIL_FROM || "(EMAIL_FROM not set)"}`,
      `To: ${message.to}`,
      `Subject: ${message.subject}`,
      "",
      message.text,
      "-------------------------------------------------",
    ].join("\n"),
  );
}

/** Sends a transactional email through the AWS SES Query API using Signature V4. */
async function sendWithSes(message: EmailMessage): Promise<void> {
  const region = getRequiredEnv("AWS_REGION");
  const accessKeyId = getRequiredEnv("AWS_ACCESS_KEY_ID");
  const secretAccessKey = getRequiredEnv("AWS_SECRET_ACCESS_KEY");
  const from = getRequiredEnv("EMAIL_FROM");
  const host = `email.${region}.amazonaws.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const body = new URLSearchParams({
    Action: "SendEmail",
    Version: "2010-12-01",
    Source: from,
    "Destination.ToAddresses.member.1": message.to,
    "Message.Subject.Data": message.subject,
    "Message.Subject.Charset": "UTF-8",
    "Message.Body.Text.Data": message.text,
    "Message.Body.Text.Charset": "UTF-8",
    "Message.Body.Html.Data": message.html,
    "Message.Body.Html.Charset": "UTF-8",
  }).toString();
  const contentType = "application/x-www-form-urlencoded; charset=utf-8";
  const sessionToken = process.env.AWS_SESSION_TOKEN;
  const canonicalHeaders = [
    `content-type:${contentType}`,
    `host:${host}`,
    `x-amz-date:${amzDate}`,
    ...(sessionToken ? [`x-amz-security-token:${sessionToken}`] : []),
  ].join("\n") + "\n";
  const signedHeaders = sessionToken
    ? "content-type;host;x-amz-date;x-amz-security-token"
    : "content-type;host;x-amz-date";
  const credentialScope = `${dateStamp}/${region}/ses/aws4_request`;
  const canonicalRequest = ["POST", "/", "", canonicalHeaders, signedHeaders, hash(body)].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, hash(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", getSignatureKey(secretAccessKey, dateStamp, region))
    .update(stringToSign, "utf8")
    .digest("hex");

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "X-Amz-Date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (sessionToken) headers["X-Amz-Security-Token"] = sessionToken;

  const response = await fetch(`https://${host}/`, { method: "POST", headers, body });
  if (!response.ok) {
    throw new Error(`Email could not be sent through SES (${response.status}): ${await response.text()}`);
  }
}
