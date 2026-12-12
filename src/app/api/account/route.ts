import { randomUUID } from "node:crypto";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureUsername, getUserId, hashPassword, publicUser, startSession, verifyPassword } from "@/lib/server/auth";
import { mailProvider } from "@/lib/server/mailer";
import { checkCode, markUsed, resendChallenge, startChallenge, takeVerified, type Purpose, type SendOutcome } from "@/lib/server/otp";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-z0-9_.]{3,20}$/;

const g = globalThis as typeof globalThis & { __ogLoginFails?: Map<string, number[]> };
const fails: Map<string, number[]> = g.__ogLoginFails ?? (g.__ogLoginFails = new Map());
const failing = (key: string) => (fails.get(key) ?? []).filter((t) => Date.now() - t < 10 * 60_000);
const fail = (key: string) => fails.set(key, [...failing(key), Date.now()]);

const bad = (error: string, status = 400, field?: string) => Response.json({ error, field }, { status });
const sent = (o: SendOutcome, extra: Record<string, unknown> = {}) =>
  o.ok ? Response.json({ challengeId: o.challengeId, delivery: o.delivery, demoCode: o.demoCode, to: o.to, ...extra }) : bad(o.error ?? "Couldn't send the code", o.status);
const normEmail = (v: unknown) => String(v ?? "").trim().toLowerCase().slice(0, 120);
const normUser = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/^@/, "").slice(0, 40);
type UserRow = typeof users.$inferSelect;

function validDob(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  return d.getUTCFullYear() >= 1900 && d.getTime() <= Date.now() && d.toISOString().slice(0, 10) === s;
}
async function usernameTaken(username: string, exceptId?: string | null) {
  const where = exceptId ? and(eq(users.username, username), ne(users.id, exceptId)) : eq(users.username, username);
  const [u] = await db.select({ id: users.id }).from(users).where(where).limit(1);
  return Boolean(u);
}
async function emailTaken(email: string, exceptId?: string | null) {
  const base = and(sql`lower(${users.email}) = ${email}`, isNotNull(users.passwordHash));
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(exceptId ? and(base, ne(users.id, exceptId)) : base)
    .limit(1);
  return Boolean(u);
}
async function byId(id: string): Promise<UserRow | null> {
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return u ?? null;
}
const isUnique = (e: unknown) => {
  const x = e as { code?: string; cause?: { code?: string } };
  return x?.code === "23505" || x?.cause?.code === "23505";
};
async function loginResponse(u: UserRow, req: Request) {
  const token = await startSession(u.id, req);
  return Response.json({ user: publicUser(u), settings: u.settings ?? {}, token });
}

interface Body {
  action?: string;
  field?: string;
  value?: string;
  purpose?: Purpose;
  challengeId?: string;
  code?: string;
  name?: string;
  email?: string;
  password?: string;
  newPassword?: string;
  currentPassword?: string;
  username?: string;
  dob?: string;
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const me = await getUserId();

  switch (b.action) {
    /* ---------- availability while Jarvis asks the questions ---------- */
    case "check": {
      if (b.field === "username") {
        const v = normUser(b.value);
        if (!USERNAME.test(v)) return Response.json({ available: false, invalid: true });
        return Response.json({ available: !(await usernameTaken(v, me)) });
      }
      if (b.field === "email") {
        const v = normEmail(b.value);
        if (!EMAIL.test(v)) return Response.json({ available: false, invalid: true });
        return Response.json({ available: !(await emailTaken(v, me)) });
      }
      return bad("Unknown field");
    }

    /* ---------- send a one-time code ---------- */
    case "send-code": {
      const purpose = b.purpose;
      if (purpose === "register") {
        const email = normEmail(b.email);
        if (!EMAIL.test(email)) return bad("That email address doesn't look right.", 400, "email");
        if (await emailTaken(email, me)) return bad("That email already has an account. Try logging in instead.", 409, "email");
        return sent(await startChallenge({ purpose, email, name: String(b.name ?? "").slice(0, 40) }));
      }
      if (purpose === "change-email") {
        if (!me) return bad("Please sign in first.", 401);
        const u = await byId(me);
        if (!u) return bad("Account not found", 404);
        if (u.passwordHash && !(await verifyPassword(String(b.currentPassword ?? ""), u.passwordHash))) return bad("That password isn't right.", 401, "password");
        const email = normEmail(b.email);
        if (!EMAIL.test(email)) return bad("That email address doesn't look right.", 400, "email");
        if (email === (u.email ?? "").toLowerCase()) return bad("That's already your email.", 400, "email");
        if (await emailTaken(email, me)) return bad("That email is already used by another account.", 409, "email");
        return sent(await startChallenge({ purpose, email, userId: me, name: u.name, payload: { newEmail: email } }));
      }
      if (purpose === "reauth") {
        if (!me) return bad("Please sign in first.", 401);
        const u = await byId(me);
        if (!u?.email) return bad("There's no email on your account yet.", 400);
        return sent(await startChallenge({ purpose, email: u.email, userId: me, name: u.name }));
      }
      if (purpose === "reset") {
        if (!mailProvider() || process.env.OTP_DEMO === "1") {
          return bad("Password reset needs the email service, which isn't connected on this server yet. If you're still logged in on another device, change your password there: Settings → Profile → Change password.", 503);
        }
        const username = normUser(b.username);
        const email = normEmail(b.email);
        const [u] = username ? await db.select().from(users).where(eq(users.username, username)).limit(1) : [];
        // same answer whether or not the account exists (no account probing)
        if (!u || !u.passwordHash || (u.email ?? "").toLowerCase() !== email) {
          return Response.json({ challengeId: null, delivery: "email", to: email.replace(/^(.{2}).*(@.*)$/, "$1••••$2"), silent: true });
        }
        return sent(await startChallenge({ purpose, email, userId: u.id, name: u.name }));
      }
      return bad("Unknown code purpose");
    }

    case "resend": {
      const u = me ? await byId(me) : null;
      return sent(await resendChallenge(String(b.challengeId ?? ""), u?.name ?? ""));
    }

    /* ---------- verify a code ---------- */
    case "verify-code": {
      const purpose = b.purpose;
      if (purpose !== "register" && purpose !== "reset" && purpose !== "change-email" && purpose !== "reauth") return bad("Unknown code purpose");
      if (!b.challengeId) return bad("That code isn't right.", 400);
      const r = await checkCode(String(b.challengeId), String(b.code ?? ""), purpose);
      if (!r.ok) return bad(r.error, r.status);
      if (purpose === "change-email") {
        if (!me || r.challenge.userId !== me) return bad("Please sign in again.", 401);
        const newEmail = String(r.challenge.payload?.newEmail ?? r.challenge.email);
        if (await emailTaken(newEmail, me)) return bad("That email was just taken by another account.", 409, "email");
        await db.update(users).set({ email: newEmail, emailVerifiedAt: new Date() }).where(eq(users.id, me));
        await markUsed(r.challenge.id);
        const u = await byId(me);
        return Response.json({ verified: true, user: u ? publicUser(u) : null });
      }
      return Response.json({ verified: true });
    }

    /* ---------- create account: name → email (+code) → password → username → date of birth ---------- */
    case "register": {
      const name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      const email = normEmail(b.email);
      const password = String(b.password ?? "");
      const username = normUser(b.username);
      const dob = String(b.dob ?? "").trim();
      if (name.length < 2) return bad("I need your name (at least 2 characters).", 400, "name");
      if (!EMAIL.test(email)) return bad("That email address doesn't look right.", 400, "email");
      if (password.length < 6 || password.length > 100) return bad("Passwords need 6 to 100 characters.", 400, "password");
      if (!USERNAME.test(username)) return bad("Usernames need 3–20 letters, numbers, dots or underscores.", 400, "username");
      if (!validDob(dob)) return bad("Please choose a valid date of birth.", 400, "dob");
      const proof = await takeVerified(String(b.challengeId ?? ""), "register");
      if (!proof || proof.email !== email) return bad("Please verify your email with the code first.", 400, "otp");
      if (await usernameTaken(username, me)) return bad(`@${username} is already taken — every username must be different. Please pick another.`, 409, "username");
      if (await emailTaken(email, me)) return bad("That email already has an account. Try logging in instead.", 409, "email");
      const passwordHash = await hashPassword(password);
      let userId: string | null = null;
      try {
        if (me) {
          const cu = await byId(me);
          if (cu && !cu.passwordHash) {
            await db.update(users).set({ name, email, username, passwordHash, dob, provider: "account", emailVerifiedAt: new Date() }).where(eq(users.id, cu.id));
            userId = cu.id;
          }
        }
        if (!userId) {
          userId = randomUUID();
          await db.insert(users).values({ id: userId, name, email, username, passwordHash, dob, provider: "account", emailVerifiedAt: new Date(), settings: { userName: name } });
        }
      } catch (e) {
        if (isUnique(e)) return bad(`@${username} is already taken — every username must be different. Please pick another.`, 409, "username");
        throw e;
      }
      await markUsed(proof.id);
      const u = await byId(userId);
      if (!u) return bad("Account not found", 404);
      return loginResponse(u, req);
    }

    /* ---------- log in on another device: username + email + password → code to email ---------- */
    case "login": {
      const username = normUser(b.username);
      const email = normEmail(b.email);
      const password = String(b.password ?? "");
      const key = `login:${username}`;
      if (failing(key).length >= 6) return bad("Too many wrong attempts. Please wait a few minutes and try again.", 429);
      const [u] = username ? await db.select().from(users).where(eq(users.username, username)).limit(1) : [];
      const ok = Boolean(u && (u.email ?? "").toLowerCase() === email && (await verifyPassword(password, u.passwordHash)));
      if (!ok || !u) {
        fail(key);
        return bad("Those details don't match my records.", 401);
      }
      fails.delete(key);
      return sent(await startChallenge({ purpose: "login", email, userId: u.id, name: u.name }), { otp: true });
    }
    case "login-verify": {
      const r = await checkCode(String(b.challengeId ?? ""), String(b.code ?? ""), "login");
      if (!r.ok) return bad(r.error, r.status);
      await markUsed(r.challenge.id);
      const u = r.challenge.userId ? await byId(r.challenge.userId) : null;
      if (!u) return bad("Account not found", 404);
      if (!u.emailVerifiedAt) await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, u.id));
      return loginResponse(await ensureUsername(u), req);
    }

    /* ---------- forgot password: code to the account email → new password ---------- */
    case "reset-password": {
      const newPassword = String(b.newPassword ?? "");
      if (newPassword.length < 6 || newPassword.length > 100) return bad("Passwords need 6 to 100 characters.", 400, "password");
      const c = await takeVerified(String(b.challengeId ?? ""), "reset");
      if (!c?.userId) return bad("Please verify the code from your email first.", 400, "otp");
      await db.update(users).set({ passwordHash: await hashPassword(newPassword), emailVerifiedAt: new Date() }).where(eq(users.id, c.userId));
      await markUsed(c.id);
      const u = await byId(c.userId);
      if (!u) return bad("Account not found", 404);
      return loginResponse(u, req);
    }

    /* ---------- confirm the current password before a change ---------- */
    case "check-password": {
      if (!me) return bad("Please sign in first.", 401);
      const key = `pw:${me}`;
      if (failing(key).length >= 6) return bad("Too many wrong attempts. Please wait a few minutes.", 429);
      const u = await byId(me);
      if (!u?.passwordHash) return Response.json({ ok: true, noPassword: true });
      const ok = await verifyPassword(String(b.currentPassword ?? ""), u.passwordHash);
      if (!ok) {
        fail(key);
        return bad("That password isn't right.", 401, "password");
      }
      fails.delete(key);
      return Response.json({ ok: true });
    }

    /* ---------- change name / username / password (signed in) ---------- */
    case "update": {
      if (!me) return bad("Please sign in first.", 401);
      const u = await byId(me);
      if (!u) return bad("Account not found", 404);
      if (b.field === "name") {
        const name = String(b.value ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
        if (name.length < 2) return bad("Names need at least 2 characters.", 400, "name");
        const settings = { ...(u.settings ?? {}), userName: name };
        await db.update(users).set({ name, settings }).where(eq(users.id, me));
      } else if (b.field === "username") {
        const username = normUser(b.value);
        if (!USERNAME.test(username)) return bad("Usernames need 3–20 letters, numbers, dots or underscores.", 400, "username");
        if (u.passwordHash && !(await verifyPassword(String(b.currentPassword ?? ""), u.passwordHash))) return bad("That password isn't right.", 401, "password");
        if (await usernameTaken(username, me)) return bad(`@${username} is already taken — please pick another.`, 409, "username");
        try {
          await db.update(users).set({ username }).where(eq(users.id, me));
        } catch (e) {
          if (isUnique(e)) return bad(`@${username} is already taken — please pick another.`, 409, "username");
          throw e;
        }
      } else if (b.field === "password") {
        const value = String(b.value ?? "");
        if (value.length < 6 || value.length > 100) return bad("Passwords need 6 to 100 characters.", 400, "password");
        if (u.passwordHash) {
          const viaPassword = await verifyPassword(String(b.currentPassword ?? ""), u.passwordHash);
          const via = viaPassword ? null : await takeVerified(String(b.challengeId ?? ""), "reauth");
          if (!viaPassword && (!via || via.userId !== me)) return bad("That current password isn't right.", 401, "password");
          if (via) await markUsed(via.id);
        }
        await db.update(users).set({ passwordHash: await hashPassword(value) }).where(eq(users.id, me));
      } else return bad("Unknown field");
      const fresh = await byId(me);
      return Response.json({ ok: true, user: fresh ? publicUser(fresh) : null, settings: fresh?.settings ?? {} });
    }
  }
  return bad("Unknown action");
}
