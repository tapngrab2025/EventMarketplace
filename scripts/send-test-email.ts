/**
 * Sends one test email with the current .env settings, to check email works.
 *
 *   npm run email:test -- someone@example.com
 *
 * With EMAIL_TRANSPORT=smtp pointing at a Mailtrap testing inbox, the email lands in
 * that inbox (whatever address you give) and is never delivered to a real person.
 */
import "dotenv/config";
import { sendEmail } from "../server/email";

const to = process.argv[2];
if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  console.error("Usage: npm run email:test -- someone@example.com");
  process.exit(1);
}

const transport = (process.env.EMAIL_TRANSPORT || "ses").toLowerCase();
const sentAt = new Date().toLocaleString("en-GB");

sendEmail({
  to,
  subject: `Tap Grab Now test email (${transport})`,
  text: `This is a test email from Tap Grab Now, sent ${sentAt} using EMAIL_TRANSPORT=${transport}. If you can read this, email is working.`,
  html: `<p>This is a test email from <strong>Tap Grab Now</strong>, sent ${sentAt} using <code>EMAIL_TRANSPORT=${transport}</code>.</p><p>If you can read this, email is working.</p>`,
})
  .then(() => {
    console.log(`Test email sent to ${to} using EMAIL_TRANSPORT=${transport}.`);
    if (transport === "smtp") console.log("Check your Mailtrap inbox.");
  })
  .catch((error: unknown) => {
    console.error("Sending failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
