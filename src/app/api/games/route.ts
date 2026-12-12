import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { gameLogs } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

interface Body {
  game?: string;
  headline?: string;
  standings?: Array<{ name?: unknown; value?: unknown; isUser?: unknown; id?: unknown }>;
  events?: unknown[];
}

/** every finished game is saved on Jarvis's server so the AIs remember it later */
export async function POST(req: Request) {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const b = (await req.json().catch(() => ({}))) as Body;
  const standings = (Array.isArray(b.standings) ? b.standings : []).slice(0, 40).map((s) => ({
    name: String(s?.name ?? "").slice(0, 40),
    value: String(s?.value ?? "").slice(0, 40),
    isUser: Boolean(s?.isUser),
    id: typeof s?.id === "string" ? s.id : undefined,
  }));
  const events = (Array.isArray(b.events) ? b.events : []).slice(-30).map((e) => String(e).slice(0, 220));
  await db.insert(gameLogs).values({ userId: uid, game: String(b.game ?? "Game").slice(0, 60), headline: String(b.headline ?? "").slice(0, 160), standings, events });
  const old = await db.select({ id: gameLogs.id }).from(gameLogs).where(eq(gameLogs.userId, uid)).orderBy(desc(gameLogs.createdAt)).offset(60);
  if (old.length) await db.delete(gameLogs).where(inArray(gameLogs.id, old.map((o) => o.id)));
  return Response.json({ ok: true });
}

export async function GET() {
  const uid = await getUserId();
  if (!uid) return unauthorized();
  const rows = await db.select().from(gameLogs).where(eq(gameLogs.userId, uid)).orderBy(desc(gameLogs.createdAt)).limit(20);
  return Response.json({ games: rows });
}
