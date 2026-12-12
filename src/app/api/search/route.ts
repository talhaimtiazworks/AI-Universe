import type { SearchResult } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const strip = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

async function ddgHtml(q: string): Promise<SearchResult[]> {
  const res = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ q }).toString(),
    signal: AbortSignal.timeout(8000),
  });
  const html = await res.text();
  const out: SearchResult[] = [];
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 6) {
    let url = m[1];
    const u = url.match(/uddg=([^&]+)/);
    if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith("//")) url = `https:${url}`;
    out.push({ title: strip(m[2]), url, snippet: strip(m[3]), source: "DuckDuckGo" });
  }
  return out;
}

async function ddgInstant(q: string): Promise<SearchResult[]> {
  const res = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(8000),
  });
  const j = (await res.json()) as {
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string; Topics?: Array<{ Text?: string; FirstURL?: string }> }>;
  };
  const out: SearchResult[] = [];
  if (j.AbstractText && j.AbstractURL) out.push({ title: j.Heading || q, url: j.AbstractURL, snippet: j.AbstractText, source: "DuckDuckGo" });
  const topics = (j.RelatedTopics ?? []).flatMap((t) => (t.Topics ? t.Topics : [t]));
  for (const t of topics.slice(0, 4)) {
    if (t.FirstURL && t.Text) out.push({ title: t.Text.split(" - ")[0].slice(0, 90), url: t.FirstURL, snippet: t.Text, source: "DuckDuckGo" });
  }
  return out;
}

async function wikipedia(q: string): Promise<SearchResult[]> {
  const res = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=4&origin=*`,
    { headers: { "User-Agent": "OgglingAI/1.0 (chat app)" }, signal: AbortSignal.timeout(8000) },
  );
  const j = (await res.json()) as { query?: { search?: Array<{ title: string; snippet: string }> } };
  return (j.query?.search ?? []).map((s) => ({
    title: s.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, "_"))}`,
    snippet: strip(s.snippet),
    source: "Wikipedia",
  }));
}

async function googleGrounding(q: string): Promise<SearchResult[]> {
  const key = process.env.KEY_JARVIS;
  if (!key) return [];
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: q }] }], tools: [{ google_search: {} }] }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const j = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> };
    }>;
  };
  const c = j.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join(" ").slice(0, 300);
  return (c?.groundingMetadata?.groundingChunks ?? [])
    .filter((g) => g.web?.uri)
    .slice(0, 6)
    .map((g) => ({ title: g.web?.title || "Web result", url: g.web?.uri as string, snippet: text, source: "Google" }));
}

export async function POST(req: Request) {
  const { q } = (await req.json().catch(() => ({}))) as { q?: string };
  const query = (q ?? "").trim().slice(0, 300);
  if (!query) return Response.json({ results: [] });
  const settled = await Promise.allSettled([googleGrounding(query), ddgHtml(query), ddgInstant(query), wikipedia(query)]);
  const seen = new Set<string>();
  const results: SearchResult[] = [];
  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    for (const r of s.value) {
      const k = r.url.replace(/[#?].*$/, "");
      if (!r.url || seen.has(k)) continue;
      seen.add(k);
      results.push(r);
    }
  }
  return Response.json({ results: results.slice(0, 8) });
}
