import { and, desc, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { friendships, users } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { lightAvatar } from "@/lib/server/access";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Relation = "self" | "friends" | "outgoing" | "incoming" | "none";
const cols = { id: users.id, name: users.name, username: users.username, avatar: users.avatar, createdAt: users.createdAt, provider: users.provider };
interface Row {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  createdAt: Date;
  provider: string;
}
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/**
 * Jarvis finds people on his server.
 * ?q=  → live search by username (exact / starts with / contains), name (contains) or exact email
 * empty q → "People on Oggling" suggestions
 */
export async function GET(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const sp = new URL(req.url).searchParams;
  const raw = (sp.get("q") ?? sp.get("u") ?? "").trim().slice(0, 120);
  const q = raw.toLowerCase();
  const byEmail = EMAIL.test(q);
  const handle = q.replace(/^@/, "");

  let rows: Row[] = [];
  if (!q) {
    rows = await db.select(cols).from(users).where(and(isNotNull(users.username), ne(users.id, uid))).orderBy(desc(users.createdAt)).limit(24);
  } else if (byEmail) {
    rows = await db
      .select(cols)
      .from(users)
      .where(and(sql`lower(${users.email}) = ${q}`, isNotNull(users.username)))
      .limit(5);
  } else if (handle.length >= 1) {
    const h = likeEsc(handle);
    const n = likeEsc(q);
    rows = await db
      .select(cols)
      .from(users)
      .where(and(isNotNull(users.username), or(sql`${users.username} ilike ${`%${h}%`}`, sql`lower(${users.name}) like ${`%${n}%`}`)))
      .orderBy(
        sql`case when ${users.username} = ${handle} then 0 when ${users.username} ilike ${`${h}%`} then 1 when lower(${users.name}) like ${`${n}%`} then 2 else 3 end`,
        desc(users.createdAt),
      )
      .limit(24);
  }

  const ids = rows.map((r) => r.id);
  const rel = new Map<string, { relation: Relation; friendshipId: number | null }>();
  const friendCount = new Map<string, number>();
  if (ids.length) {
    const links = await db
      .select()
      .from(friendships)
      .where(or(and(eq(friendships.requesterId, uid), inArray(friendships.addresseeId, ids)), and(eq(friendships.addresseeId, uid), inArray(friendships.requesterId, ids))));
    for (const f of links) {
      const other = f.requesterId === uid ? f.addresseeId : f.requesterId;
      const relation: Relation = f.status === "accepted" ? "friends" : f.status === "pending" ? (f.requesterId === uid ? "outgoing" : "incoming") : "none";
      rel.set(other, { relation, friendshipId: f.id });
    }
    const accepted = await db
      .select({ a: friendships.requesterId, b: friendships.addresseeId })
      .from(friendships)
      .where(and(eq(friendships.status, "accepted"), or(inArray(friendships.requesterId, ids), inArray(friendships.addresseeId, ids))));
    for (const f of accepted) {
      if (ids.includes(f.a)) friendCount.set(f.a, (friendCount.get(f.a) ?? 0) + 1);
      if (ids.includes(f.b)) friendCount.set(f.b, (friendCount.get(f.b) ?? 0) + 1);
    }
  }
  const results = rows.map((r) => ({
    id: r.id,
    name: r.name,
    username: r.username,
    avatar: lightAvatar(r.avatar),
    joined: r.createdAt,
    guest: r.provider === "guest",
    friends: friendCount.get(r.id) ?? 0,
    relation: (r.id === uid ? "self" : rel.get(r.id)?.relation ?? "none") as Relation,
    friendshipId: rel.get(r.id)?.friendshipId ?? null,
  }));
  const top = results[0];
  return Response.json({
    query: raw,
    mode: q ? (byEmail ? "email" : "search") : "suggested",
    results,
    // legacy single-result shape
    found: Boolean(top),
    profile: top ? { id: top.id, name: top.name, username: top.username, avatar: top.avatar, joined: top.joined, friends: top.friends } : undefined,
    relation: top?.relation,
    friendshipId: top?.friendshipId ?? null,
  });
}
