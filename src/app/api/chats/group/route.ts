import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { chatMembers, chats, friendships, messages, users } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { notify } from "@/lib/server/access";

export const dynamic = "force-dynamic";

/** create a group chat with friends (the AIs join automatically, Jarvis hosts it on his server) */
export async function POST(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { title?: string; memberIds?: string[] };
  const ids = [...new Set((Array.isArray(body.memberIds) ? body.memberIds : []).filter((x) => typeof x === "string" && x !== uid))].slice(0, 20);
  if (!ids.length) return Response.json({ error: "Pick at least one friend" }, { status: 400 });
  const rows = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.status, "accepted"), or(and(eq(friendships.requesterId, uid), inArray(friendships.addresseeId, ids)), and(eq(friendships.addresseeId, uid), inArray(friendships.requesterId, ids)))));
  const allowed = new Set(rows.map((r) => (r.requesterId === uid ? r.addresseeId : r.requesterId)));
  const members = ids.filter((x) => allowed.has(x));
  if (!members.length) return Response.json({ error: "You can only add your friends" }, { status: 403 });
  const [self] = await db.select({ name: users.name }).from(users).where(eq(users.id, uid)).limit(1);
  const people = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, members));
  const names = people.map((p) => p.name).join(", ");
  const title = (body.title?.trim() || `${self?.name ?? "Me"} & ${names}`).slice(0, 80);
  const id = crypto.randomUUID();
  await db.insert(chats).values({ id, userId: uid, title, isGroup: true });
  await db.insert(chatMembers).values([{ chatId: id, userId: uid, role: "owner" }, ...members.map((m) => ({ chatId: id, userId: m, role: "member" }))]);
  await db.insert(messages).values({
    id: crypto.randomUUID(),
    chatId: id,
    role: "system",
    content: `${self?.name ?? "Someone"} started a group chat with ${names} · hosted on Jarvis's server · the AIs are here too`,
    meta: { kind: "notice" },
  });
  for (const m of members) await notify(m, "group_invite", "Added to a group chat", `${self?.name ?? "A friend"} added you to "${title}"`, { chatId: id, title });
  return Response.json({ chat: { id, title, isGroup: true, updatedAt: new Date().toISOString() } });
}
