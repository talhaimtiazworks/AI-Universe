"use client";

import type { Mood, VideoStyle } from "./models";

export type Transition = "fade" | "wipe" | "zoom" | "glitch" | "slide" | "flash";

/** one creator AI's own storyboard */
export interface Board {
  title: string;
  logline: string;
  image: string;
  queries: string[];
  scenes: string[];
  mood: Mood | string;
  palette: string[];
  transition: Transition | string;
}

export interface EditPlan {
  filter?: string;
  speed?: number;
  caption?: string;
  trimStart?: number;
  trimEnd?: number | null;
  zoom?: number;
  fx?: number;
  fy?: number;
  title?: string;
  summary?: string;
}

interface Motion {
  s: number;
  x: number;
  y: number;
  rot?: number;
}

const FPS = 30;
const OUTRO = 1.8;
const DEFAULT_STYLE: VideoStyle = { name: "Classic", filter: "none", motion: "zoom-in" };
const FONT = "Inter, 'Segoe UI', system-ui, sans-serif";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

const USER_FILTERS: Record<string, string> = {
  none: "",
  grayscale: "grayscale(1)",
  sepia: "sepia(0.9)",
  vivid: "saturate(1.8) contrast(1.15)",
  invert: "invert(1)",
  blur: "blur(3px)",
  cool: "saturate(1.15) hue-rotate(-18deg) brightness(1.05)",
  warm: "sepia(0.35) saturate(1.4) brightness(1.04)",
  dream: "blur(1px) saturate(1.5) brightness(1.12)",
};

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexA(hex: string, a: number) {
  const h = (hex || "#a855f7").replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const n = parseInt(full, 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed"));
    img.src = src;
  });
}

let logoP: Promise<HTMLImageElement | null> | null = null;
function getLogo() {
  if (!logoP) logoP = loadImage("/icon.svg").catch(() => null);
  return logoP;
}

function mkCanvas(W: number, H: number) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  return { canvas, ctx };
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = 800, family = FONT) {
  let s = Math.round(size);
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 12 && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

/* ---------------- watermark: Oggling AI ---------------- */
function drawWatermark(ctx: CanvasRenderingContext2D, W: number, H: number, logo: HTMLImageElement | null, letterbox?: boolean) {
  const s = Math.max(13, Math.round(Math.min(W, H) / 30));
  const pad = s * 0.6;
  ctx.save();
  ctx.font = `800 ${s}px ${FONT}`;
  const text = "Oggling AI";
  const tw = ctx.measureText(text).width;
  const iw = logo ? s * 1.45 : 0;
  const w = tw + iw + pad * (logo ? 2.7 : 2);
  const h = s * 2.05;
  const x = W - w - s * 0.9;
  const y = s * 0.9 + (letterbox ? H * 0.1 : 0);
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = "rgba(10,4,24,0.52)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(196,167,255,0.45)";
  ctx.lineWidth = Math.max(1, s / 12);
  ctx.stroke();
  if (logo) ctx.drawImage(logo, x + pad, y + (h - iw) / 2, iw, iw);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + pad + (logo ? iw + pad * 0.7 : 0), y + h / 2 + 1);
  ctx.restore();
}

/** stamps the Oggling AI watermark onto an image for download */
export async function stampImage(src: string): Promise<Blob> {
  const [img, logo] = await Promise.all([loadImage(src), getLogo()]);
  const { canvas, ctx } = mkCanvas(img.naturalWidth || 1024, img.naturalHeight || 1024);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  drawWatermark(ctx, canvas.width, canvas.height, logo);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/jpeg", 0.92));
}

/* ---------------- look & feel layers ---------------- */
let noiseCanvas: HTMLCanvasElement | null = null;
function noise(): HTMLCanvasElement {
  if (noiseCanvas) return noiseCanvas;
  const { canvas, ctx } = mkCanvas(192, 192);
  const img = ctx.createImageData(192, 192);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseCanvas = canvas;
  return canvas;
}

function overlays(ctx: CanvasRenderingContext2D, W: number, H: number, style: VideoStyle, t: number) {
  if (style.mirror) {
    ctx.save();
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(ctx.canvas, 0, 0, W / 2, H, 0, 0, W / 2, H);
    ctx.restore();
  }
  if (style.tint) {
    ctx.save();
    ctx.globalAlpha = style.tintAlpha ?? 0.25;
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = style.tint;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (style.scanlines) {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
  }
  if (style.grain) {
    const pat = ctx.createPattern(noise(), "repeat");
    if (pat) {
      const ox = (Math.sin(t * 91) * 0.5 + 0.5) * 192;
      const oy = (Math.cos(t * 77) * 0.5 + 0.5) * 192;
      ctx.save();
      ctx.globalAlpha = style.grain * 0.45;
      ctx.globalCompositeOperation = "overlay";
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat;
      ctx.fillRect(ox, oy, W, H);
      ctx.restore();
    }
  }
  if (style.glitch && Math.sin(t * 13.7) > 0.82) {
    const y = ((Math.sin(t * 57) + 1) / 2) * H;
    const h = H * (0.03 + 0.08 * ((Math.cos(t * 31) + 1) / 2));
    const dx = Math.sin(t * 43) * W * 0.06;
    ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = Math.sin(t * 7) > 0 ? "rgba(255,0,140,0.18)" : "rgba(0,229,255,0.18)";
    ctx.fillRect(0, y, W, h);
    ctx.restore();
  }
  if (style.vignette) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${style.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  if (style.letterbox) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H * 0.1);
    ctx.fillRect(0, H - H * 0.1, W, H * 0.1);
  }
}

interface Part {
  x: number;
  y: number;
  r: number;
  s: number;
  a: number;
  c: number;
}
function makeParts(seed: string, n = 70): Part[] {
  const r = rng(`${seed}:parts`);
  return Array.from({ length: n }, () => ({ x: r(), y: r(), r: r(), s: 0.3 + r() * 0.7, a: r() * Math.PI * 2, c: Math.floor(r() * 3) }));
}

function drawParticles(ctx: CanvasRenderingContext2D, W: number, H: number, type: VideoStyle["particles"], parts: Part[], t: number, pal: string[]) {
  if (!type || type === "none") return;
  ctx.save();
  ctx.globalCompositeOperation = type === "confetti" ? "source-over" : "lighter";
  for (const p of parts) {
    const col = pal[p.c % 2] ?? "#ffffff";
    const wrap = (v: number) => ((v % 1) + 1) % 1;
    switch (type) {
      case "embers": {
        const y = wrap(p.y - t * p.s * 0.12);
        ctx.globalAlpha = 0.25 + 0.5 * p.r;
        ctx.fillStyle = p.c === 0 ? "#fbbf24" : col;
        ctx.beginPath();
        ctx.arc((p.x + Math.sin(t * 1.3 + p.a) * 0.01) * W, y * H, 1 + p.r * 2.5, 0, 7);
        ctx.fill();
        break;
      }
      case "bokeh": {
        ctx.globalAlpha = 0.05 + 0.11 * p.r;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(wrap(p.x + t * p.s * 0.012) * W, (p.y + Math.sin(t * 0.5 + p.a) * 0.02) * H, 12 + p.r * 46, 0, 7);
        ctx.fill();
        break;
      }
      case "streaks": {
        const x = (((p.x + t * p.s * 0.55) % 1.3) + 1.3) % 1.3 - 0.15;
        const len = 60 + p.r * 180;
        ctx.globalAlpha = 0.12 + 0.3 * p.r;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1 + p.r * 2;
        ctx.beginPath();
        ctx.moveTo(x * W, p.y * H);
        ctx.lineTo(x * W - len, p.y * H);
        ctx.stroke();
        break;
      }
      case "dust": {
        ctx.globalAlpha = 0.18 + 0.25 * p.r;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(wrap(p.x + t * 0.008 * p.s) * W, wrap(p.y + Math.sin(t * 0.4 + p.a) * 0.01 - t * 0.004) * H, 0.6 + p.r * 1.4, 0, 7);
        ctx.fill();
        break;
      }
      case "confetti": {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = [pal[0], pal[1], "#ffffff"][p.c] ?? "#fff";
        ctx.save();
        ctx.translate(p.x * W + Math.sin(t * 2 + p.a) * 12, wrap(p.y + t * p.s * 0.15) * H);
        ctx.rotate(t * 3 * p.s + p.a);
        ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
        break;
      }
      case "stars": {
        ctx.globalAlpha = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3 * p.s + p.a));
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x * W, p.y * H, 0.6 + p.r * 1.6, 0, 7);
        ctx.fill();
        break;
      }
    }
  }
  ctx.restore();
}

function drawProcedural(ctx: CanvasRenderingContext2D, W: number, H: number, pal: string[], t: number, seedN: number) {
  ctx.fillStyle = pal[2] ?? "#0b0614";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const cx = W * (0.5 + 0.35 * Math.sin(t * (0.25 + k * 0.1) + k * 2.1 + seedN));
    const cy = H * (0.5 + 0.3 * Math.cos(t * (0.2 + k * 0.08) + k * 1.3 + seedN));
    const rad = Math.max(W, H) * (0.42 + 0.1 * k);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, hexA(pal[k % 2] ?? "#a855f7", 0.5));
    g.addColorStop(1, hexA(pal[k % 2] ?? "#a855f7", 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const ph = (t * 0.15 + k / 4 + seedN) % 1;
    ctx.globalAlpha = 1 - ph;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, ph * Math.max(W, H) * 0.7, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- camera ---------------- */
const SHOTS = ["wide", "push-in", "pan-left", "close", "tilt-up", "pan-right", "pull-out", "orbit", "tilt-down"] as const;
type Shot = (typeof SHOTS)[number];

function shotMotion(shot: Shot, p: number, fx: number, fy: number): Motion {
  switch (shot) {
    case "push-in": {
      const s = 1 + 0.28 * p;
      return { s, x: (0.5 - fx) * (s - 1), y: (0.5 - fy) * (s - 1) };
    }
    case "pull-out":
      return { s: 1.3 - 0.27 * p, x: 0, y: 0 };
    case "pan-left":
      return { s: 1.22, x: 0.09 - 0.18 * p, y: 0 };
    case "pan-right":
      return { s: 1.22, x: -0.09 + 0.18 * p, y: 0 };
    case "tilt-up":
      return { s: 1.22, x: 0, y: 0.08 - 0.16 * p };
    case "tilt-down":
      return { s: 1.22, x: 0, y: -0.08 + 0.16 * p };
    case "close": {
      const s = 1.5 + 0.08 * p;
      return { s, x: (0.5 - fx) * (s - 1), y: (0.5 - fy) * (s - 1) };
    }
    case "orbit":
      return { s: 1.2, x: Math.sin(p * Math.PI) * 0.05, y: Math.cos(p * Math.PI) * 0.03, rot: (p - 0.5) * 0.03 };
    default:
      return { s: 1.03 + 0.09 * p, x: 0, y: 0 };
  }
}

function gentle(motion: VideoStyle["motion"], p: number, t: number): Motion {
  switch (motion) {
    case "zoom-out":
      return { s: 1.08 - 0.06 * p, x: 0, y: 0 };
    case "pan":
      return { s: 1.08, x: -0.03 + 0.06 * p, y: 0 };
    case "shake":
      return { s: 1.05, x: Math.sin(t * 47) * 0.005, y: Math.cos(t * 39) * 0.005 };
    case "drift":
      return { s: 1.04 + 0.03 * p, x: 0.015 * p, y: -0.01 * p };
    case "none":
      return { s: 1, x: 0, y: 0 };
    default:
      return { s: 1.02 + 0.06 * p, x: 0, y: 0 };
  }
}

function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, W: number, H: number, mo: Motion) {
  const scale = Math.max(W / sw, H / sh) * mo.s;
  const w = sw * scale;
  const h = sh * scale;
  ctx.save();
  if (mo.rot) {
    ctx.translate(W / 2, H / 2);
    ctx.rotate(mo.rot);
    ctx.translate(-W / 2, -H / 2);
  }
  ctx.drawImage(src, (W - w) / 2 + mo.x * W, (H - h) / 2 + mo.y * H, w, h);
  ctx.restore();
}

/* ---------------- text ---------------- */
function drawCaption(ctx: CanvasRenderingContext2D, W: number, H: number, text: string, style: VideoStyle, p: number, alpha: number) {
  if (!text || alpha <= 0) return;
  const size = Math.round(H / 15);
  const y = style.letterbox ? H - H * 0.05 : H - H * 0.11;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  switch (style.caption) {
    case "neon":
      fitFont(ctx, text, W * 0.86, size, 800);
      ctx.shadowColor = "#e021ff";
      ctx.shadowBlur = 24;
      ctx.fillStyle = "#fdf4ff";
      ctx.fillText(text, W / 2, y);
      ctx.shadowColor = "#00e5ff";
      ctx.shadowBlur = 10;
      ctx.fillText(text, W / 2, y);
      break;
    case "typewriter": {
      const n = Math.max(1, Math.floor(text.length * clamp(p * 2.2, 0, 1)));
      fitFont(ctx, text, W * 0.86, size, 600, "ui-monospace, Menlo, monospace");
      ctx.fillStyle = "#fefce8";
      ctx.shadowColor = "rgba(0,0,0,.85)";
      ctx.shadowBlur = 6;
      ctx.fillText(text.slice(0, n) + (n < text.length ? "\u258C" : ""), W / 2, y);
      break;
    }
    case "subtitle": {
      const s = fitFont(ctx, text, W * 0.8, size * 0.8, 600);
      const w = ctx.measureText(text).width + s;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.beginPath();
      ctx.roundRect(W / 2 - w / 2, y - s * 0.75, w, s * 1.5, s * 0.35);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(text, W / 2, y);
      break;
    }
    default: {
      const up = text.toUpperCase();
      const s = fitFont(ctx, up, W * 0.86, size, 900);
      ctx.lineWidth = s / 7;
      ctx.strokeStyle = "rgba(0,0,0,.8)";
      ctx.strokeText(up, W / 2, y);
      ctx.fillStyle = "#fff";
      ctx.fillText(up, W / 2, y);
    }
  }
  ctx.restore();
}

function drawBigText(ctx: CanvasRenderingContext2D, W: number, H: number, text: string, p: number, alpha: number, glow: string) {
  if (!text || alpha <= 0) return;
  const e = ease(clamp(p * 3, 0, 1));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitFont(ctx, text.toUpperCase(), W * 0.82, H / 9, 900);
  ctx.translate(W / 2, H / 2);
  ctx.scale(1.2 - 0.2 * e, 1.2 - 0.2 * e);
  ctx.shadowColor = glow;
  ctx.shadowBlur = 34;
  ctx.fillStyle = "#fff";
  ctx.fillText(text.toUpperCase(), 0, 0);
  ctx.restore();
}

function drawIntro(c: CanvasRenderingContext2D, W: number, H: number, pal: string[], t: number, p: number, title: string, maker: string, styleName: string, seedN: number) {
  drawProcedural(c, W, H, pal, t, seedN);
  c.save();
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#fff";
  c.globalAlpha = clamp(p * 4, 0, 1) * 0.8;
  c.font = `700 ${Math.round(H / 40)}px ${FONT}`;
  c.fillText("O G G L I N G   A I   P R E S E N T S", W / 2, H * 0.33);
  const e = ease(clamp(p * 2.2, 0, 1));
  const up = title.toUpperCase();
  fitFont(c, up, W * 0.84, H / 9.5, 900);
  c.globalAlpha = e;
  c.save();
  c.translate(W / 2, H * 0.47);
  c.scale(1.15 - 0.15 * e, 1.15 - 0.15 * e);
  c.shadowColor = pal[0] ?? "#a855f7";
  c.shadowBlur = 30;
  c.fillText(up, 0, 0);
  c.restore();
  c.globalAlpha = clamp((p - 0.3) * 3, 0, 1) * 0.92;
  c.font = `500 ${Math.round(H / 30)}px ${FONT}`;
  c.fillText(`a ${maker} film · ${styleName}`, W / 2, H * 0.6);
  c.restore();
}

function drawOutro(c: CanvasRenderingContext2D, W: number, H: number, pal: string[], t: number, p: number, logo: HTMLImageElement | null, maker: string, styleName: string, seedN: number) {
  drawProcedural(c, W, H, pal, t, seedN);
  c.fillStyle = "rgba(7,4,15,0.6)";
  c.fillRect(0, 0, W, H);
  const e = ease(clamp(p * 2.5, 0, 1));
  const ls = H * 0.22 * (0.75 + 0.25 * e);
  c.save();
  c.globalAlpha = e;
  if (logo) c.drawImage(logo, W / 2 - ls / 2, H * 0.37 - ls / 2, ls, ls);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#fff";
  c.shadowColor = pal[0] ?? "#a855f7";
  c.shadowBlur = 24;
  c.font = `900 ${Math.round(H / 12)}px ${FONT}`;
  c.fillText("Oggling AI", W / 2, H * 0.6);
  c.shadowBlur = 0;
  c.globalAlpha = e * 0.85;
  c.font = `500 ${Math.round(H / 30)}px ${FONT}`;
  c.fillText(`Made by ${maker} · ${styleName}`, W / 2, H * 0.69);
  c.restore();
}

function composite(ctx: CanvasRenderingContext2D, A: HTMLCanvasElement, B: HTMLCanvasElement, q: number, trans: string, W: number, H: number, t: number) {
  ctx.save();
  switch (trans) {
    case "wipe": {
      const x = W * ease(q);
      ctx.drawImage(A, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x, H);
      ctx.clip();
      ctx.drawImage(B, 0, 0);
      ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(x - 2, 0, 4, H);
      break;
    }
    case "zoom": {
      const s1 = 1 + q * 0.3;
      const s2 = 1.25 - 0.25 * q;
      ctx.globalAlpha = 1 - q;
      ctx.drawImage(A, (W - W * s1) / 2, (H - H * s1) / 2, W * s1, H * s1);
      ctx.globalAlpha = q;
      ctx.drawImage(B, (W - W * s2) / 2, (H - H * s2) / 2, W * s2, H * s2);
      break;
    }
    case "slide": {
      const e = ease(q);
      ctx.drawImage(A, -e * W, 0);
      ctx.drawImage(B, (1 - e) * W, 0);
      break;
    }
    case "flash":
      ctx.drawImage(q < 0.5 ? A : B, 0, 0);
      ctx.globalAlpha = 1 - Math.abs(q - 0.5) * 2;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, W, H);
      break;
    case "glitch": {
      ctx.drawImage(q < 0.5 ? A : B, 0, 0);
      const other = q < 0.5 ? B : A;
      for (let i = 0; i < 6; i++) {
        const y = ((Math.sin(t * 91 + i * 13) + 1) / 2) * H;
        const h = H * (0.03 + 0.05 * ((Math.cos(t * 57 + i) + 1) / 2));
        ctx.drawImage(other, 0, y, W, h, Math.sin(t * 73 + i * 7) * W * 0.06, y, W, h);
      }
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.18 * (1 - Math.abs(q - 0.5) * 2);
      ctx.fillStyle = "#ff2bd6";
      ctx.fillRect(0, 0, W, H);
      break;
    }
    default:
      ctx.drawImage(A, 0, 0);
      ctx.globalAlpha = q;
      ctx.drawImage(B, 0, 0);
  }
  ctx.restore();
}

/* ---------------- procedural soundtrack (different for every AI) ---------------- */
const MOOD_SYNTH: Record<string, { bpm: number; minor: boolean; wave: OscillatorType; drums: boolean; arp: boolean; cut: number }> = {
  epic: { bpm: 84, minor: true, wave: "sawtooth", drums: true, arp: false, cut: 1400 },
  chill: { bpm: 78, minor: false, wave: "triangle", drums: false, arp: true, cut: 1800 },
  happy: { bpm: 112, minor: false, wave: "square", drums: true, arp: true, cut: 2400 },
  dark: { bpm: 72, minor: true, wave: "sawtooth", drums: false, arp: false, cut: 900 },
  dreamy: { bpm: 70, minor: false, wave: "sine", drums: false, arp: true, cut: 2200 },
  hype: { bpm: 126, minor: true, wave: "sawtooth", drums: true, arp: true, cut: 2400 },
  retro: { bpm: 100, minor: true, wave: "square", drums: true, arp: true, cut: 2000 },
};

async function makeMusic(seed: string, mood: string, duration: number): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === "undefined") return null;
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * duration), sr);
  const r = rng(`${seed}:music`);
  const P = MOOD_SYNTH[mood] ?? MOOD_SYNTH.epic;
  const bpm = P.bpm + Math.floor(r() * 10) - 5;
  const root = 110 * Math.pow(2, Math.floor(r() * 9) / 12);
  const scale = P.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const progs = P.minor ? [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4], [0, 5, 3, 4]] : [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [5, 3, 0, 4]];
  const prog = progs[Math.floor(r() * progs.length)];
  const beat = 60 / bpm;
  const bar = beat * 4;
  const freq = (deg: number, oct = 0) => root * Math.pow(2, (scale[((deg % 7) + 7) % 7] + 12 * (oct + Math.floor(deg / 7))) / 12);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, 0);
  master.gain.exponentialRampToValueAtTime(0.5, 0.6);
  master.gain.setValueAtTime(0.5, Math.max(0.7, duration - 1.5));
  master.gain.linearRampToValueAtTime(0.0001, duration);
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = P.cut;
  lp.connect(master);

  for (let t0 = 0, i = 0; t0 < duration; t0 += bar, i++) {
    const deg = prog[i % prog.length];
    for (const d of [deg, deg + 2, deg + 4]) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = P.wave;
        o.frequency.value = freq(d, 1);
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(P.wave === "square" ? 0.022 : 0.04, t0 + Math.min(0.4, bar * 0.2));
        g.gain.setValueAtTime(P.wave === "square" ? 0.022 : 0.04, t0 + bar * 0.85);
        g.gain.linearRampToValueAtTime(0, t0 + bar + 0.05);
        o.connect(g);
        g.connect(lp);
        o.start(t0);
        o.stop(t0 + bar + 0.1);
      }
    }
    const b = ctx.createOscillator();
    b.type = "triangle";
    b.frequency.value = freq(deg, -1);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t0);
    bg.gain.linearRampToValueAtTime(0.2, t0 + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.01, t0 + bar * 0.95);
    b.connect(bg);
    bg.connect(master);
    b.start(t0);
    b.stop(t0 + bar);
    if (P.arp) {
      for (let k = 0; k < 8; k++) {
        const tt = t0 + (k * beat) / 2;
        if (tt >= duration) break;
        const ao = ctx.createOscillator();
        ao.type = P.wave === "square" ? "square" : "triangle";
        ao.frequency.value = freq(deg + [0, 2, 4, 7][k % 4], 2);
        const ag = ctx.createGain();
        ag.gain.setValueAtTime(P.wave === "square" ? 0.018 : 0.03, tt);
        ag.gain.exponentialRampToValueAtTime(0.001, tt + beat * 0.45);
        ao.connect(ag);
        ag.connect(lp);
        ao.start(tt);
        ao.stop(tt + beat / 2);
      }
    }
  }

  if (P.drums) {
    const nb = ctx.createBuffer(1, sr, sr);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const hit = (tt: number, type: "kick" | "snare" | "hat") => {
      if (type === "kick") {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(150, tt);
        o.frequency.exponentialRampToValueAtTime(45, tt + 0.12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.55, tt);
        g.gain.exponentialRampToValueAtTime(0.001, tt + 0.25);
        o.connect(g);
        g.connect(master);
        o.start(tt);
        o.stop(tt + 0.26);
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = nb;
      const f = ctx.createBiquadFilter();
      f.type = type === "hat" ? "highpass" : "bandpass";
      f.frequency.value = type === "hat" ? 7000 : 1800;
      const g = ctx.createGain();
      const len = type === "hat" ? 0.05 : 0.18;
      g.gain.setValueAtTime(type === "hat" ? 0.07 : 0.22, tt);
      g.gain.exponentialRampToValueAtTime(0.001, tt + len);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(tt);
      src.stop(tt + len + 0.02);
    };
    const start = bar;
    for (let tt = start, k = 0; tt < duration - 0.3; tt += beat / 2, k++) {
      if (k % 2 === 0 && (k % 8 === 0 || k % 8 === 4 || mood === "hype")) hit(tt, "kick");
      if (k % 8 === 2 || k % 8 === 6) hit(tt, "snare");
      hit(tt, "hat");
    }
  }
  return ctx.startRendering();
}

/* ---------------- encoders ---------------- */
interface Sink {
  fast: boolean;
  add: (t: number) => Promise<void>;
  finish: () => Promise<{ blob: Blob; ext: string }>;
  cancel: () => void;
}

function pickMime(): string {
  for (const m of ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "video/webm";
}

/** WebCodecs (mediabunny) → MP4/WebM with music, faster than real time. Falls back to MediaRecorder. */
async function openSink(canvas: HTMLCanvasElement, W: number, H: number, audio: AudioBuffer | null, realtimeOnly = false): Promise<Sink> {
  if (!realtimeOnly && typeof VideoEncoder !== "undefined") {
    try {
      const mb = await import("mediabunny");
      for (const fmt of [new mb.Mp4OutputFormat(), new mb.WebMOutputFormat()]) {
        const vc = await mb.getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs(), { width: W, height: H });
        if (!vc) continue;
        const ac = audio ? await mb.getFirstEncodableAudioCodec(fmt.getSupportedAudioCodecs(), { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate }) : null;
        const target = new mb.BufferTarget();
        const output = new mb.Output({ format: fmt, target });
        const video = new mb.CanvasSource(canvas, { codec: vc, bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
        output.addVideoTrack(video);
        const audioSrc = ac && audio ? new mb.AudioBufferSource({ codec: ac, bitrate: mb.QUALITY_MEDIUM }) : null;
        if (audioSrc) output.addAudioTrack(audioSrc);
        await output.start();
        const audioDone = audioSrc && audio ? audioSrc.add(audio).catch(() => undefined) : Promise.resolve();
        return {
          fast: true,
          add: (t) => video.add(t, 1 / FPS),
          finish: async () => {
            await audioDone;
            await output.finalize();
            return { blob: new Blob([target.buffer as ArrayBuffer], { type: fmt.mimeType }), ext: fmt.fileExtension.replace(/^\./, "") };
          },
          cancel: () => {
            void output.cancel().catch(() => undefined);
          },
        };
      }
    } catch {
      /* fall back to MediaRecorder */
    }
  }
  const stream = canvas.captureStream(FPS);
  const mime = pickMime();
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  rec.start(200);
  return {
    fast: false,
    add: () => new Promise((r) => setTimeout(r, 1000 / FPS)),
    finish: async () => {
      await new Promise<void>((r) => {
        rec.onstop = () => r();
        rec.stop();
      });
      stream.getTracks().forEach((tr) => tr.stop());
      const type = chunks[0]?.type || mime;
      return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
    },
    cancel: () => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}

async function renderTimeline(
  W: number,
  H: number,
  duration: number,
  draw: (ctx: CanvasRenderingContext2D, t: number) => void,
  audio: AudioBuffer | null,
  onProgress?: (p: number) => void,
  cancelled?: () => boolean,
) {
  const { canvas, ctx } = mkCanvas(W, H);
  draw(ctx, 0);
  const sink = await openSink(canvas, W, H, audio);
  const frames = Math.ceil(duration * FPS);
  for (let f = 0; f < frames; f++) {
    if (cancelled?.()) {
      sink.cancel();
      throw new Error("cancelled");
    }
    draw(ctx, f / FPS);
    await sink.add(f / FPS);
    if (f % 10 === 0) onProgress?.(f / frames);
  }
  onProgress?.(1);
  return sink.finish();
}

/* ---------------- 1) a creator AI makes its OWN video ---------------- */
export interface CreateOpts {
  board: Board;
  aiImage?: string | null;
  stock?: string[];
  style?: VideoStyle;
  maker: string;
  seed: string;
  onProgress?: (p: number) => void;
  cancelled?: () => boolean;
}

export async function renderCreatorVideo(o: CreateOpts): Promise<{ blob: Blob; ext: string }> {
  const style = o.style ?? DEFAULT_STYLE;
  const pal = o.board.palette?.length >= 3 ? o.board.palette : style.palette ?? ["#a855f7", "#22d3ee", "#0b0614"];
  const r = rng(o.seed);
  const [ai, logo, ...stockRaw] = await Promise.all([
    o.aiImage ? loadImage(o.aiImage).catch(() => null) : Promise.resolve(null),
    getLogo(),
    ...(o.stock ?? []).map((u) => loadImage(u).catch(() => null)),
  ]);
  const stock = stockRaw.filter((x): x is HTMLImageElement => Boolean(x));
  const scenes = (o.board.scenes.length ? o.board.scenes : ["It begins", "The moment", "The end"]).slice(0, 5);
  const visuals = scenes.map((_, k) => {
    const s = stock.length ? stock[Math.floor(k / 2) % stock.length] : null;
    if (ai && s) return k % 2 === 0 ? ai : s;
    return ai ?? (stock.length ? stock[k % stock.length] : null);
  });
  const first = Math.floor(r() * SHOTS.length);
  const shots = scenes.map((_, k) => SHOTS[(first + k * 2) % SHOTS.length]);
  const focus = scenes.map(() => ({ x: 0.3 + r() * 0.4, y: 0.3 + r() * 0.4 }));
  const sceneDur = clamp(3.1 / clamp(style.speed ?? 1, 0.6, 1.6), 2, 4.6);
  const INTRO = 1.9;
  const TR = 0.5;
  type Seg = { start: number; end: number; kind: "intro" | "scene" | "outro"; k: number };
  const segs: Seg[] = [{ start: 0, end: INTRO, kind: "intro", k: -1 }];
  let t0 = INTRO - TR;
  scenes.forEach((_, k) => {
    segs.push({ start: t0, end: t0 + sceneDur, kind: "scene", k });
    t0 += sceneDur - TR;
  });
  segs.push({ start: t0, end: t0 + OUTRO + 0.4, kind: "outro", k: -1 });
  const duration = t0 + OUTRO + 0.4;
  const trans = String(o.board.transition || style.transition || "fade");
  const parts = makeParts(o.seed);
  const W = 1280;
  const H = 720;
  const A = mkCanvas(W, H);
  const B = mkCanvas(W, H);
  const seedN = r() * 10;

  const drawSeg = (c: CanvasRenderingContext2D, seg: Seg, t: number) => {
    const p = clamp((t - seg.start) / (seg.end - seg.start), 0, 1);
    if (seg.kind === "intro") return drawIntro(c, W, H, pal, t, p, o.board.title, o.maker, style.name, seedN);
    if (seg.kind === "outro") return drawOutro(c, W, H, pal, t, p, logo, o.maker, style.name, seedN);
    const img = visuals[seg.k];
    if (!img) return drawProcedural(c, W, H, pal, t, seedN + seg.k);
    c.fillStyle = "#000";
    c.fillRect(0, 0, W, H);
    c.filter = style.filter || "none";
    const mo = shotMotion(shots[seg.k], p, focus[seg.k].x, focus[seg.k].y);
    if (style.motion === "shake") {
      mo.x += Math.sin(t * 47) * 0.004;
      mo.y += Math.cos(t * 39) * 0.004;
    }
    drawCover(c, img, img.naturalWidth || img.width, img.naturalHeight || img.height, W, H, mo);
    c.filter = "none";
  };

  const draw = (ctx: CanvasRenderingContext2D, t: number) => {
    const active = segs.filter((s) => t >= s.start && t < s.end);
    if (active.length >= 2) {
      const [a, b] = active.slice(-2);
      drawSeg(A.ctx, a, t);
      drawSeg(B.ctx, b, t);
      composite(ctx, A.canvas, B.canvas, clamp((t - b.start) / TR, 0, 1), trans, W, H, t);
    } else drawSeg(ctx, active[0] ?? segs[segs.length - 1], t);
    const cur = active[active.length - 1] ?? segs[segs.length - 1];
    if (cur.kind === "scene") {
      overlays(ctx, W, H, style, t);
      drawParticles(ctx, W, H, style.particles, parts, t, pal);
      const p = clamp((t - cur.start) / (cur.end - cur.start), 0, 1);
      const alpha = clamp(Math.min((p - 0.12) * 6, (0.94 - p) * 8), 0, 1);
      if (visuals[cur.k]) drawCaption(ctx, W, H, scenes[cur.k], style, p, alpha);
      else drawBigText(ctx, W, H, scenes[cur.k], p, alpha, pal[0] ?? "#a855f7");
    } else if (cur.kind === "intro") drawParticles(ctx, W, H, style.particles, parts, t, pal);
    if (cur.kind !== "outro") drawWatermark(ctx, W, H, logo, style.letterbox && cur.kind === "scene");
  };

  const audio = await makeMusic(o.seed, String(o.board.mood || style.mood || "epic"), duration).catch(() => null);
  return renderTimeline(W, H, duration, draw, audio, o.onProgress, o.cancelled);
}

/* ---------------- 2) a creator AI edits the user's video its own way ---------------- */
export interface EditOpts {
  style?: VideoStyle;
  maker: string;
  seed: string;
  onProgress?: (p: number) => void;
  cancelled?: () => boolean;
}

function editFilter(plan: EditPlan, style: VideoStyle) {
  const user = plan.filter ? USER_FILTERS[plan.filter] ?? "" : "";
  if (!user) return style.filter || "none";
  const keepStyle = !/grayscale|sepia/.test(style.filter);
  return `${user} ${keepStyle ? style.filter : ""}`.trim() || "none";
}

function drawEditFrame(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  W: number,
  H: number,
  t: number,
  footDur: number,
  plan: EditPlan,
  style: VideoStyle,
  logo: HTMLImageElement | null,
  filter: string,
  parts: Part[],
  pal: string[],
) {
  const p = clamp(t / Math.max(0.1, footDur), 0, 1);
  const g = gentle(style.motion, p, t);
  const s = clamp(plan.zoom ?? 1, 1, 1.6) * g.s;
  const lim = (s - 1) / 2;
  const mo: Motion = {
    s,
    x: clamp((0.5 - (plan.fx ?? 0.5)) * (s - 1) + g.x, -lim, lim),
    y: clamp((0.5 - (plan.fy ?? 0.5)) * (s - 1) + g.y, -lim, lim),
  };
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.filter = filter;
  drawCover(ctx, src, sw, sh, W, H, mo);
  ctx.filter = "none";
  overlays(ctx, W, H, style, t);
  drawParticles(ctx, W, H, style.particles === "confetti" ? "none" : style.particles, parts, t, pal);
  if (plan.title && t < 2) {
    const a = clamp(Math.min(t * 4, (2 - t) * 3), 0, 1);
    drawBigText(ctx, W, H * 0.8, plan.title, t / 2, a * 0.95, pal[0] ?? "#a855f7");
  }
  if (plan.caption && t > 0.9) drawCaption(ctx, W, H, plan.caption, style, (t - 0.9) / Math.max(0.1, footDur - 0.9), clamp((t - 0.9) * 4, 0, 1));
  drawWatermark(ctx, W, H, logo, style.letterbox);
}

async function collectAudio(
  sink: { buffers: (s?: number, e?: number) => AsyncGenerator<{ buffer: AudioBuffer; timestamp: number }, void, unknown> },
  start: number,
  end: number,
  speed: number,
): Promise<AudioBuffer | null> {
  const parts: AudioBuffer[] = [];
  let first = -1;
  for await (const { buffer, timestamp } of sink.buffers(start, end)) {
    if (first < 0) first = timestamp;
    parts.push(buffer);
  }
  if (!parts.length) return null;
  const sr = parts[0].sampleRate;
  const ch = Math.min(2, parts[0].numberOfChannels);
  const total = parts.reduce((n, b) => n + b.length, 0);
  const skip = Math.max(0, Math.round((start - first) * sr));
  const len = Math.max(1, Math.min(total - skip, Math.round((end - start) * sr)));
  const off = new OfflineAudioContext(ch, Math.max(1, Math.ceil(len / speed)), sr);
  const merged = off.createBuffer(ch, len, sr);
  let pos = -skip;
  for (const b of parts) {
    const from = Math.max(0, -pos);
    const to = Math.min(b.length, len - pos);
    if (to > from) {
      for (let c = 0; c < ch; c++) merged.getChannelData(c).set(b.getChannelData(Math.min(c, b.numberOfChannels - 1)).subarray(from, to), pos + from);
    }
    pos += b.length;
  }
  if (Math.abs(speed - 1) < 0.01) return merged;
  const node = off.createBufferSource();
  node.buffer = merged;
  node.playbackRate.value = speed;
  node.connect(off.destination);
  node.start();
  return off.startRendering();
}

async function editFast(src: string, plan: EditPlan, o: EditOpts): Promise<{ blob: Blob; ext: string }> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") throw new Error("no webcodecs");
  const mb = await import("mediabunny");
  const file = await fetch(src).then((r) => r.blob());
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) throw new Error("cannot decode");
    const dur = await input.computeDuration();
    const style = o.style ?? DEFAULT_STYLE;
    const start = clamp(plan.trimStart ?? 0, 0, Math.max(0, dur - 0.5));
    const end = Math.min(dur, plan.trimEnd && plan.trimEnd > start + 0.5 ? plan.trimEnd : dur, start + 30);
    const speed = clamp(plan.speed ?? style.speed ?? 1, 0.25, 3);
    const footDur = (end - start) / speed;
    const scale = Math.min(1, 1280 / Math.max(vt.displayWidth || 1280, vt.displayHeight || 720));
    const W = even((vt.displayWidth || 1280) * scale);
    const H = even((vt.displayHeight || 720) * scale);
    const pal = style.palette ?? ["#a855f7", "#22d3ee", "#0b0614"];
    const logo = await getLogo();
    let audio: AudioBuffer | null = null;
    const at = await input.getPrimaryAudioTrack();
    if (at && (await at.canDecode())) audio = await collectAudio(new mb.AudioBufferSink(at), start, end, speed).catch(() => null);
    if (!audio) audio = await makeMusic(o.seed, style.mood ?? "chill", footDur + OUTRO).catch(() => null);
    const { canvas, ctx } = mkCanvas(W, H);
    const sink = await openSink(canvas, W, H, audio);
    if (!sink.fast) {
      sink.cancel();
      throw new Error("no fast encoder");
    }
    const filter = editFilter(plan, style);
    const parts = makeParts(o.seed, 40);
    const frames = new mb.CanvasSink(vt, { width: W, height: H, fit: "cover" });
    let last = -1;
    for await (const wc of frames.canvases(start, end)) {
      if (o.cancelled?.()) {
        sink.cancel();
        throw new Error("cancelled");
      }
      const tOut = (wc.timestamp - start) / speed;
      if (tOut < 0 || tOut > footDur + 0.05) continue;
      if (last >= 0 && tOut - last < 1 / FPS - 1e-4) continue;
      while (last >= 0 && tOut - last > 1.5 / FPS) {
        last += 1 / FPS;
        await sink.add(last);
      }
      drawEditFrame(ctx, wc.canvas, W, H, W, H, tOut, footDur, plan, style, logo, filter, parts, pal);
      last = Math.max(0, tOut);
      await sink.add(last);
      o.onProgress?.(clamp(tOut / (footDur + OUTRO), 0, 0.97));
    }
    const base = Math.max(last + 1 / FPS, 0);
    for (let k = 0; k < Math.ceil(OUTRO * FPS); k++) {
      drawOutro(ctx, W, H, pal, base + k / FPS, k / (OUTRO * FPS), logo, o.maker, style.name, 3);
      await sink.add(base + k / FPS);
    }
    o.onProgress?.(1);
    return await sink.finish();
  } finally {
    (input as unknown as { dispose?: () => void }).dispose?.();
  }
}

async function editRealtime(src: string, plan: EditPlan, o: EditOpts): Promise<{ blob: Blob; ext: string }> {
  const style = o.style ?? DEFAULT_STYLE;
  const v = document.createElement("video");
  v.src = src;
  v.muted = true;
  v.playsInline = true;
  await new Promise<void>((resolve, reject) => {
    v.onloadedmetadata = () => resolve();
    v.onerror = () => reject(new Error("Could not load video"));
  });
  const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 10;
  const start = clamp(plan.trimStart ?? 0, 0, Math.max(0, dur - 0.5));
  const end = Math.min(dur, plan.trimEnd && plan.trimEnd > start + 0.5 ? plan.trimEnd : dur, start + 30);
  const speed = clamp(plan.speed ?? style.speed ?? 1, 0.25, 3);
  const footDur = (end - start) / speed;
  const scale = Math.min(1, 1280 / Math.max(v.videoWidth || 1280, v.videoHeight || 720));
  const W = even((v.videoWidth || 1280) * scale);
  const H = even((v.videoHeight || 720) * scale);
  const pal = style.palette ?? ["#a855f7", "#22d3ee", "#0b0614"];
  const logo = await getLogo();
  const { canvas, ctx } = mkCanvas(W, H);
  const sink = await openSink(canvas, W, H, null, true);
  v.currentTime = start;
  await new Promise<void>((r) => {
    v.onseeked = () => r();
    setTimeout(r, 1500);
  });
  v.playbackRate = speed;
  const filter = editFilter(plan, style);
  const parts = makeParts(o.seed, 40);
  await v.play().catch(() => undefined);
  await new Promise<void>((resolve) => {
    const tick = () => {
      const tOut = (v.currentTime - start) / speed;
      drawEditFrame(ctx, v, v.videoWidth || W, v.videoHeight || H, W, H, tOut, footDur, plan, style, logo, filter, parts, pal);
      o.onProgress?.(clamp(tOut / (footDur + OUTRO), 0, 0.95));
      if (o.cancelled?.() || v.currentTime >= end || v.ended) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  v.pause();
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const k = (performance.now() - t0) / 1000;
      drawOutro(ctx, W, H, pal, footDur + k, k / OUTRO, logo, o.maker, style.name, 3);
      if (k >= OUTRO || o.cancelled?.()) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (o.cancelled?.()) {
    sink.cancel();
    throw new Error("cancelled");
  }
  return sink.finish();
}

export async function editUserVideo(src: string, plan: EditPlan, o: EditOpts): Promise<{ blob: Blob; ext: string }> {
  try {
    return await editFast(src, plan, o);
  } catch (e) {
    if (o.cancelled?.()) throw e;
    return editRealtime(src, plan, o);
  }
}
