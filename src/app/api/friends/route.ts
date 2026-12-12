import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { friendships, notifications, users } from "@/db/schema";
import { ensureUsername, getUserId, unauthorized } from "@/lib/server/auth";
import { lightAvatar, notify } from "@/lib/server/access";

export const dynamic = "force-dynamic";

type Row = typeof friendships.$inferSelect;
const person = { id: users.id, name: users.name, username: users.username, avatar: users.avatar };

async function me(userId: string) {
  const [u] = await db.select(person).from(users).where(eq(users.id, userId)).limit(1);
  return u ?? null;
}
const pairWhere = (a: string, b: string) =>
  or(and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)), and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)));

/** friends, incoming and outgoing requests */
export async function GET() {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const rows = await db.select().from(friendships).where(or(eq(friendships.requesterId, uid), eq(friendships.addresseeId, uid)));
  const otherIds = [...new Set(rows.map((r) => (r.requesterId === uid ? r.addresseeId : r.requesterId)))];
  const people = otherIds.length ? await db.select(person).from(users).where(inArray(users.id, otherIds)) : [];
  const byId = new Map(people.map((p) => [p.id, { ...p, avatar: lightAvatar(p.avatar) }]));
  const item = (r: Row) => ({ id: r.id, status: r.status, createdAt: r.createdAt, user: byId.get(r.requesterId === uid ? r.addresseeId : r.requesterId) });
  return Response.json({
    friends: rows.filter((r) => r.status === "accepted").map(item).filter((x) => x.user),
    incoming: rows.filter((r) => r.status === "pending" && r.addresseeId === uid).map(item).filter((x) => x.user),
    outgoing: rows.filter((r) => r.status === "pending" && r.requesterId === uid).map(item).filter((x) => x.user),
  });
}

/** send a friend request by username (Jarvis checks his server) */
export async function POST(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { username?: string; userId?: string };
  const [selfRow] = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  if (!selfRow) return unauthorized();
  const ensured = await ensureUsername(selfRow);
  const self = { id: ensured.id, name: ensured.name, username: ensured.username, avatar: ensured.avatar };
  if (!self.username) return Response.json({ error: "Your account needs a username first." }, { status: 403 });
  const uname = String(body.username ?? "").trim().toLowerCase().replace(/^@/, "");
  const [target] =
    typeof body.userId === "string" && body.userId
      ? await db.select(person).from(users).where(eq(users.id, body.userId)).limit(1)
      : uname
        ? await db.select(person).from(users).where(eq(users.username, uname)).limit(1)
        : [];
  if (!target) return Response.json({ error: `I couldn't find ${uname ? `@${uname}` : "that person"}.` }, { status: 404 });
  if (target.id === uid) return Response.json({ error: "That's you!" }, { status: 400 });
  const [existing] = await db.select().from(friendships).where(pairWhere(uid, target.id)).limit(1);
  if (existing?.status === "accepted") return Response.json({ status: "friends", id: existing.id });
  if (existing?.status === "pending" && existing.requesterId === uid) return Response.json({ status: "outgoing", id: existing.id });
  if (existing?.status === "pending" && existing.requesterId === target.id) {
    await db.update(friendships).set({ status: "accepted", respondedAt: new Date() }).where(eq(friendships.id, existing.id));
    await notify(target.id, "friend_accepted", "Friend request accepted", `${self.name} (@${self.username}) accepted your friend request`, { userId: uid, name: self.name, username: self.username });
    return Response.json({ status: "friends", id: existing.id });
  }
  let id: number;
  if (existing) {
    await db.update(friendships).set({ requesterId: uid, addresseeId: target.id, status: "pending", createdAt: new Date(), respondedAt: null }).where(eq(friendships.id, existing.id));
    id = existing.id;
  } else {
    const [row] = await db.insert(friendships).values({ requesterId: uid, addresseeId: target.id }).returning({ id: friendships.id });
    id = row.id;
  }
  await notify(target.id, "friend_request", "New friend request", `${self.name} (@${self.username}) wants to be your friend`, { friendshipId: id, userId: uid, name: self.name, username: self.username });
  return Response.json({ status: "outgoing", id });
}

/** accept · decline · cancel · remove */
export async function PATCH(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { id?: number; action?: string };
  const [row] = await db.select().from(friendships).where(eq(friendships.id, Number(body.id) || 0)).limit(1);
  if (!row || (row.requesterId !== uid && row.addresseeId !== uid)) return Response.json({ error: "Request not found" }, { status: 404 });
  const handled = () =>
    db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, uid), sql`${notifications.data}->>'friendshipId' = ${String(row.id)}`));
  if ((body.action === "accept" || body.action === "decline") && row.addresseeId === uid && row.status === "pending") {
    const accept = body.action === "accept";
    await db.update(friendships).set({ status: accept ? "accepted" : "declined", respondedAt: new Date() }).where(eq(friendships.id, row.id));
    if (accept) {
      const self = await me(uid);
      await notify(row.requesterId, "friend_accepted", "Friend request accepted", `${self?.name ?? "Someone"} (@${self?.username ?? ""}) accepted your friend request`, { userId: uid, name: self?.name, username: self?.username });
    }
    await handled();
    return Response.json({ ok: true, status: accept ? "friends" : "declined" });
  }
  if (body.action === "cancel" && row.requesterId === uid && row.status === "pending") {
    await db.delete(friendships).where(eq(friendships.id, row.id));
    return Response.json({ ok: true, status: "none" });
  }
  if (body.action === "remove" && row.status === "accepted") {
    await db.delete(friendships).where(eq(friendships.id, row.id));
    return Response.json({ ok: true, status: "none" });
  }
  return Response.json({ error: "That action isn't possible" }, { status: 400 });
}
