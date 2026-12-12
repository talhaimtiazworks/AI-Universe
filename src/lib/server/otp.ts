import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { authChallenges } from "@/db/schema";
import { mailProvider, otpEmail, sendMail } from "./mailer";

export type Purpose = "register" | "login" | "change-email" | "reset" | "reauth";
type Challenge = typeof authChallenges.$inferSelect;

const TTL = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS = 5;
const RESEND_COOLDOWN = 30_000;
/** codes for these flows may be shown on screen while no email service is connected (the user is already proven) */
const DEMO_OK: Purpose[] = ["register", "login", "change-email", "reauth"];

const secret = () => process.env.OTP_SECRET || createHash("sha256").update(`oggling:${process.env.DATABASE_URL ?? "local"}`).digest("hex");
const hashCode = (id: string, code: string) => createHash("sha256").update(`${id}:${code}:${secret()}`).digest("hex");
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export const maskEmail = (e: string) => {
  const [u, d] = e.split("@");
  if (!d) return e;
  return `${u.slice(0, Math.min(2, u.length))}${"•".repeat(Math.max(2, Math.min(6, u.length - 2)))}@${d}`;
};

export interface SendOutcome {
  ok: boolean;
  status: number;
  error?: string;
  challengeId?: string;
  delivery?: "email" | "demo";
  demoCode?: string;
  to?: string;
}

async function deliver(c: { id: string; email: string; purpose: Purpose }, code: string, name: string): Promise<Omit<SendOutcome, "challengeId">> {
  if (!mailProvider()) {
    if (process.env.OTP_DEMO === "0" || !DEMO_OK.includes(c.purpose)) {
      return { ok: false, status: 503, error: "Email isn't connected on this server yet, so I can't send codes for this. Ask the site owner to connect an email service." };
    }
    return { ok: true, status: 200, delivery: "demo", demoCode: code, to: maskEmail(c.email) };
  }
  const mail = otpEmail(name, code, c.purpose);
  const r = await sendMail({ ...mail, to: c.email });
  if (!r.ok) return { ok: false, status: 502, error: "I couldn't send the email right now. Please try again in a minute." };
  return { ok: true, status: 200, delivery: "email", to: maskEmail(c.email) };
}

/** creates a challenge and emails (or, in demo mode, returns) a 6-digit code */
export async function startChallenge(o: { purpose: Purpose; email: string; userId?: string | null; payload?: Record<string, unknown>; name?: string }): Promise<SendOutcome> {
  const email = o.email.trim().toLowerCase();
  const since = new Date(Date.now() - 15 * 60_000);
  const [recent] = await db
    .select({ n: count(authChallenges.id) })
    .from(authChallenges)
    .where(and(eq(authChallenges.email, email), gt(authChallenges.createdAt, since)));
  if (Number(recent?.n ?? 0) >= 6) return { ok: false, status: 429, error: "Too many codes requested for this email. Please wait 15 minutes." };
  const id = randomBytes(18).toString("hex");
  const code = newCode();
  await db.insert(authChallenges).values({
    id,
    purpose: o.purpose,
    email,
    userId: o.userId ?? null,
    codeHash: hashCode(id, code),
    payload: o.payload ?? {},
    expiresAt: new Date(Date.now() + TTL),
  });
  const out = await deliver({ id, email, purpose: o.purpose }, code, o.name ?? "");
  if (!out.ok) {
    await db.delete(authChallenges).where(eq(authChallenges.id, id));
    return out;
  }
  return { ...out, challengeId: id };
}

export async function resendChallenge(id: string, name = ""): Promise<SendOutcome> {
  const [c] = await db.select().from(authChallenges).where(eq(authChallenges.id, id)).limit(1);
  if (!c || c.usedAt || c.verifiedAt) return { ok: false, status: 404, error: "That code request expired — let's start again." };
  if (c.sends >= MAX_SENDS) return { ok: false, status: 429, error: "I've sent too many codes. Please start again in a few minutes." };
  if (Date.now() - c.lastSentAt.getTime() < RESEND_COOLDOWN) return { ok: false, status: 429, error: "Please wait 30 seconds before asking for a new code." };
  const code = newCode();
  await db
    .update(authChallenges)
    .set({ codeHash: hashCode(id, code), sends: c.sends + 1, attempts: 0, lastSentAt: new Date(), expiresAt: new Date(Date.now() + TTL) })
    .where(eq(authChallenges.id, id));
  const out = await deliver({ id, email: c.email, purpose: c.purpose as Purpose }, code, name);
  return { ...out, challengeId: id };
}

export type CheckResult = { ok: true; challenge: Challenge } | { ok: false; status: number; error: string };

/** verifies a code (marks the challenge verified, not yet used) */
export async function checkCode(id: string, code: string, purpose: Purpose): Promise<CheckResult> {
  const [c] = await db.select().from(authChallenges).where(eq(authChallenges.id, String(id || ""))).limit(1);
  if (!c || c.purpose !== purpose || c.usedAt) return { ok: false, status: 404, error: "That code request isn't valid anymore — let's start again." };
  if (c.expiresAt.getTime() < Date.now()) return { ok: false, status: 410, error: "That code expired. Tap “Send a new code”." };
  if (c.attempts >= MAX_ATTEMPTS) return { ok: false, status: 429, error: "Too many wrong codes. Tap “Send a new code”." };
  const clean = String(code ?? "").replace(/\D/g, "");
  const a = Buffer.from(hashCode(c.id, clean));
  const b = Buffer.from(c.codeHash);
  if (clean.length !== 6 || a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.update(authChallenges).set({ attempts: c.attempts + 1 }).where(eq(authChallenges.id, c.id));
    const left = MAX_ATTEMPTS - c.attempts - 1;
    return { ok: false, status: 400, error: left > 0 ? `That code isn't right — ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Tap “Send a new code”." };
  }
  if (!c.verifiedAt) await db.update(authChallenges).set({ verifiedAt: new Date() }).where(eq(authChallenges.id, c.id));
  return { ok: true, challenge: { ...c, verifiedAt: c.verifiedAt ?? new Date() } };
}

/** a verified (by code) challenge that hasn't been used yet, within 30 minutes */
export async function takeVerified(id: string, purpose: Purpose): Promise<Challenge | null> {
  const [c] = await db.select().from(authChallenges).where(eq(authChallenges.id, String(id || ""))).limit(1);
  if (!c || c.purpose !== purpose || !c.verifiedAt || c.usedAt) return null;
  if (Date.now() - c.verifiedAt.getTime() > 30 * 60_000) return null;
  return c;
}

export async function markUsed(id: string) {
  await db.update(authChallenges).set({ usedAt: new Date() }).where(eq(authChallenges.id, id));
}
