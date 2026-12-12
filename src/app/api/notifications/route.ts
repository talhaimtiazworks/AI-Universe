import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const items = await db.select().from(notifications).where(eq(notifications.userId, uid)).orderBy(desc(notifications.createdAt)).limit(60);
  const [u] = await db
    .select({ n: count(notifications.id) })
    .from(notifications)
    .where(and(eq(notifications.userId, uid), eq(notifications.read, false)));
  return Response.json({ items, unread: Number(u?.n ?? 0) });
}

/** { all: true } or { id } → mark as read */
export async function PATCH(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { id?: number; all?: boolean };
  if (body.all) await db.update(notifications).set({ read: true }).where(eq(notifications.userId, uid));
  else if (body.id) await db.update(notifications).set({ read: true }).where(and(eq(notifications.userId, uid), eq(notifications.id, Number(body.id))));
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (id) await db.delete(notifications).where(and(eq(notifications.userId, uid), eq(notifications.id, id)));
  else await db.delete(notifications).where(eq(notifications.userId, uid));
  return Response.json({ ok: true });
}
