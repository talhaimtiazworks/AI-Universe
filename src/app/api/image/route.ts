export const dynamic = "force-dynamic";
export const maxDuration = 120;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// serialize server-side generations so the shared free quota isn't wasted by parallel calls
const g = globalThis as typeof globalThis & { __ogImgQueue?: Promise<unknown> };

async function generate(url: string): Promise<Response | null> {
  const started = Date.now();
  for (let attempt = 0; attempt < 4 && Date.now() - started < 105_000; attempt++) {
    try {
      const headers: Record<string, string> = {};
      if (process.env.POLLINATIONS_KEY) headers.Authorization = `Bearer ${process.env.POLLINATIONS_KEY}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
      const type = res.headers.get("content-type") ?? "";
      if (res.ok && type.startsWith("image/")) {
        const buf = await res.arrayBuffer();
        return new Response(buf, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" } });
      }
      let wait = Number(res.headers.get("retry-after")) || 0;
      if (!wait) {
        const text = await res.text().catch(() => "");
        wait = Number(/retry after (\d+)/i.exec(text)?.[1] ?? 6);
      }
      if (Date.now() - started + wait * 1000 > 105_000) break;
      await sleep(Math.min(wait + 1, 47) * 1000);
    } catch {
      await sleep(2000);
    }
  }
  return null;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const prompt = (sp.get("prompt") ?? "").slice(0, 900);
  if (!prompt) return new Response("Missing prompt", { status: 400 });
  const seed = sp.get("seed") ?? String(Math.floor(Math.random() * 1e6));
  const w = Math.min(1280, Math.max(256, Number(sp.get("w")) || 1024));
  const h = Math.min(1280, Math.max(256, Number(sp.get("h")) || 1024));
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&seed=${seed}&nologo=true`;

  const prev = g.__ogImgQueue ?? Promise.resolve();
  const job = prev.catch(() => undefined).then(() => generate(url));
  g.__ogImgQueue = job.catch(() => undefined);
  const res = await job;
  return res ?? new Response("Image engine busy", { status: 503 });
}
