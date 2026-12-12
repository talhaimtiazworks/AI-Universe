import { MODELS, MODEL_MAP, type Provider } from "@/lib/models";

export interface ApiMessage {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
}

interface Route {
  provider: Provider;
  model: string;
  key?: string;
  url: string;
  vision: boolean;
  label: string;
}

const URLS: Record<Provider, string> = {
  deepseek: "https://api.deepseek.com/chat/completions",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  moonshot: "https://api.moonshot.ai/v1/chat/completions",
  aiml: "https://api.aimlapi.com/v1/chat/completions",
  custom: process.env.LISS_BASE_URL ? `${process.env.LISS_BASE_URL.replace(/\/$/, "")}/chat/completions` : "",
  pollinations: "https://text.pollinations.ai/openai",
};

const VISION_OWN = new Set<Provider>(["gemini", "moonshot", "aiml"]);

const g = globalThis as typeof globalThis & { __ogBreaker?: Map<string, number> };
const breaker: Map<string, number> = g.__ogBreaker ?? (g.__ogBreaker = new Map());
const rk = (r: Route) => `${r.provider}:${r.model}:${(r.key ?? "").slice(-6)}`;
const isTripped = (r: Route) => (breaker.get(rk(r)) ?? 0) > Date.now();
const trip = (r: Route, ms: number) => breaker.set(rk(r), Date.now() + ms);

function poolRoutes(): Route[] {
  const gem = process.env.KEY_JARVIS;
  const groq = process.env.KEY_SPARCO;
  const list: Route[] = [];
  if (groq) list.push({ provider: "groq", model: "openai/gpt-oss-120b", key: groq, url: URLS.groq, vision: false, label: "GPT-OSS 120B" });
  if (gem) list.push({ provider: "gemini", model: "gemini-3.1-flash-lite", key: gem, url: URLS.gemini, vision: true, label: "Gemini Flash Lite" });
  if (groq) list.push({ provider: "groq", model: "qwen/qwen3.8-27b", key: groq, url: URLS.groq, vision: true, label: "Qwen 3.8" });
  list.push({ provider: "pollinations", model: "openai", url: URLS.pollinations, vision: false, label: "Pollinations" });
  if (groq) list.push({ provider: "groq", model: "openai/gpt-oss-20b", key: groq, url: URLS.groq, vision: false, label: "GPT-OSS 20B" });
  if (gem) list.push({ provider: "gemini", model: "gemini-3.5-flash", key: gem, url: URLS.gemini, vision: true, label: "Gemini 3.5 Flash" });
  return list;
}

function routesFor(modelId: string | undefined, needVision: boolean): Route[] {
  const def = modelId ? MODEL_MAP[modelId] : undefined;
  const routes: Route[] = [];
  if (def) {
    const key = process.env[def.envKey];
    const url = URLS[def.provider];
    if (key && url) {
      routes.push({ provider: def.provider, model: def.model, key, url, vision: VISION_OWN.has(def.provider), label: `${def.name} core` });
      if (def.provider === "gemini") {
        routes.push({ provider: "gemini", model: "gemini-3.1-flash-lite", key, url, vision: true, label: "Gemini Flash Lite" });
      }
    }
  }
  const pool = poolRoutes();
  const idx = def ? Math.max(0, MODELS.findIndex((m) => m.id === def.id)) : 0;
  const rotated = pool.length ? [...pool.slice(idx % pool.length), ...pool.slice(0, idx % pool.length)] : [];
  for (const r of rotated) if (!routes.some((x) => rk(x) === rk(r))) routes.push(r);
  if (needVision) routes.sort((a, b) => Number(b.vision) - Number(a.vision));
  const healthy = routes.filter((r) => !isTripped(r));
  return healthy.length ? healthy : routes.slice(-2);
}

function toWire(messages: ApiMessage[], vision: boolean) {
  return messages.map((m) => {
    if (vision && m.images?.length) {
      return {
        role: m.role,
        content: [
          { type: "text", text: m.content || "(see attached media)" },
          ...m.images.slice(0, 6).map((url) => ({ type: "image_url", image_url: { url } })),
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
}

function bodyFor(r: Route, messages: ApiMessage[], maxTokens: number, temperature: number, stream: boolean, json?: boolean) {
  const body: Record<string, unknown> = {
    model: r.model,
    messages: toWire(messages, r.vision),
    stream,
    temperature,
    max_tokens: maxTokens,
  };
  if (r.provider === "groq" && r.model.startsWith("openai/")) {
    body.reasoning_effort = "low";
    body.include_reasoning = false;
    body.max_tokens = maxTokens + 600;
  }
  if (json && r.provider !== "pollinations") body.response_format = { type: "json_object" };
  return body;
}

function headersFor(r: Route): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (r.key) h.Authorization = `Bearer ${r.key}`;
  return h;
}

function penalize(r: Route, status: number) {
  if (status === 401 || status === 402 || status === 403) trip(r, 10 * 60_000);
  else if (status === 404 || status === 400) trip(r, 15 * 60_000);
  else if (status === 429) trip(r, 60_000);
  else trip(r, 20_000);
}

/** removes <think>…</think> blocks, holding back partial tags */
function visibleText(full: string): string {
  let v = full.replace(/<think>[\s\S]*?(<\/think>|$)/g, "");
  const partial = /<(t(h(i(n(k)?)?)?)?)?$/.exec(v);
  if (partial) v = v.slice(0, partial.index);
  return v.replace(/^\s+/, "");
}

export interface StreamOptions {
  modelId?: string;
  messages: ApiMessage[];
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export const ROUTE_MARK = "\u0000ROUTE:";

export function streamCompletion(opts: StreamOptions): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const needVision = opts.messages.some((m) => m.images?.length);
  const routes = routesFor(opts.modelId, needVision);
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let delivered = false;
      for (const r of routes) {
        if (opts.signal?.aborted) break;
        const ctrl = new AbortController();
        const onAbort = () => ctrl.abort();
        opts.signal?.addEventListener("abort", onAbort);
        let stalled = false;
        const timer = setTimeout(() => ctrl.abort(), 120_000);
        // a model that hasn't produced its first word in 14s is treated as frozen → next engine
        let firstByte: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
          stalled = true;
          ctrl.abort();
        }, 14_000);
        let full = "";
        let sent = 0;
        try {
          const res = await fetch(r.url, {
            method: "POST",
            headers: headersFor(r),
            body: JSON.stringify(bodyFor(r, opts.messages, opts.maxTokens ?? 1200, opts.temperature ?? 0.9, true)),
            signal: ctrl.signal,
          });
          if (!res.ok || !res.body) {
            penalize(r, res.status);
            continue;
          }
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = "";
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let nl: number;
            while ((nl = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (!line.startsWith("data:")) continue;
              const data = line.slice(5).trim();
              if (!data || data === "[DONE]") continue;
              try {
                const j = JSON.parse(data);
                const delta = j?.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta) {
                  full += delta;
                  if (firstByte) {
                    clearTimeout(firstByte);
                    firstByte = undefined;
                  }
                  const vis = visibleText(full);
                  if (vis.length > sent) {
                    controller.enqueue(enc.encode(vis.slice(sent)));
                    sent = vis.length;
                  }
                }
              } catch {
                /* ignore keep-alives */
              }
            }
          }
          const finalVis = visibleText(full.replace(/<think>[\s\S]*$/, "")).trimEnd();
          if (finalVis.length > sent) controller.enqueue(enc.encode(finalVis.slice(sent)));
          if (finalVis.trim().length > 0) {
            controller.enqueue(enc.encode(`${ROUTE_MARK}${r.label}`));
            delivered = true;
            break;
          }
          trip(r, 15_000);
          if (sent > 0) break;
        } catch {
          if (opts.signal?.aborted) break;
          trip(r, stalled ? 5 * 60_000 : 20_000);
          if (sent > 0) {
            delivered = true;
            break;
          }
        } finally {
          clearTimeout(timer);
          if (firstByte) clearTimeout(firstByte);
          opts.signal?.removeEventListener("abort", onAbort);
        }
      }
      if (!delivered && !opts.signal?.aborted) {
        controller.enqueue(enc.encode("Oops, my brain lagged for a second. Every engine is busy right now — try again in a moment."));
      }
      controller.close();
    },
  });
}

export async function completeText(opts: {
  messages: ApiMessage[];
  modelId?: string;
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  visionOnly?: boolean;
}): Promise<string> {
  const needVision = opts.messages.some((m) => m.images?.length);
  let routes = routesFor(opts.modelId, needVision);
  if (opts.visionOnly) routes = routes.filter((r) => r.vision);
  for (const r of routes) {
    try {
      const res = await fetch(r.url, {
        method: "POST",
        headers: headersFor(r),
        body: JSON.stringify(bodyFor(r, opts.messages, opts.maxTokens ?? 600, opts.temperature ?? 0.4, false, opts.json)),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        penalize(r, res.status);
        continue;
      }
      const j = await res.json();
      const text: string = j?.choices?.[0]?.message?.content ?? "";
      const clean = visibleText(text.replace(/<think>[\s\S]*?<\/think>/g, "")).trim();
      if (clean) return clean;
    } catch {
      trip(r, 20_000);
    }
  }
  return "";
}

export function extractJson<T>(text: string, fallback: T): T {
  try {
    const m = text.match(/[\[{][\s\S]*[\]}]/);
    return m ? (JSON.parse(m[0]) as T) : fallback;
  } catch {
    return fallback;
  }
}
