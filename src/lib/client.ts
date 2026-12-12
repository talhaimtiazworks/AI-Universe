"use client";

import type { ChatMessage } from "./types";
import { getModel } from "./models";

export const ROUTE_MARK = "\u0000ROUTE:";

/* ---------------- session token (sent as a header so login also works inside iframes / previews) ---------------- */
export const TOKEN_KEY = "og_token";
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string | null | undefined) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked */
  }
}
(function installAuthFetch() {
  if (typeof window === "undefined") return;
  const w = window as Window & { __ogAuthFetch?: boolean };
  if (w.__ogAuthFetch) return;
  w.__ogAuthFetch = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const sameApi = url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`);
      const token = sameApi ? getToken() : null;
      if (token) {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        if (!headers.has("x-og-token")) headers.set("x-og-token", token);
        return original(input, { ...init, headers });
      }
    } catch {
      /* fall back to the plain request */
    }
    return original(input, init);
  };
})();

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** in-session cache: public image URL -> object URL (instant display, canvas-safe) */
export const imageBlobCache = new Map<string, string>();
export const displaySrc = (url: string) => imageBlobCache.get(url) ?? url;

export function pollinationsUrl(prompt: string, seed: number, w: number, h: number) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 800))}?width=${w}&height=${h}&seed=${seed}&nologo=true`;
}

async function waitFrom(res: Response): Promise<number> {
  const h = Number(res.headers.get("retry-after"));
  if (h > 0) return h;
  const t = await res.text().catch(() => "");
  const m = /retry after (\d+)/i.exec(t);
  return m ? Number(m[1]) : 8;
}

/**
 * Generates an image resiliently: tries the browser's own free quota (direct) and the
 * server proxy (which queues & retries), alternating and honoring Retry-After.
 */
/**
 * Two-lane image queue: lane 0 starts on the browser's own free quota, lane 1 on the
 * server proxy — so a whole AI team's images stream in as fast as the free tier allows.
 */
const lanes: Array<Promise<unknown>> = [Promise.resolve(), Promise.resolve()];
const laneLoad = [0, 0];
export function queueImage(prompt: string, seed: number, w: number, h: number, signal?: AbortSignal, onStart?: () => void): Promise<{ url: string; blobUrl: string } | null> {
  const lane = laneLoad[0] <= laneLoad[1] ? 0 : 1;
  laneLoad[lane]++;
  const job = lanes[lane]
    .catch(() => undefined)
    .then(() => {
      if (signal?.aborted) return null;
      onStart?.();
      return fetchImage(prompt, seed, w, h, lane === 1, signal);
    })
    .finally(() => {
      laneLoad[lane]--;
    });
  lanes[lane] = job.catch(() => undefined);
  return job;
}

export async function fetchImage(prompt: string, seed: number, w: number, h: number, preferProxy = false, signal?: AbortSignal): Promise<{ url: string; blobUrl: string } | null> {
  const direct = pollinationsUrl(prompt, seed, w, h);
  const proxy = `/api/image?prompt=${encodeURIComponent(prompt.slice(0, 800))}&seed=${seed}&w=${w}&h=${h}`;
  const deadline = Date.now() + 170_000;
  let useProxy = preferProxy;
  for (let attempt = 0; attempt < 5 && Date.now() < deadline && !signal?.aborted; attempt++) {
    try {
      const res = await fetch(useProxy ? proxy : direct, { signal });
      const type = res.headers.get("content-type") ?? "";
      if (res.ok && type.startsWith("image/")) {
        const blobUrl = URL.createObjectURL(await res.blob());
        imageBlobCache.set(direct, blobUrl);
        return { url: direct, blobUrl };
      }
      const wait = useProxy ? 3 : await waitFrom(res);
      if (attempt > 0) await sleep(Math.min(wait, 46) * 1000);
    } catch {
      if (signal?.aborted) return null;
      await sleep(2500);
    }
    useProxy = !useProxy;
  }
  return null;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: { "Content-Type": "application/json", ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return (await res.json()) as T;
}

export async function streamText(
  url: string,
  body: unknown,
  onText: (visible: string) => void,
  signal?: AbortSignal,
): Promise<{ text: string; route?: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`Stream failed (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += dec.decode(value, { stream: true });
    onText(full.split(ROUTE_MARK)[0]);
  }
  const [text, route] = full.split(ROUTE_MARK);
  return { text: text.trim(), route };
}

/** strips hidden directives the AIs can emit */
export function parseDirectives(text: string): { clean: string; remember: string[]; switchTo?: string } {
  const remember: string[] = [];
  let switchTo: string | undefined;
  let clean = text.replace(/\[\[\s*remember\s*:\s*([^\]]+)\]\]/gi, (_m, f: string) => {
    remember.push(f.trim());
    return "";
  });
  clean = clean.replace(/\[\[\s*switch\s*:\s*([\w-]+)\s*\]\]/gi, (_m, id: string) => {
    if (getModel(id.toLowerCase())) switchTo = id.toLowerCase();
    return "";
  });
  clean = clean.replace(/\[\[[^\]]*$/, "");
  return { clean: clean.trim(), remember, switchTo };
}

export function compressImage(file: Blob, max = 1024, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = url;
  });
}

export function videoFrames(file: Blob, count = 4): Promise<{ frames: string[]; duration: number; url: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    const frames: string[] = [];
    const fail = () => resolve({ frames, duration: 0, url });
    v.onerror = fail;
    v.onloadedmetadata = async () => {
      const duration = Number.isFinite(v.duration) ? v.duration : 0;
      const c = document.createElement("canvas");
      const scale = Math.min(1, 512 / Math.max(v.videoWidth || 512, v.videoHeight || 512));
      c.width = Math.round((v.videoWidth || 512) * scale);
      c.height = Math.round((v.videoHeight || 288) * scale);
      const ctx = c.getContext("2d");
      if (!ctx || !duration) return resolve({ frames, duration, url });
      for (let i = 0; i < count; i++) {
        const t = (duration * (i + 0.5)) / count;
        await new Promise<void>((r) => {
          const done = () => {
            v.removeEventListener("seeked", done);
            r();
          };
          v.addEventListener("seeked", done);
          v.currentTime = Math.min(t, Math.max(0, duration - 0.05));
          setTimeout(done, 2500);
        });
        try {
          ctx.drawImage(v, 0, 0, c.width, c.height);
          frames.push(c.toDataURL("image/jpeg", 0.72));
        } catch {
          /* ignore */
        }
      }
      resolve({ frames, duration, url });
    };
    setTimeout(fail, 15000);
  });
}

export function readAsText(file: Blob): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => resolve("");
    r.readAsText(file);
  });
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function speakerName(m: ChatMessage, userName: string) {
  if (m.role === "user") return userName || "You";
  if (m.role === "system") return "Oggling";
  return getModel(m.modelId)?.name ?? "AI";
}

function transcript(title: string, msgs: ChatMessage[], userName: string) {
  const lines = [`${title}`, `Exported from Oggling AI — ${new Date().toLocaleString()}`, "".padEnd(48, "=")];
  for (const m of msgs) {
    if (!m.content && !m.meta.images?.length) continue;
    lines.push("", `${speakerName(m, userName)} · ${new Date(m.createdAt).toLocaleTimeString()}`);
    if (m.content) lines.push(m.content);
    for (const img of m.meta.images ?? []) lines.push(`[image] ${img.startsWith("/") ? location.origin + img : img}`);
    for (const s of m.meta.sources ?? []) lines.push(`[source] ${s.title} — ${s.url}`);
  }
  return lines.join("\n");
}

export function exportTxt(title: string, msgs: ChatMessage[], userName: string) {
  downloadBlob(`${title.replace(/[^\w-]+/g, "_").slice(0, 40) || "chat"}.txt`, new Blob([transcript(title, msgs, userName)], { type: "text/plain" }));
}

export async function exportPdf(title: string, msgs: ChatMessage[], userName: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 44;
  let y = margin;
  doc.setFillColor(76, 29, 149);
  doc.rect(0, 0, W, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Oggling AI", margin, 32);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(title.slice(0, 80), margin, 52);
  y = 100;
  const ascii = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, "");
  for (const m of msgs) {
    if (!m.content) continue;
    const name = speakerName(m, userName);
    if (y > H - 80) {
      doc.addPage();
      y = margin;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    if (m.role === "user") doc.setTextColor(192, 38, 211);
    else doc.setTextColor(109, 40, 217);
    doc.text(ascii(name), margin, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(30, 20, 50);
    const lines = doc.splitTextToSize(ascii(m.content), W - margin * 2) as string[];
    for (const line of lines) {
      if (y > H - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += 14;
    }
    y += 12;
  }
  doc.save(`${title.replace(/[^\w-]+/g, "_").slice(0, 40) || "chat"}.pdf`);
}

export interface CodeBlockInfo {
  lang: string;
  code: string;
}

export function extractCodeBlocks(md: string): CodeBlockInfo[] {
  const out: CodeBlockInfo[] = [];
  const re = /```([\w#+.-]*)[^\n]*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push({ lang: (m[1] || "text").toLowerCase(), code: m[2] });
  return out;
}

export const RUNNABLE = new Set(["html", "htm", "css", "js", "javascript", "jsx", "python", "py", "svg"]);

/** combine html + css + js blocks of one message into a runnable page */
export function buildWebDoc(blocks: CodeBlockInfo[], focus?: CodeBlockInfo): string {
  const html = blocks.filter((b) => ["html", "htm", "svg"].includes(b.lang)).map((b) => b.code);
  const css = blocks.filter((b) => b.lang === "css").map((b) => b.code).join("\n");
  const js = blocks.filter((b) => ["js", "javascript", "jsx"].includes(b.lang)).map((b) => b.code).join("\n;\n");
  const consoleHook = `<script>(function(){var box;function out(c,a){if(!box){box=document.createElement('pre');box.id='__og_console';box.style.cssText='position:fixed;left:0;right:0;bottom:0;max-height:40%;overflow:auto;margin:0;padding:8px 10px;font:12px/1.5 ui-monospace,monospace;background:rgba(10,6,20,.92);color:#e9d5ff;border-top:1px solid #7c3aed;z-index:2147483647';document.body.appendChild(box);}var l=document.createElement('div');l.style.color=c;l.textContent=Array.prototype.map.call(a,function(x){try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ');box.appendChild(l);}var L=console.log,E=console.error,W=console.warn;console.log=function(){out('#e9d5ff',arguments);L.apply(console,arguments)};console.warn=function(){out('#fde68a',arguments);W.apply(console,arguments)};console.error=function(){out('#fda4af',arguments);E.apply(console,arguments)};window.onerror=function(m){out('#fda4af',['Error: '+m]);};})();</script>`;
  let page = html.join("\n");
  const onlyScript = !page && focus && ["js", "javascript", "jsx"].includes(focus.lang);
  if (!page) page = onlyScript ? "<!doctype html><html><head></head><body></body></html>" : "<!doctype html><html><head></head><body></body></html>";
  if (!/<html[\s>]/i.test(page)) page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${page}</body></html>`;
  const headInject = `${consoleHook}${css ? `<style>${css}</style>` : ""}`;
  page = /<\/head>/i.test(page) ? page.replace(/<\/head>/i, `${headInject}</head>`) : headInject + page;
  if (js) {
    const script = `<script>${js.replace(/<\/script>/gi, "<\\/script>")}</script>`;
    page = /<\/body>/i.test(page) ? page.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${script}</body>`) : page + script;
  }
  return page;
}

export function pythonDoc(code: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#0b0614;color:#ede9fe;font:13px/1.55 ui-monospace,Menlo,monospace}#o{white-space:pre-wrap;padding:12px}.e{color:#fda4af}.d{color:#a78bfa}</style></head><body><div id="o"><span class="d">Loading Python (Pyodide)...</span>\n</div><script src="https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js"></script><script>(async function(){var o=document.getElementById('o');function p(t,c){var s=document.createElement('span');if(c)s.className=c;s.textContent=t+'\\n';o.appendChild(s);}try{var py=await loadPyodide();o.innerHTML='';py.setStdout({batched:function(s){p(s)}});py.setStderr({batched:function(s){p(s,'e')}});var src=${JSON.stringify(code)};try{await py.loadPackagesFromImports(src);}catch(e){}var r=await py.runPythonAsync(src);if(r!==undefined&&r!==null)p(String(r),'d');p('\\n[finished]','d');}catch(e){p(String(e),'e');}})();</script></body></html>`;
}
