import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chatMembers, chats, messages, users } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { chatAccess, lightAvatar } from "@/lib/server/access";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const acc = await chatAccess(userId, id);
  if (!acc.ok) return Response.json({ error: "Not found" }, { status: 404 });
  const [chat] = await db.select().from(chats).where(eq(chats.id, id)).limit(1);
  const rows = await db.select().from(messages).where(eq(messages.chatId, id)).orderBy(asc(messages.createdAt));
  let members: Array<{ id: string; name: string; username: string | null; avatar: string | null; role: string }> = [];
  if (chat?.isGroup) {
    const mem = await db.select({ userId: chatMembers.userId }).from(chatMembers).where(eq(chatMembers.chatId, id));
    const ids = [...new Set([chat.userId, ...mem.map((m) => m.userId)])];
    const people = await db.select({ id: users.id, name: users.name, username: users.username, avatar: users.avatar }).from(users).where(inArray(users.id, ids));
    members = people.map((p) => ({ ...p, avatar: lightAvatar(p.avatar), role: p.id === chat.userId ? "owner" : "member" }));
  }
  return Response.json({ chat, messages: rows, members });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const acc = await chatAccess(userId, id);
  if (!acc.ok) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { title?: string };
  if (body.title) await db.update(chats).set({ title: body.title.slice(0, 80), updatedAt: new Date() }).where(eq(chats.id, id));
  return Response.json({ ok: true });
}

/** owner deletes the chat · a group member leaves it */
export async function DELETE(_req: Request, { params }: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const acc = await chatAccess(userId, id);
  if (acc.owner) await db.delete(chats).where(eq(chats.id, id));
  else if (acc.ok) await db.delete(chatMembers).where(and(eq(chatMembers.chatId, id), eq(chatMembers.userId, userId)));
  return Response.json({ ok: true });
}
