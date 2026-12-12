import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chatMembers, chats, messages } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** own chats + group chats the user is a member of */
export async function GET(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const visible = or(eq(chats.userId, userId), inArray(chats.id, db.select({ id: chatMembers.chatId }).from(chatMembers).where(eq(chatMembers.userId, userId))));
  const where = q
    ? and(
        visible,
        or(ilike(chats.title, `%${q}%`), sql`exists (select 1 from ${messages} where ${messages.chatId} = ${chats.id} and ${messages.content} ilike ${`%${q}%`})`),
      )
    : visible;
  const rows = await db
    .select({ id: chats.id, title: chats.title, updatedAt: chats.updatedAt, isGroup: chats.isGroup })
    .from(chats)
    .where(where)
    .orderBy(desc(chats.updatedAt))
    .limit(200);
  return Response.json({ chats: rows });
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { id?: string; title?: string };
  const id = body.id || crypto.randomUUID();
  const title = (body.title || "New chat").slice(0, 80);
  await db.insert(chats).values({ id, userId, title }).onConflictDoNothing();
  return Response.json({ chat: { id, title, updatedAt: new Date().toISOString() } });
}

/** delete all own chats and leave every group */
export async function DELETE() {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  await db.delete(chats).where(eq(chats.userId, userId));
  await db.delete(chatMembers).where(eq(chatMembers.userId, userId));
  return Response.json({ ok: true });
}
