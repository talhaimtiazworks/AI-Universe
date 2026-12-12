import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { chats, messages, users } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { chatAccess } from "@/lib/server/access";
import type { ChatMessage, MessageMeta } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { messages?: ChatMessage[]; title?: string };
  const acc = await chatAccess(userId, id);
  if (!acc.ok) {
    if (acc.exists) return Response.json({ error: "No access to this chat" }, { status: 403 });
    await db.insert(chats).values({ id, userId, title: (body.title || "New chat").slice(0, 80) }).onConflictDoNothing();
  }
  const isOwner = acc.ok ? acc.owner : true;
  const list = (Array.isArray(body.messages) ? body.messages : []).filter((m) => m && typeof m.id === "string").slice(0, 100);
  if (list.length) {
    const [me] = await db.select({ name: users.name, username: users.username }).from(users).where(eq(users.id, userId)).limit(1);
    const prev = await db.select({ id: messages.id, role: messages.role, meta: messages.meta, chatId: messages.chatId }).from(messages).where(inArray(messages.id, list.map((m) => m.id)));
    const prevMap = new Map(prev.map((p) => [p.id, p]));
    for (const m of list) {
      const old = prevMap.get(m.id);
      if (old && old.chatId !== id) continue;
      if (old && old.role === "user" && old.meta?.author?.id && old.meta.author.id !== userId) continue;
      const meta: MessageMeta = { ...(m.meta ?? {}) };
      if (meta.attachments) meta.attachments = meta.attachments.map((a) => ({ ...a, localUrl: undefined, frames: undefined }));
      if (meta.video?.url?.startsWith("blob:")) meta.video = { ...meta.video, url: "" };
      if (m.role === "user") meta.author = { id: userId, name: me?.name ?? "User", username: me?.username ?? undefined };
      await db
        .insert(messages)
        .values({
          id: m.id,
          chatId: id,
          role: m.role,
          modelId: m.modelId ?? null,
          content: m.content ?? "",
          meta,
          createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
        })
        .onConflictDoUpdate({ target: messages.id, set: { content: sql`excluded.content`, meta: sql`excluded.meta`, modelId: sql`excluded.model_id` } });
    }
  }
  await db
    .update(chats)
    .set({ updatedAt: new Date(), ...(body.title && isOwner ? { title: body.title.slice(0, 80) } : {}) })
    .where(eq(chats.id, id));
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  const acc = await chatAccess(userId, id);
  if (!acc.ok) return Response.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const ids = (Array.isArray(body.ids) ? body.ids : []).filter((x) => typeof x === "string");
  if (ids.length) {
    if (acc.owner) await db.delete(messages).where(and(eq(messages.chatId, id), inArray(messages.id, ids)));
    else await db.delete(messages).where(and(eq(messages.chatId, id), inArray(messages.id, ids), sql`${messages.meta}->'author'->>'id' = ${userId}`));
  }
  return Response.json({ ok: true });
}
