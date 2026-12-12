import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMembers, chats, notifications } from "@/db/schema";

/** owner or member of a (group) chat? */
export async function chatAccess(userId: string, chatId: string): Promise<{ ok: boolean; owner: boolean; exists: boolean; isGroup: boolean }> {
  const [c] = await db.select({ userId: chats.userId, isGroup: chats.isGroup }).from(chats).where(eq(chats.id, chatId)).limit(1);
  if (!c) return { ok: false, owner: false, exists: false, isGroup: false };
  if (c.userId === userId) return { ok: true, owner: true, exists: true, isGroup: c.isGroup };
  const [m] = await db
    .select({ u: chatMembers.userId })
    .from(chatMembers)
    .where(and(eq(chatMembers.chatId, chatId), eq(chatMembers.userId, userId)))
    .limit(1);
  return { ok: Boolean(m), owner: false, exists: true, isGroup: c.isGroup };
}

/** best-effort notification (never breaks the calling request) */
export async function notify(userId: string, type: string, title: string, body: string, data: Record<string, unknown> = {}) {
  try {
    await db.insert(notifications).values({ userId, type, title, body, data });
  } catch {
    /* ignore */
  }
}

export const lightAvatar = (a: string | null | undefined) => (a && a.length < 300_000 ? a : null);

/** the public URL people use to open the site (works behind the preview proxy) */
export function publicOrigin(req: Request): string {
  const h = req.headers;
  const origin = h.get("origin");
  if (origin && !/\/\/(0\.0\.0\.0|127\.0\.0\.1)(:|$)/.test(origin)) return origin;
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = (h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https")).split(",")[0].trim();
  if (host && !/^(0\.0\.0\.0|127\.0\.0\.1)(:|$)/.test(host)) return `${proto}://${host}`;
  return new URL(req.url).origin;
}
