import { getModel, type ModelDef } from "@/lib/models";
import { completeText, extractJson } from "@/lib/server/providers";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

type PlanType = "enhance" | "image-edit" | "video-frames" | "video-edit" | "team-video" | "team-image" | "team-edit" | "intent";
interface Body {
  type?: PlanType;
  instruction?: string;
  description?: string;
  team?: string[];
  duration?: number;
}

const MOODS = ["epic", "chill", "happy", "dark", "dreamy", "hype", "retro"];
const TRANS = ["fade", "wipe", "zoom", "glitch", "slide", "flash"];
const FILTERS = ["none", "grayscale", "sepia", "vivid", "invert", "blur", "cool", "warm", "dream"];
const ANGLES = [
  "wide establishing view",
  "dramatic low angle",
  "intimate close-up",
  "bird's-eye view",
  "silhouette at golden hour",
  "night scene with glowing lights",
  "macro detail shot",
  "dynamic action moment",
  "calm minimal composition",
  "surreal dreamlike version",
  "rainy moody atmosphere",
  "bright joyful morning",
];
const SCENES = ["It all begins", "A closer look", "The big moment", "The final glow", "One last surprise"];
const STOP = new Set("a an the of for and with to in on at by from make create generate video image picture photo please me my some about showing ki ka ke ek bana banao do kar karo".split(" "));

const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const hex = (s: unknown) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s) ? s : null);
const keywords = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
const teamDefs = (ids?: string[]) => (ids ?? []).map((id) => getModel(id)).filter((m): m is ModelDef => Boolean(m)).slice(0, 24);
const roster = (team: ModelDef[]) =>
  team.map((m) => `- ${m.id}: ${m.name} — video style "${m.videoStyle?.name ?? "classic"}", art style "${m.imageStyle?.prompt ?? "digital art"}"`).join("\n");

function normBoard(raw: Record<string, unknown> | undefined, m: ModelDef, idea: string, i: number) {
  const vs = m.videoStyle;
  const kw = keywords(idea);
  const r = raw ?? {};
  const scenes = Array.isArray(r.s) ? (r.s as unknown[]).map((x) => clean(x, 48)).filter(Boolean).slice(0, 5) : [];
  const q = Array.isArray(r.q) ? (r.q as unknown[]).map((x) => clean(x, 40)).filter(Boolean).slice(0, 3) : [];
  const pal = Array.isArray(r.c) ? (r.c as unknown[]).map(hex).filter((x): x is string => Boolean(x)) : [];
  const angle = ANGLES[(i * 5) % ANGLES.length];
  return {
    title: clean(r.t, 40) || `${idea.split(" ").slice(0, 3).join(" ")} · ${vs?.name ?? "Cut"}`,
    logline: clean(r.l, 160) || `A ${vs?.name ?? "fresh"} take on ${idea} — ${angle}.`,
    image: clean(r.i, 420) || `${idea}, ${angle}, ${m.imageStyle?.prompt ?? ""}`,
    queries: q.length ? q : [kw.slice(0, 2).join(" ") || idea.slice(0, 30), `${kw[0] ?? "city"} ${["night", "sky", "light", "nature", "street", "sunset"][i % 6]}`],
    scenes: scenes.length >= 3 ? scenes : SCENES.slice(0, 4),
    mood: MOODS.includes(String(r.m)) ? String(r.m) : vs?.mood ?? "epic",
    palette: pal.length >= 3 ? pal.slice(0, 3) : vs?.palette ?? ["#a855f7", "#22d3ee", "#0b0614"],
    transition: TRANS.includes(String(r.x)) ? String(r.x) : vs?.transition ?? "fade",
  };
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  const instruction = (body.instruction ?? "").slice(0, 800);
  const description = (body.description ?? "").slice(0, 1500);

  /* ---------- every creator gets its OWN storyboard ---------- */
  if (body.type === "team-video") {
    const team = teamDefs(body.team);
    const res = await completeText({
      json: true,
      maxTokens: 4200,
      temperature: 0.95,
      messages: [
        {
          role: "system",
          content: `You run a film studio. ${team.length} AI directors will each make their OWN short video about the user's idea. Give EVERY director a COMPLETELY DIFFERENT concept: different setting, subject angle, time of day, story beat, camera language, colors and mood that fit their style. No two titles, scenes or palettes may be alike.
Reply JSON only:
{"boards":{"<id>":{"t":"title max 5 words","l":"logline max 16 words","i":"detailed image prompt for this director's key visual, max 40 words, in their style","q":["2-3 word real-world photo search","another different 2-3 word photo search"],"s":["scene 1 caption max 6 words","scene 2","scene 3","scene 4"],"m":"epic|chill|happy|dark|dreamy|hype|retro","c":["#hex","#hex","#hex dark"],"x":"fade|wipe|zoom|glitch|slide|flash"}}}`,
        },
        { role: "user", content: `Idea: ${instruction}\n\nDirectors:\n${roster(team)}` },
      ],
    });
    const parsed = extractJson<{ boards?: Record<string, Record<string, unknown>> }>(res, {});
    const boards = Object.fromEntries(team.map((m, i) => [m.id, normBoard(parsed.boards?.[m.id], m, instruction, i)]));
    return Response.json({ boards });
  }

  /* ---------- every creator paints a DIFFERENT idea ---------- */
  if (body.type === "team-image") {
    const team = teamDefs(body.team);
    const res = await completeText({
      json: true,
      maxTokens: 3200,
      temperature: 0.95,
      messages: [
        {
          role: "system",
          content: `${team.length} AI artists each paint their OWN image of the user's idea. Give each artist a completely different concept, composition, scene and angle that fits their art style — no two alike. Reply JSON only: {"ideas":{"<id>":{"t":"title max 5 words","p":"detailed image prompt, max 45 words"}}}`,
        },
        { role: "user", content: `Idea: ${instruction}\n\nArtists:\n${roster(team)}` },
      ],
    });
    const parsed = extractJson<{ ideas?: Record<string, { t?: string; p?: string }> }>(res, {});
    const ideas = Object.fromEntries(
      team.map((m, i) => {
        const raw = parsed.ideas?.[m.id];
        const angle = ANGLES[(i * 5) % ANGLES.length];
        return [m.id, { title: clean(raw?.t, 40) || `${angle[0].toUpperCase()}${angle.slice(1)}`, prompt: clean(raw?.p, 450) || `${instruction}, ${angle}` }];
      }),
    );
    return Response.json({ ideas });
  }

  /* ---------- every creator edits the user's video its own way ---------- */
  if (body.type === "team-edit") {
    const team = teamDefs(body.team);
    const dur = clamp(num(body.duration, 10), 1, 900);
    const res = await completeText({
      json: true,
      maxTokens: 3200,
      temperature: 0.9,
      messages: [
        {
          role: "system",
          content: `A user's video (${dur.toFixed(1)} seconds long) will be edited by ${team.length} AI editors. First convert the user's request into a shared base plan. Then give each editor a DIFFERENT creative take that still respects the request: a different highlight segment, zoom/crop focus, title and caption.
Reply JSON only:
{"base":{"filter":"none|grayscale|sepia|vivid|invert|blur|cool|warm|dream","speed":number 0.25-3,"caption":"exact caption the user asked for, or empty","summary":"one sentence"},"edits":{"<id>":{"cap":"short caption max 5 words","s":start seconds,"e":end seconds,"z":zoom 1-1.5,"fx":0-1,"fy":0-1,"t":"title max 4 words"}}}`,
        },
        { role: "user", content: `Request: ${instruction || "(no instructions — surprise me with your own style)"}\n\nEditors:\n${roster(team)}` },
      ],
    });
    const parsed = extractJson<{
      base?: { filter?: string; speed?: number; caption?: string; summary?: string };
      edits?: Record<string, { cap?: string; s?: number; e?: number; z?: number; fx?: number; fy?: number; t?: string }>;
    }>(res, {});
    const b = parsed.base ?? {};
    const base = {
      filter: FILTERS.includes(String(b.filter)) ? String(b.filter) : "none",
      speed: clamp(num(b.speed, 1), 0.25, 3),
      caption: clean(b.caption, 60),
      summary: clean(b.summary, 160),
    };
    const edits = Object.fromEntries(
      team.map((m, i) => {
        const e = parsed.edits?.[m.id] ?? {};
        const len = dur <= 8 ? dur : Math.min(dur, Math.max(5, dur * 0.6));
        const defS = dur <= 8 ? 0 : ((dur - len) * ((i * 37) % 100)) / 100;
        const s = clamp(num(e.s, defS), 0, Math.max(0, dur - 1));
        const end = clamp(num(e.e, s + len), Math.min(dur, s + 1), dur);
        return [
          m.id,
          {
            cap: clean(e.cap, 40),
            s,
            e: end,
            z: clamp(num(e.z, 1 + (i % 4) * 0.08), 1, 1.6),
            fx: clamp(num(e.fx, 0.5), 0, 1),
            fy: clamp(num(e.fy, 0.5), 0, 1),
            t: clean(e.t, 32) || m.videoStyle?.name || m.name,
          },
        ];
      }),
    );
    return Response.json({ base, edits });
  }

  /* ---------- does the user want media? (any language) ---------- */
  if (body.type === "intent") {
    const res = await completeText({
      json: true,
      maxTokens: 160,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            'Classify a chat message. Does the user want an IMAGE created, a VIDEO created, or just a normal CHAT reply? Users may write English, Hindi, Urdu or Roman Urdu (e.g. "video bana do", "tasveer banao", "ek pic bana ke do"). Questions ABOUT images/videos are chat. Reply JSON only: {"action":"image|video|chat","prompt":"what to create, in English, without @names, or empty"}',
        },
        { role: "user", content: instruction },
      ],
    });
    const p = extractJson<{ action?: string; prompt?: string }>(res, {});
    return Response.json({ action: p.action === "image" || p.action === "video" ? p.action : "chat", prompt: clean(p.prompt, 400) });
  }

  if (body.type === "video-edit") {
    const res = await completeText({
      json: true,
      maxTokens: 250,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            'Convert a video edit request into JSON: {"filter":"none|grayscale|sepia|vivid|invert|blur|cool|warm|dream","speed":number between 0.25 and 3,"caption":"short overlay text or empty","trimStart":seconds,"trimEnd":seconds or null,"summary":"one sentence describing the edit"}. Reply with JSON only.',
        },
        { role: "user", content: instruction || "make it cinematic" },
      ],
    });
    return Response.json({ plan: extractJson<Record<string, unknown>>(res, {}) });
  }

  if (body.type === "video-frames") {
    const res = await completeText({
      json: true,
      maxTokens: 600,
      temperature: 0.8,
      messages: [
        {
          role: "system",
          content:
            'You are a storyboard artist. Turn the idea into 5 consecutive keyframes of ONE continuous short video. Reply JSON only: {"title":"short title","style":"shared visual style keywords","frames":["detailed image prompt for frame 1", "...", "frame 5"]}.',
        },
        { role: "user", content: instruction },
      ],
    });
    const plan = extractJson<{ title?: string; style?: string; frames?: string[] }>(res, {});
    const frames = Array.isArray(plan.frames) && plan.frames.length >= 3 ? plan.frames.slice(0, 6) : [];
    return Response.json({
      title: plan.title || instruction.slice(0, 40),
      style: plan.style || "cinematic, highly detailed",
      frames: frames.length ? frames : ["establishing wide shot", "closer view", "action moment", "dramatic close-up", "final wide shot"].map((s) => `${instruction}, ${s}`),
    });
  }

  const sys =
    body.type === "image-edit"
      ? "You edit images by rewriting prompts. Given a description of an existing image and an edit request, write ONE detailed image-generation prompt that recreates the image WITH the edit applied. Reply with the prompt only."
      : "Rewrite the user's idea into ONE vivid, detailed image-generation prompt (subject, style, lighting, composition, quality keywords). Reply with the prompt only, under 80 words.";
  const res = await completeText({
    maxTokens: 220,
    temperature: 0.7,
    messages: [
      { role: "system", content: sys },
      { role: "user", content: body.type === "image-edit" ? `Existing image: ${description}\nEdit request: ${instruction}` : instruction },
    ],
  });
  const prompt = res.replace(/^["'`]+|["'`]+$/g, "").trim() || (description ? `${description}, ${instruction}` : instruction);
  return Response.json({ prompt });
}
