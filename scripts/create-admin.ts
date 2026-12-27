import { randomBytes } from "crypto";
import { db } from "../server/db";
import { users, system_settings } from "../shared/schema";
import { hashPassword } from "../server/auth";
import { eq } from "drizzle-orm";

// Seed accounts. Passwords come from the environment (e.g. SEED_ADMIN_PASSWORD); when one is not
// set, a random password is generated and printed once. Never commit real passwords here.
const seedAccounts = [
  { username: "adminTap", role: "admin", email: "adminTap@mail.com", passwordEnv: "SEED_ADMIN_PASSWORD" },
  { username: "vendorTap", role: "vendor", email: "vendorTap@mail.com", passwordEnv: "SEED_VENDOR_PASSWORD" },
  { username: "organizerTap", role: "organizer", email: "organizerTap@mail.com", passwordEnv: "SEED_ORGANIZER_PASSWORD" },
  { username: "customerTap", role: "customer", email: "customerTap@mail.com", passwordEnv: "SEED_CUSTOMER_PASSWORD" },
] as const;

async function createAdmin() {
  try {
    for (const account of seedAccounts) {
      // Check the username we actually create, so running the script twice is safe.
      const existing = await db.query.users.findFirst({
        where: eq(users.username, account.username),
      });
      if (existing) {
        console.log(`${account.username} already exists, skipping`);
        continue;
      }

      const fromEnv = process.env[account.passwordEnv];
      const password = fromEnv || randomBytes(12).toString("base64url");

      await db.insert(users).values({
        username: account.username,
        password: await hashPassword(password),
        role: account.role,
        email: account.email,
      });

      console.log(
        fromEnv
          ? `Created ${account.username} (${account.role}) with the password from ${account.passwordEnv}`
          : `Created ${account.username} (${account.role}) with generated password: ${password}`
      );
    }

    // Initialize feedback settings if not exists
    const existingSettings = await db.query.system_settings.findFirst({
      where: eq(system_settings.key, "feedback_enabled"),
    });

    if (!existingSettings) {
      await db.insert(system_settings).values({
        key: "feedback_enabled",
        value: "true",
        description: "Controls whether product feedback feature is enabled",
      });
    }
  } catch (error) {
    console.error("Error creating admin user:", error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

createAdmin();
