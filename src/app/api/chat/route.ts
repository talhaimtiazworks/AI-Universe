import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { gameLogs, memories } from "@/db/schema";
import { getModel, MODELS } from "@/lib/models";
import { behaviorInstructions } from "@/lib/behaviors";
import { getUserId } from "@/lib/server/auth";
import { buildPrompt } from "@/lib/server/prompt";
import { streamCompletion } from "@/lib/server/providers";
import type { ChatTask, SearchResult, WireMessage } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface Body {
  modelId: string;
  history: WireMessage[];
  userName?: string;
  mode?: string;
  persona?: string;
  language?: string;
  participants?: string[];
  replyTo?: { name: string; text: string } | null;
  task?: ChatTask | null;
  autoSwitch?: boolean;
  sources?: SearchResult[];
  docs?: string;
  memoryOn?: boolean;
  long?: boolean;
  thinking?: boolean;
  /** other real people in a group chat */
  humans?: string[];
  /** active Human Behavior for this AI */
  behavior?: unknown;
}

function ago(d: Date) {
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body || !Array.isArray(body.history)) return Response.json({ error: "Bad request" }, { status: 400 });
  const model = getModel(body.modelId) ?? MODELS[0];
  const userId = await getUserId();

  let mems: string[] = [];
  let games: string[] = [];
  if (userId && body.memoryOn !== false) {
    const [memRows, gameRows] = await Promise.all([
      db
        .select({ content: memories.content })
        .from(memories)
        .where(eq(memories.userId, userId))
        .orderBy(desc(memories.createdAt))
        .limit(40)
        .catch(() => []),
      db
        .select()
        .from(gameLogs)
        .where(eq(gameLogs.userId, userId))
        .orderBy(desc(gameLogs.createdAt))
        .limit(6)
        .catch(() => []),
    ]);
    mems = memRows.map((r) => r.content).reverse();
    games = gameRows
      .map((g) => {
        const top = (Array.isArray(g.standings) ? g.standings : [])
          .slice(0, 5)
          .map((s, i) => `${i + 1}. ${s.isUser ? `${s.name} (the user)` : s.name}${s.value ? ` ${s.value}` : ""}`)
          .join(", ");
        const ev = (Array.isArray(g.events) ? g.events : []).slice(-3).join("; ");
        return `${ago(g.createdAt)} — ${g.game}${g.headline ? `: ${g.headline}` : ""}${top ? ` | ${top}` : ""}${ev ? ` | highlights: ${ev}` : ""}`;
      })
      .reverse();
  }

  const beh = behaviorInstructions(body.behavior);
  const participants = (body.participants ?? []).filter((id) => getModel(id));
  const humans = (Array.isArray(body.humans) ? body.humans : [])
    .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
    .map((h) => h.slice(0, 40))
    .slice(0, 12);
  const messages = buildPrompt({
    model,
    history: body.history.slice(-30),
    userName: body.userName || "Friend",
    mode: body.mode || "friends",
    persona: body.persona || "",
    language: body.language || "auto",
    participants,
    memories: mems,
    replyTo: body.replyTo ?? null,
    task: body.task ?? null,
    autoSwitch: body.autoSwitch !== false,
    sources: body.sources,
    docs: body.docs,
    thinking: body.thinking === true,
    games,
    humans,
    behavior: beh.text || undefined,
  });

  const groupy = participants.length > 1 && !body.task && !body.long;
  const codey = body.task?.type === "build" || body.task?.type === "file" || body.long;
  let maxTokens = codey ? 4000 : groupy ? 500 : 2000;
  // "short" behaviors are kept short by the prompt; thinking models also spend tokens on reasoning, so keep headroom
  if (!body.task && !body.long && beh.length === "short") maxTokens = Math.min(maxTokens, 900);
  const stream = streamCompletion({
    modelId: model.id,
    messages,
    maxTokens,
    temperature: body.task?.type === "build" || body.task?.type === "file" ? 0.5 : 0.95,
    signal: req.signal,
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
}
