import type { Express, Request } from "express";
import { hashPassword, publicUser } from "./auth";
import { storage } from "./storage";
import { hourlyLimit } from "./rate-limit";
import { createAccountToken, findUsableToken, revokeAccountTokens, useAccountToken } from "./account-tokens";
import { appUrl, sendPasswordChangedEmail, sendPasswordResetEmail, trySend } from "./account-emails";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK_GONE = "This link has expired or has already been used.";

async function displayName(userId: number, fallback: string) {
  const [profile] = await storage.getUserProfile(userId);
  return [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || fallback;
}

/** Same username rule as sign-up: made from the email address, made unique. */
async function usernameFromEmail(email: string) {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 20) || "user";
  let username = base;
  while (await storage.getUserByUsername(username)) {
    username = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return username;
}

const logIn = (req: Request, user: Express.User) =>
  new Promise<void>((resolve, reject) => req.login(user, (err) => (err ? reject(err) : resolve())));

/** Forgot password, reset password, and accepting a stall-application invite. */
export function registerAccountRoutes(app: Express) {
  const resetLimit = hourlyLimit(5);

  // Always answers the same way, so the form can't be used to find out who has an account.
  app.post("/api/password-reset", async (req, res) => {
    const ip = req.ip ?? "unknown";
    if (!resetLimit.allowed(ip)) {
      return res.status(429).json({ message: "Too many requests from this connection. Please try again later." });
    }
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ message: "Enter a valid email address." });
    resetLimit.record(ip);

    try {
      const user = await storage.findUserByEmailInsensitive(email);
      if (user && user.status === "active" && user.email) {
        const { token, expiresAt } = await createAccountToken({ purpose: "reset", email: user.email, userId: user.id });
        // Not awaited: the reply mustn't take longer when the account exists, or the
        // timing would reveal who has an account.
        void trySend("password reset", async () =>
          sendPasswordResetEmail({
            to: user.email!,
            name: await displayName(user.id, user.username),
            url: `${appUrl(req)}/reset-password?token=${token}`,
            expiresAt,
          }),
        );
      }
    } catch (error) {
      console.error("Password reset request failed", error);
    }
    res.json({ ok: true });
  });

  /** Lets the reset and set-up pages check a link before showing the form. */
  app.post("/api/account-links/check", async (req, res) => {
    const purpose = req.body?.purpose === "invite" ? "invite" : req.body?.purpose === "reset" ? "reset" : null;
    if (!purpose) return res.status(400).json({ message: "Unknown link." });
    const row = await findUsableToken(String(req.body?.token ?? ""), purpose);
    if (!row) return res.status(410).json({ message: LINK_GONE });

    if (purpose === "reset") return res.json({ purpose, email: row.email });
    const application = row.applicationId ? await storage.getVendorApplication(row.applicationId) : undefined;
    const existing = await storage.findUserByEmailInsensitive(row.email);
    res.json({
      purpose,
      email: row.email,
      role: row.role,
      name: application?.name ?? "",
      phone: application?.phone ?? "",
      businessName: application?.businessName ?? "",
      hasAccount: !!existing,
    });
  });

  app.post("/api/password-reset/confirm", async (req, res, next) => {
    const password = req.body?.password;
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ message: "Use at least 8 characters for your password." });
    }
    try {
      const row = await findUsableToken(String(req.body?.token ?? ""), "reset");
      const user = row?.userId ? await storage.getUser(row.userId) : undefined;
      if (!row || !user || user.status !== "active") return res.status(410).json({ message: LINK_GONE });
      if (!(await useAccountToken(row.id))) return res.status(410).json({ message: LINK_GONE });

      const updated = await storage.updateUserPassword(user.id, await hashPassword(password));
      await revokeAccountTokens({ purpose: "reset", userId: user.id });
      if (user.email) {
        await trySend("password changed", async () =>
          sendPasswordChangedEmail({
            to: user.email!,
            name: await displayName(user.id, user.username),
            helpUrl: `${appUrl(req)}/contact?topic=account`,
          }),
        );
      }
      await logIn(req, updated ?? user);
      res.json(publicUser(updated ?? user));
    } catch (error) {
      next(error);
    }
  });

  /**
   * Accepts an invite from an approved stall application: creates the account with the
   * granted role and logs it in. If an account with that email appeared meanwhile, the
   * link (which proves they own the inbox) just gives that account the role.
   */
  app.post("/api/account-links/invite", async (req, res, next) => {
    try {
      const row = await findUsableToken(String(req.body?.token ?? ""), "invite");
      if (!row || !row.role) return res.status(410).json({ message: LINK_GONE });

      const existing = await storage.findUserByEmailInsensitive(row.email);
      if (existing) {
        if (existing.status !== "active") {
          return res.status(403).json({ message: "This account is inactive. Contact us for help." });
        }
        if (!(await useAccountToken(row.id))) return res.status(410).json({ message: LINK_GONE });
        const user = existing.role === "admin" ? existing : (await storage.updateUseRole(existing.id, row.role)) ?? existing;
        if (row.applicationId) await storage.updateVendorApplication(row.applicationId, { userId: user.id });
        await logIn(req, user);
        return res.json(publicUser(user));
      }

      const password = req.body?.password;
      const fullName = String(req.body?.fullName ?? "").trim();
      const phoneNumber = String(req.body?.phoneNumber ?? "").trim();
      if (!fullName) return res.status(400).json({ message: "Please enter your name." });
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({ message: "Use at least 8 characters for your password." });
      }
      if (!(await useAccountToken(row.id))) return res.status(410).json({ message: LINK_GONE });

      const user = await storage.createUser({
        username: await usernameFromEmail(row.email),
        email: row.email,
        password: await hashPassword(password),
        role: row.role,
      });
      const [firstName, ...rest] = fullName.split(/\s+/);
      await storage.createOrUpdateProfile(user.id, {
        userId: user.id,
        gender: "not_to_disclose",
        phoneNumber,
        firstName,
        lastName: rest.join(" ") || null,
      });
      if (row.applicationId) await storage.updateVendorApplication(row.applicationId, { userId: user.id });
      await logIn(req, user);
      res.status(201).json(publicUser(user));
    } catch (error) {
      next(error);
    }
  });
}
