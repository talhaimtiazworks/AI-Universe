export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UA = "OgglingAI/1.0 (AI chat & video studio)";
const BAD = /\b(map|diagram|logo|chart|flag|coat of arms|seal|icon|graph|scheme|signature|document|page|text|svg|plan|stamp|banknote|coin)\b/i;

interface Hit {
  url: string;
  w: number;
  h: number;
  title: string;
}

const okShape = (w: number, h: number) => w >= 600 && h >= 340 && w / h > 0.55 && w / h < 2.4;

async function wikimedia(q: string, n: number): Promise<Hit[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&gsrnamespace=6&gsrlimit=${n * 2}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1280&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(9000) });
  const j = (await res.json()) as {
    query?: { pages?: Record<string, { index?: number; title?: string; imageinfo?: Array<{ thumburl?: string; thumbwidth?: number; thumbheight?: number; mime?: string }> }> };
  };
  return Object.values(j.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const ii = p.imageinfo?.[0];
      if (!ii?.thumburl || !/jpe?g|png|webp/i.test(ii.mime ?? "")) return [];
      const w = ii.thumbwidth ?? 0;
      const h = ii.thumbheight ?? 0;
      if (!okShape(w, h) || BAD.test(p.title ?? "")) return [];
      return [{ url: ii.thumburl, w, h, title: (p.title ?? "").replace(/^File:/, "").replace(/\.\w+$/, "") }];
    })
    .slice(0, n);
}

async function openverse(q: string, n: number): Promise<Hit[]> {
  const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${n}&mature=false`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const j = (await res.json()) as { results?: Array<{ url?: string; width?: number; height?: number; title?: string }> };
  return (j.results ?? [])
    .filter((r) => r.url && okShape(r.width ?? 1000, r.height ?? 700) && !BAD.test(r.title ?? ""))
    .map((r) => ({ url: r.url as string, w: r.width ?? 0, h: r.height ?? 0, title: r.title ?? "" }));
}

/** Free real-world photos (Wikimedia Commons + Openverse) used as B-roll by the creator AIs. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const n = Math.min(10, Math.max(1, Number(sp.get("n")) || 6));
  if (!q) return Response.json({ results: [] });
  const [a, b] = await Promise.allSettled([wikimedia(q, n), openverse(q, n)]);
  const seen = new Set<string>();
  const results: Array<Hit & { src: string }> = [];
  for (const s of [a, b]) {
    if (s.status !== "fulfilled") continue;
    for (const h of s.value) {
      if (seen.has(h.url)) continue;
      seen.add(h.url);
      results.push({ ...h, src: h.url, url: `/api/proxy?u=${encodeURIComponent(h.url)}` });
    }
  }
  return Response.json({ results: results.slice(0, n * 2) });
}
