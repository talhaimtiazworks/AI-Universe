import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chats, memories, messages, users } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import type { Attachment, MessageMeta } from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET: full data export (JSON) · ?items=1 → uploaded files, created projects and shared links for the History panel */
export async function GET(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const items = new URL(req.url).searchParams.get("items") === "1";
  const chatRows = await db.select().from(chats).where(eq(chats.userId, userId)).orderBy(asc(chats.createdAt));
  const ids = chatRows.map((c) => c.id);
  const msgRows = ids.length ? await db.select().from(messages).where(inArray(messages.chatId, ids)).orderBy(asc(messages.createdAt)) : [];

  if (items) {
    const title = new Map(chatRows.map((c) => [c.id, c.title]));
    const files: Array<{ name: string; kind: string; size: number; chatId: string; chat: string; at: string }> = [];
    const projects: Array<{ name: string; chatId: string; chat: string; at: string; size: number }> = [];
    const links: Array<{ title: string; url: string; chatId: string; chat: string }> = [];
    const seen = new Set<string>();
    for (const m of msgRows) {
      const meta = (m.meta ?? {}) as MessageMeta;
      const at = m.createdAt.toISOString();
      const chat = title.get(m.chatId) ?? "Chat";
      for (const a of (Array.isArray(meta.attachments) ? meta.attachments : []) as Attachment[]) if (a && typeof a === "object") files.push({ name: a.name, kind: a.kind, size: a.size, chatId: m.chatId, chat, at });
      if (meta.file && typeof meta.file.content === "string") projects.push({ name: meta.file.name, chatId: m.chatId, chat, at, size: meta.file.content.length });
      if (meta.kind === "task" && /```html/.test(m.content)) projects.push({ name: `Website · ${chat}`, chatId: m.chatId, chat, at, size: m.content.length });
      for (const s of Array.isArray(meta.sources) ? meta.sources : []) {
        if (!s?.url || seen.has(s.url)) continue;
        seen.add(s.url);
        links.push({ title: s.title, url: s.url, chatId: m.chatId, chat });
      }
      for (const u of (m.content ?? "").match(/https?:\/\/[^\s)\]>"']+/g) ?? []) {
        if (seen.has(u) || links.length > 300) continue;
        seen.add(u);
        links.push({ title: u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60), url: u, chatId: m.chatId, chat });
      }
    }
    return Response.json({ files: files.reverse(), projects: projects.reverse(), links: links.reverse() });
  }

  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const mem = await db.select().from(memories).where(eq(memories.userId, userId));
  const data = {
    exportedAt: new Date().toISOString(),
    app: "Oggling AI",
    profile: u ? { name: u.name, email: u.email, provider: u.provider, createdAt: u.createdAt, settings: u.settings } : null,
    memories: mem.map((x) => ({ content: x.content, createdAt: x.createdAt })),
    chats: chatRows.map((c) => ({
      id: c.id,
      title: c.title,
      createdAt: c.createdAt,
      messages: msgRows
        .filter((m) => m.chatId === c.id)
        .map((m) => ({ role: m.role, model: m.modelId, content: m.content, createdAt: m.createdAt })),
    })),
  };
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="oggling-ai-data.json"' },
  });
}
