import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { currentUser, endSession, ensureUsername, publicUser, startSession } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const found = await currentUser();
  if (!found) return Response.json({ user: null });
  const u = await ensureUsername(found);
  return Response.json({ user: publicUser(u), settings: u.settings ?? {} });
}

/** Guest sign-in (full accounts are created through Jarvis via /api/account). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string };
  const id = crypto.randomUUID();
  const name = (body.name ?? "").trim().slice(0, 40) || `Guest${Math.floor(1000 + Math.random() * 9000)}`;
  await db.insert(users).values({ id, name, provider: "guest", settings: {} });
  const token = await startSession(id, req);
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  const u = await ensureUsername(row);
  return Response.json({ user: publicUser(u), settings: {}, token });
}

export async function DELETE() {
  await endSession();
  return Response.json({ ok: true });
}
