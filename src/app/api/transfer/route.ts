import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { transfers, users } from "@/db/schema";
import { getUserId, publicUser, startSession, unauthorized } from "@/lib/server/auth";
import { publicOrigin } from "@/lib/server/access";

export const dynamic = "force-dynamic";

function token() {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** create a one-time QR transfer code (10 minutes) */
export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const t = token();
  await db.insert(transfers).values({ token: t, userId, expiresAt: new Date(Date.now() + 10 * 60_000) });
  const origin = publicOrigin(req);
  return Response.json({ token: t, url: `${origin}/?transfer=${t}`, expiresIn: 600 });
}

/** old device polls: has the new device claimed it? */
export async function GET(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const t = new URL(req.url).searchParams.get("token") ?? "";
  const [row] = await db.select().from(transfers).where(and(eq(transfers.token, t), eq(transfers.userId, userId))).limit(1);
  if (!row) return Response.json({ status: "missing" });
  if (row.claimedAt) return Response.json({ status: "claimed" });
  return Response.json({ status: row.expiresAt.getTime() < Date.now() ? "expired" : "waiting" });
}

/** new device claims the code → signs in to the same account (chats, name, settings, memories) */
export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const raw = (body.token ?? "").trim();
  const t = /transfer=([a-f0-9]{20,})/i.exec(raw)?.[1] ?? raw;
  if (!/^[a-f0-9]{20,}$/i.test(t)) return Response.json({ error: "Invalid code" }, { status: 400 });
  const [row] = await db
    .update(transfers)
    .set({ claimedAt: new Date() })
    .where(and(eq(transfers.token, t), isNull(transfers.claimedAt), gt(transfers.expiresAt, new Date())))
    .returning();
  if (!row) return Response.json({ error: "This code expired or was already used" }, { status: 410 });
  const [u] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
  if (!u) return Response.json({ error: "Account not found" }, { status: 404 });
  const session = await startSession(u.id, req);
  return Response.json({ user: publicUser(u), settings: u.settings ?? {}, token: session });
}
