import { createHash, randomBytes } from "crypto";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { accountTokens, type AccountToken } from "@shared/schema";
import { db } from "./db";

/** How long each kind of link works. */
export const TOKEN_TTL_HOURS = { invite: 72, reset: 1 } as const;

type Purpose = AccountToken["purpose"];

const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

/**
 * Creates a one-time link token and returns the raw value for the email. Only its hash
 * is stored, so a database leak doesn't expose working links. Earlier unused links of the
 * same kind for the same person (or application) stop working.
 */
export async function createAccountToken(input: {
  purpose: Purpose;
  email: string;
  userId?: number | null;
  applicationId?: number | null;
  role?: "vendor" | "organizer" | null;
}): Promise<{ token: string; expiresAt: Date }> {
  await revokeAccountTokens(input);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS[input.purpose] * 60 * 60 * 1000);
  await db.insert(accountTokens).values({
    tokenHash: hashToken(token),
    purpose: input.purpose,
    email: input.email.trim().toLowerCase(),
    userId: input.userId ?? null,
    applicationId: input.applicationId ?? null,
    role: input.role ?? null,
    expiresAt,
    // Set here rather than by the database default, so all token times are in the same
    // (UTC) clock as expiresAt; the database server runs on Sri Lanka time.
    createdAt: new Date(),
  });
  return { token, expiresAt };
}

/** The token row if the link is the right kind, unused and not expired. */
export async function findUsableToken(token: string, purpose: Purpose): Promise<AccountToken | undefined> {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return undefined;
  const [row] = await db
    .select()
    .from(accountTokens)
    .where(
      and(
        eq(accountTokens.tokenHash, hashToken(token)),
        eq(accountTokens.purpose, purpose),
        isNull(accountTokens.usedAt),
        gt(accountTokens.expiresAt, new Date()),
      ),
    );
  return row;
}

/**
 * Marks a link used. Returns false if it was already used in the meantime, so two
 * simultaneous submits can't both succeed.
 */
export async function useAccountToken(id: number): Promise<boolean> {
  const rows = await db
    .update(accountTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(accountTokens.id, id), isNull(accountTokens.usedAt)))
    .returning({ id: accountTokens.id });
  return rows.length === 1;
}

/** Stops unused links of a kind working for a user, email or application. */
export async function revokeAccountTokens(input: {
  purpose: Purpose;
  email?: string;
  userId?: number | null;
  applicationId?: number | null;
}): Promise<void> {
  const who = [
    input.userId ? eq(accountTokens.userId, input.userId) : undefined,
    input.applicationId ? eq(accountTokens.applicationId, input.applicationId) : undefined,
    input.email ? sql`lower(${accountTokens.email}) = ${input.email.trim().toLowerCase()}` : undefined,
  ].filter((c): c is NonNullable<typeof c> => !!c);
  if (!who.length) return;
  await db
    .update(accountTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(accountTokens.purpose, input.purpose), isNull(accountTokens.usedAt), or(...who)));
}

/** The latest invite for each application, for the admin screen. */
export async function latestInvites(applicationIds: number[]) {
  type Invite = Pick<AccountToken, "createdAt" | "expiresAt" | "usedAt" | "role">;
  if (!applicationIds.length) return new Map<number, Invite>();
  const rows = await db
    .select({
      applicationId: accountTokens.applicationId,
      createdAt: accountTokens.createdAt,
      expiresAt: accountTokens.expiresAt,
      usedAt: accountTokens.usedAt,
      role: accountTokens.role,
    })
    .from(accountTokens)
    .where(and(eq(accountTokens.purpose, "invite"), inArray(accountTokens.applicationId, applicationIds)))
    .orderBy(desc(accountTokens.createdAt), desc(accountTokens.id));
  const map = new Map<number, Invite>();
  for (const r of rows) {
    if (r.applicationId && !map.has(r.applicationId)) {
      map.set(r.applicationId, { createdAt: r.createdAt, expiresAt: r.expiresAt, usedAt: r.usedAt, role: r.role });
    }
  }
  return map;
}
