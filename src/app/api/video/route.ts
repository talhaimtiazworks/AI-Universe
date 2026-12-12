import { getModel } from "@/lib/models";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const AIML = "https://api.aimlapi.com/v2/video/generations";

// remembers keys that can't generate real videos (no funds / sandbox) so we don't retry every time
const g = globalThis as typeof globalThis & { __ogVidBreaker?: Map<string, { until: number; reason: string }> };
const breaker = g.__ogVidBreaker ?? (g.__ogVidBreaker = new Map());

/** Try a real AI video generation with a video AI's own AI/ML API key. Falls back to the browser engine. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { modelId?: string; prompt?: string; imageUrl?: string; duration?: number };
  const def = getModel(body.modelId);
  if (!def || def.kind === "chat" || !body.prompt) return Response.json({ engine: "browser", reason: "not a creator AI" });
  const key = process.env[def.envKey];
  if (!key) return Response.json({ engine: "browser", reason: "no key configured" });
  const tripped = breaker.get(def.id);
  if (tripped && tripped.until > Date.now()) return Response.json({ engine: "browser", reason: tripped.reason });

  const payload: Record<string, unknown> = {
    model: def.videoModel ?? "aimlapi/seedance-2.5-flash-uncensored",
    prompt: `${body.prompt}. Visual style: ${def.videoStyle?.name ?? "cinematic"}.`.slice(0, 1800),
    duration: String(Math.min(10, Math.max(4, Math.round(body.duration ?? 5)))),
    resolution: "720p",
    generate_audio: false,
  };
  if (body.imageUrl) payload.image_url = body.imageUrl;
  try {
    const res = await fetch(AIML, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await res.json().catch(() => ({}))) as { id?: string; message?: string; error?: { message?: string }; meta?: { provider?: string; model?: string } };
    if (!res.ok || !j.id) {
      const reason = j.message ?? j.error?.message ?? `HTTP ${res.status}`;
      breaker.set(def.id, { until: Date.now() + 15 * 60_000, reason });
      return Response.json({ engine: "browser", reason });
    }
    if (j.meta?.provider === "sandbox" || String(j.meta?.model ?? "").startsWith("sandbox/")) {
      const reason = "sandbox key — returns sample clips only";
      breaker.set(def.id, { until: Date.now() + 6 * 3_600_000, reason });
      return Response.json({ engine: "browser", reason });
    }
    return Response.json({ engine: "aiml", id: j.id });
  } catch {
    return Response.json({ engine: "browser", reason: "network error" });
  }
}

/** Poll a real AI video generation. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const def = getModel(sp.get("modelId"));
  const id = sp.get("id");
  if (!def || !id) return Response.json({ status: "error" }, { status: 400 });
  const key = process.env[def.envKey];
  if (!key) return Response.json({ status: "error" });
  try {
    const res = await fetch(`${AIML}?generation_id=${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await res.json().catch(() => ({}))) as { status?: string; video?: { url?: string } | Array<{ url?: string }>; error?: { message?: string } };
    const url = Array.isArray(j.video) ? j.video[0]?.url : j.video?.url;
    if (url && /sandbox-assets/.test(url)) return Response.json({ status: "sandbox" });
    return Response.json({ status: j.status ?? "generating", url, error: j.error?.message });
  } catch {
    return Response.json({ status: "generating" });
  }
}
