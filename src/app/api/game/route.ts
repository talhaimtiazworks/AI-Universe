import { getModel } from "@/lib/models";
import { completeText, extractJson } from "@/lib/server/providers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Body {
  type?: "trivia" | "rate-cake" | "taunt" | "clue";
  topic?: string;
  count?: number;
  modelId?: string;
  cake?: string;
  context?: string;
  target?: string;
}

const clean = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const ai = getModel(b.modelId);
  const persona = ai ? `You are ${ai.name}, a ${ai.gender} AI: ${ai.vibe}.` : "You are a fun game host.";

  if (b.type === "trivia") {
    const n = Math.min(12, Math.max(3, b.count ?? 8));
    const res = await completeText({
      json: true,
      maxTokens: 1800,
      temperature: 0.9,
      messages: [
        {
          role: "system",
          content: `Write ${n} fun multiple-choice trivia questions${b.topic ? ` about ${b.topic}` : " on mixed topics (science, geography, movies, tech, sports, history)"}, medium difficulty, short. Reply JSON only: {"questions":[{"q":"question","a":["option1","option2","option3","option4"],"c":index of correct option 0-3}]}`,
        },
        { role: "user", content: `Seed ${Math.random().toString(36).slice(2, 8)}` },
      ],
    });
    const p = extractJson<{ questions?: Array<{ q?: string; a?: string[]; c?: number }> }>(res, {});
    const questions = (p.questions ?? [])
      .filter((x) => x.q && Array.isArray(x.a) && x.a.length === 4 && Number.isInteger(x.c) && (x.c as number) >= 0 && (x.c as number) < 4)
      .map((x) => ({ q: clean(x.q, 160), a: (x.a as string[]).map((o) => clean(o, 60)), c: x.c as number }));
    return Response.json({ questions });
  }

  if (b.type === "rate-cake") {
    const res = await completeText({
      json: true,
      maxTokens: 300,
      temperature: 0.9,
      messages: [
        {
          role: "system",
          content: `${persona} You are judging a cake the user decorated in a cake game. Be warm, funny and specific in your own style. Reply JSON only: {"score": integer 1-10, "feedback": "2-3 sentences", "tip": "one improvement tip"}`,
        },
        { role: "user", content: `My cake: ${clean(b.cake, 900)}` },
      ],
    });
    const p = extractJson<{ score?: number; feedback?: string; tip?: string }>(res, {});
    return Response.json({
      score: Math.min(10, Math.max(1, Math.round(Number(p.score) || 7))),
      feedback: clean(p.feedback, 400) || "That looks delicious! Great colors and nice toppings.",
      tip: clean(p.tip, 200),
    });
  }

  if (b.type === "clue") {
    const res = await completeText({
      maxTokens: 80,
      temperature: 0.9,
      messages: [
        { role: "system", content: `${persona} Give ONE playful riddle-style clue (max 18 words) for a hidden object in a game. Don't say its name.` },
        { role: "user", content: `Object: ${clean(b.target, 80)}` },
      ],
    });
    return Response.json({ clue: clean(res, 160) });
  }

  const res = await completeText({
    maxTokens: 60,
    temperature: 1,
    messages: [
      { role: "system", content: `${persona} Say ONE short, playful game-chat line (max 14 words) in your own style. No quotes.` },
      { role: "user", content: clean(b.context, 200) || "We are playing a game together." },
    ],
  });
  return Response.json({ line: clean(res, 140) });
}
