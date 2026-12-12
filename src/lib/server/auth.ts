import { cookies, headers } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";

export const COOKIE = "og_uid";
export const TOKEN_HEADER = "x-og-token";

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => scryptCb(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key))));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [algo, saltHex, keyHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"));
  const want = Buffer.from(keyHex, "hex");
  return want.length === key.length && timingSafeEqual(want, key);
}

async function readToken(): Promise<string | null> {
  const h = await headers();
  const fromHeader = h.get(TOKEN_HEADER)?.trim();
  if (fromHeader) return fromHeader;
  const store = await cookies();
  return store.get(COOKIE)?.value ?? null;
}

/** Resolves the signed-in user from the x-og-token header (works inside iframes) or the session cookie. */
export async function getUserId(): Promise<string | null> {
  const token = await readToken();
  if (!token || token.length > 200) return null;
  const [s] = await db.select({ userId: sessions.userId }).from(sessions).where(eq(sessions.token, token)).limit(1);
  if (s) return s.userId;
  // legacy guest sessions stored the raw user id — only honoured for password-less guest accounts
  if (/^[0-9a-f-]{36}$/i.test(token)) {
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, token), isNull(users.passwordHash))).limit(1);
    if (u) return u.id;
  }
  return null;
}

async function isHttps(req?: Request): Promise<boolean> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? (req ? new URL(req.url).protocol.replace(":", "") : "");
  return proto.split(",")[0].trim() === "https";
}

/** Creates a new device session, sets the cookie and returns the token (the client also stores it). */
export async function startSession(userId: string, req?: Request): Promise<string> {
  const token = randomBytes(24).toString("hex");
  const device = req?.headers.get("user-agent")?.slice(0, 180) ?? null;
  await db.insert(sessions).values({ token, userId, device });
  const secure = await isHttps(req);
  const store = await cookies();
  store.set(COOKIE, token, { httpOnly: true, path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: secure ? "none" : "lax", secure });
  return token;
}

export async function endSession() {
  const token = await readToken();
  if (token) await db.delete(sessions).where(eq(sessions.token, token));
  const store = await cookies();
  store.delete(COOKIE);
}

export async function currentUser() {
  const id = await getUserId();
  if (!id) return null;
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return u ?? null;
}

type UserRow = typeof users.$inferSelect;
export function publicUser(u: UserRow) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatar: u.avatar,
    provider: u.provider,
    username: u.username,
    dob: u.dob,
    hasPassword: Boolean(u.passwordHash),
    emailVerified: Boolean(u.emailVerifiedAt),
  };
}

const USERNAME = /^[a-z0-9_.]{3,20}$/;
function baseFromName(name: string) {
  const b = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9_.]+/g, "")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 14);
  return b.length >= 3 ? b : "user";
}

/** every account gets a unique username so friends can always find it */
export async function ensureUsername(u: UserRow): Promise<UserRow> {
  if (u.username) return u;
  const base = baseFromName(u.name);
  const tries = [base, ...Array.from({ length: 8 }, () => `${base}${randomInt(10, 99999)}`), `user${randomInt(100000, 999999)}`];
  for (const candidate of tries) {
    if (!USERNAME.test(candidate)) continue;
    try {
      const [row] = await db.update(users).set({ username: candidate }).where(and(eq(users.id, u.id), isNull(users.username))).returning();
      if (row) return row;
      const [again] = await db.select().from(users).where(eq(users.id, u.id)).limit(1);
      if (again?.username) return again;
    } catch {
      /* unique clash → next candidate */
    }
  }
  return u;
}

export function unauthorized() {
  return Response.json({ error: "Not signed in" }, { status: 401 });
}
