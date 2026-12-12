import { count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chats, memories, messages } from "@/db/schema";
import { MODELS } from "@/lib/models";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { publicOrigin } from "@/lib/server/access";

export const dynamic = "force-dynamic";

const mask = (k: string) => (k.length > 10 ? `${k.slice(0, 4)}••••${k.slice(-4)}` : "••••");
const PROVIDER: Record<string, string> = {
  deepseek: "DeepSeek",
  gemini: "Google Gemini",
  groq: "Groq",
  moonshot: "Moonshot",
  aiml: "AI/ML API",
  custom: "Custom",
  pollinations: "Pollinations",
};

export async function GET(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  try {
    return await buildStats(req, userId);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Stats failed" }, { status: 500 });
  }
}

async function buildStats(req: Request, userId: string) {
  const [agg] = await db
    .select({
      total: count(messages.id),
      mine: sql<number>`count(*) filter (where ${messages.role} = 'user')`,
      ai: sql<number>`count(*) filter (where ${messages.role} = 'assistant')`,
      bytes: sql<number>`coalesce(sum(length(${messages.content}) + length(${messages.meta}::text)), 0)`,
      files: sql<number>`coalesce(sum(case when jsonb_typeof(${messages.meta}->'attachments') = 'array' then jsonb_array_length(${messages.meta}->'attachments') else 0 end), 0)`,
      images: sql<number>`coalesce(sum(case when jsonb_typeof(${messages.meta}->'images') = 'array' then jsonb_array_length(${messages.meta}->'images') else 0 end), 0)`,
    })
    .from(messages)
    .innerJoin(chats, eq(chats.id, messages.chatId))
    .where(eq(chats.userId, userId));
  const [c] = await db.select({ n: count(chats.id) }).from(chats).where(eq(chats.userId, userId));
  const [m] = await db.select({ n: count(memories.id) }).from(memories).where(eq(memories.userId, userId));
  const perModel = await db
    .select({ modelId: messages.modelId, n: count(messages.id) })
    .from(messages)
    .innerJoin(chats, eq(chats.id, messages.chatId))
    .where(eq(chats.userId, userId))
    .groupBy(messages.modelId);
  const keys = MODELS.map((x) => {
    const k = process.env[x.envKey];
    return { id: x.id, name: x.name, kind: x.kind, provider: PROVIDER[x.provider] ?? x.provider, key: k ? mask(k) : null };
  });
  const origin = publicOrigin(req);
  return Response.json({
    messages: Number(agg?.total ?? 0),
    mine: Number(agg?.mine ?? 0),
    ai: Number(agg?.ai ?? 0),
    bytes: Number(agg?.bytes ?? 0),
    files: Number(agg?.files ?? 0),
    images: Number(agg?.images ?? 0),
    chats: Number(c?.n ?? 0),
    memories: Number(m?.n ?? 0),
    perModel: perModel.filter((p) => p.modelId).map((p) => ({ id: p.modelId as string, n: Number(p.n) })),
    keys,
    website: origin,
  });
}
