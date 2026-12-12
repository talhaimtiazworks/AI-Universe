import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories } from "@/db/schema";
import { getUserId, unauthorized } from "@/lib/server/auth";
import { completeText, extractJson } from "@/lib/server/providers";

export const dynamic = "force-dynamic";

async function list(userId: string) {
  return db.select().from(memories).where(eq(memories.userId, userId)).orderBy(asc(memories.createdAt));
}

function heuristics(text: string): string[] {
  const out: string[] = [];
  const name = text.match(/\b(?:my name is|i am called|call me|mera naam|mera name)\s+([A-Za-z][\w-]{1,24})/i);
  if (name) out.push(`User's name is ${name[1]}`);
  const like = text.match(/\b(?:i (?:really )?(?:like|love|enjoy)|mujhe pasand hai)\s+((?:(?!\s+and\s+i\b)[^.!?,\n]){2,60})/i);
  if (like) out.push(`User likes ${like[1].trim()}`);
  const rem = text.match(/\b(?:remember(?: that)?|yaad rakhna(?: ke)?)\s+([^\n]{3,140})/i);
  if (rem) out.push(rem[1].trim());
  return out;
}

async function addFacts(userId: string, facts: string[]) {
  const existing = await list(userId);
  const have = existing.map((m) => m.content.toLowerCase());
  const added: string[] = [];
  for (const raw of facts) {
    const f = raw.trim().replace(/\s+/g, " ").slice(0, 200);
    if (f.length < 4) continue;
    const lf = f.toLowerCase();
    if (have.some((h) => h === lf || h.includes(lf) || lf.includes(h))) continue;
    await db.insert(memories).values({ userId, content: f });
    have.push(lf);
    added.push(f);
  }
  return added;
}

export async function GET() {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  return Response.json({ memories: await list(userId) });
}

export async function POST(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { content?: string; facts?: string[]; extract?: string };
  const facts: string[] = [];
  if (body.content) facts.push(body.content);
  if (body.facts?.length) facts.push(...body.facts);
  if (body.extract && body.extract.trim().length > 6) {
    const text = body.extract.slice(0, 1500);
    facts.push(...heuristics(text));
    if (/\b(i|i'm|im|my|me|mine|mera|meri|mere|mujhe|main|mai|hum|apna)\b/i.test(text)) {
      const res = await completeText({
        messages: [
          {
            role: "system",
            content:
              'Extract lasting personal facts about the USER from their chat message (name, age, city, job, studies, likes, dislikes, goals, family, pets, relationships, birthdays). Ignore questions, temporary states and facts about others. Reply ONLY with JSON: {"facts": ["short third-person fact", ...]} — use {"facts": []} when nothing lasting.',
          },
          { role: "user", content: text },
        ],
        maxTokens: 200,
        temperature: 0,
        json: true,
      });
      const parsed = extractJson<{ facts?: string[] }>(res, { facts: [] });
      if (Array.isArray(parsed.facts)) facts.push(...parsed.facts.filter((f) => typeof f === "string").slice(0, 5));
    }
  }
  const added = await addFacts(userId, facts);
  return Response.json({ added, memories: await list(userId) });
}

export async function DELETE(req: Request) {
  const userId = await getUserId();
  if (!userId) return unauthorized();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (id) await db.delete(memories).where(and(eq(memories.userId, userId), eq(memories.id, id)));
  else await db.delete(memories).where(eq(memories.userId, userId));
  return Response.json({ ok: true, memories: await list(userId) });
}
