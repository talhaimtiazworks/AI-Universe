import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chats, memories, users } from "@/db/schema";
import { COOKIE, getUserId, publicUser, unauthorized } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

interface Patch {
  name?: string;
  settings?: Record<string, unknown>;
  avatar?: string | null;
}

export async function PATCH(req: Request) {
  const id = await getUserId();
  if (!id) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as Patch;
  const patch: Partial<typeof users.$inferInsert> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 40);
  if (body.settings && typeof body.settings === "object" && !Array.isArray(body.settings)) patch.settings = body.settings;
  if (body.avatar === null) patch.avatar = null;
  else if (typeof body.avatar === "string" && (body.avatar.startsWith("data:image/") || body.avatar.startsWith("https://")) && body.avatar.length < 400_000) {
    patch.avatar = body.avatar;
  }
  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, id));
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return Response.json({ ok: true, user: u ? publicUser(u) : null });
}

/** DELETE → delete account (sessions cascade) · DELETE ?data=1 → delete chats & memories but keep the account */
export async function DELETE(req: Request) {
  const id = await getUserId();
  if (!id) return unauthorized();
  if (new URL(req.url).searchParams.get("data") === "1") {
    await db.delete(chats).where(eq(chats.userId, id));
    await db.delete(memories).where(eq(memories.userId, id));
    return Response.json({ ok: true });
  }
  await db.delete(users).where(eq(users.id, id));
  const store = await cookies();
  store.delete(COOKIE);
  return Response.json({ ok: true });
}
