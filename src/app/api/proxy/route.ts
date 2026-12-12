export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOW = [/(^|\.)wikimedia\.org$/, /(^|\.)wikipedia\.org$/, /(^|\.)staticflickr\.com$/, /(^|\.)flickr\.com$/, /(^|\.)openverse\.org$/, /(^|\.)pollinations\.ai$/];

/** Same-origin image proxy so canvas video rendering never gets "tainted". */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOW.some((re) => re.test(target.hostname))) return new Response("Host not allowed", { status: 403 });
  try {
    const res = await fetch(target, { headers: { "User-Agent": "OgglingAI/1.0 (AI chat & video studio)" }, signal: AbortSignal.timeout(20_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new Response("Not an image", { status: 502 });
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 15 * 1024 * 1024) return new Response("Too large", { status: 413 });
    return new Response(buf, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" } });
  } catch {
    return new Response("Fetch failed", { status: 502 });
  }
}
