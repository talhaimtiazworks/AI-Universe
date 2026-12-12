"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Crown, Medal, RotateCcw, Trophy } from "lucide-react";
import { CHAT_MODELS, MODELS, getModel } from "@/lib/models";
import { shuffle } from "./logic";

/* ---------------- game → chat reporting ---------------- */
export interface GameApi {
  /** record something notable that happened (AIs talk about it in chat afterwards) */
  log: (event: string) => void;
  /** send the final scoreboard (called automatically by <Results>) */
  finish: (r: { headline: string; subtitle?: string; rows: ResultRow[] }) => void;
}
const NOOP_GAME: GameApi = { log: () => {}, finish: () => {} };
export const GameCtx = createContext<GameApi | null>(null);
export function useGame(): GameApi {
  return useContext(GameCtx) ?? NOOP_GAME;
}

export interface GameProps {
  userName: string;
  onExit: () => void;
  team?: "alpha" | "beta";
  mates?: string[];
}
export interface Player {
  id: string;
  name: string;
  color: string;
  isUser?: boolean;
}

const PALETTE = ["#a855f7", "#22d3ee", "#f472b6", "#34d399", "#60a5fa", "#facc15", "#fb7185", "#818cf8", "#2dd4bf", "#c084fc", "#f0abfc", "#93c5fd", "#a3e635", "#e879f9", "#38bdf8", "#fda4af"];
export const USER_COLOR = "#ffffff";
export function colorOf(id: string): string {
  const i = MODELS.findIndex((m) => m.id === id);
  return i < 0 ? USER_COLOR : PALETTE[i % PALETTE.length];
}
export const userPlayer = (name: string): Player => ({ id: "user", name: name || "You", color: USER_COLOR, isUser: true });
export function aiPlayer(id: string): Player {
  return { id, name: getModel(id)?.name ?? id, color: colorOf(id) };
}
export function roster(n: number, include: string[] = [], exclude: string[] = []): Player[] {
  const rest = shuffle(CHAT_MODELS.map((m) => m.id).filter((id) => !include.includes(id) && !exclude.includes(id)));
  return [...include, ...rest].slice(0, n).map(aiPlayer);
}

/* ---------------- sound ---------------- */
let ac: AudioContext | null = null;
export function beep(freq = 440, dur = 0.08, type: OscillatorType = "square", vol = 0.05) {
  try {
    if (!ac) ac = new AudioContext();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  } catch {
    /* audio blocked */
  }
}

/* ---------------- keyboard ---------------- */
export function useKeys() {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const block = ["arrowup", "arrowdown", "arrowleft", "arrowright", " "];
    const d = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
      const k = e.key.toLowerCase();
      keys.current.add(k);
      if (block.includes(k)) e.preventDefault();
    };
    const u = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", d);
    window.addEventListener("keyup", u);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", d);
      window.removeEventListener("keyup", u);
      window.removeEventListener("blur", blur);
    };
  }, []);
  return keys;
}

/* ---------------- canvas stage with game loop ---------------- */
export function Stage({
  onFrame,
  onPointer,
  className = "",
}: {
  onFrame: (c: CanvasRenderingContext2D, w: number, h: number, dt: number, t: number) => void;
  onPointer?: (type: "down" | "move" | "up", x: number, y: number, w: number, h: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef(onFrame);
  const ptr = useRef(onPointer);
  frame.current = onFrame;
  ptr.current = onPointer;
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      c.width = Math.max(1, Math.round(w * d));
      c.height = Math.max(1, Math.round(h * d));
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (w > 0 && h > 0) frame.current(ctx, w, h, dt, now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  const pos = (e: React.PointerEvent) => {
    const r = (ref.current as HTMLCanvasElement).getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, r.width, r.height] as const;
  };
  return (
    <canvas
      ref={ref}
      className={`block h-full w-full touch-none select-none ${className}`}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        const [x, y, w, h] = pos(e);
        ptr.current?.("down", x, y, w, h);
      }}
      onPointerMove={(e) => {
        const [x, y, w, h] = pos(e);
        ptr.current?.("move", x, y, w, h);
      }}
      onPointerUp={(e) => {
        const [x, y, w, h] = pos(e);
        ptr.current?.("up", x, y, w, h);
      }}
    />
  );
}

/* ---------------- touch controls ---------------- */
export function HoldBtn({ label, onHold, className = "", big = false }: { label: ReactNode; onHold: (down: boolean) => void; className?: string; big?: boolean }) {
  const [down, setDown] = useState(false);
  const set = (v: boolean) => {
    setDown(v);
    onHold(v);
  };
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`og-ico select-none rounded-2xl border border-white/20 font-bold text-white shadow-[0_0_20px_-6px_var(--a1)] backdrop-blur-md transition active:scale-95 ${big ? "h-16 w-16 text-sm" : "h-12 min-w-12 px-3 text-xs"} ${down ? "bg-[var(--a1)]" : "bg-black/35"} ${className}`}
      style={{ touchAction: "none" }}
    >
      {label}
    </button>
  );
}

export function Joystick({ onMove, size = 120 }: { onMove: (x: number, y: number) => void; size?: number }) {
  const [k, setK] = useState({ x: 0, y: 0 });
  const base = useRef<HTMLDivElement>(null);
  const upd = (e: React.PointerEvent) => {
    const r = (base.current as HTMLDivElement).getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    setK({ x, y });
    onMove(x, y);
  };
  return (
    <div
      ref={base}
      className="relative select-none rounded-full border border-white/20 bg-black/30 backdrop-blur-md"
      style={{ width: size, height: size, touchAction: "none" }}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        upd(e);
      }}
      onPointerMove={(e) => e.buttons && upd(e)}
      onPointerUp={() => {
        setK({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      onPointerCancel={() => {
        setK({ x: 0, y: 0 });
        onMove(0, 0);
      }}
    >
      <div
        className="pointer-events-none absolute rounded-full bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] shadow-[0_0_20px_var(--a1)]"
        style={{ width: size * 0.42, height: size * 0.42, left: size * 0.29 + k.x * size * 0.3, top: size * 0.29 + k.y * size * 0.3 }}
      />
    </div>
  );
}

/* ---------------- shell, banners & results ---------------- */
export function GameShell({ title, onExit, onRestart, right, children }: { title: string; onExit: () => void; onRestart?: () => void; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--panel)] px-2 backdrop-blur-xl sm:px-3">
        <button className="og-btn og-ico h-10 w-10" onClick={onExit} aria-label="Back to games">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate font-bold">
          <span className="og-text-grad">{title}</span>
        </h2>
        {right}
        {onRestart && (
          <button className="og-btn og-ico h-10 w-10" onClick={onRestart} aria-label="Restart">
            <RotateCcw className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}

export function Banner({ text, sub }: { text: string; sub?: string }) {
  return (
    <AnimatePresence>
      {text && (
        <motion.div key={text} initial={{ opacity: 0, scale: 1.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center text-center">
          <div className="og-text-grad text-5xl font-black drop-shadow-[0_0_30px_var(--a1)] sm:text-7xl">{text}</div>
          {sub && <div className="mt-2 rounded-full bg-black/40 px-4 py-1 text-sm text-white backdrop-blur">{sub}</div>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface ResultRow {
  name: string;
  value: string;
  color?: string;
  isUser?: boolean;
  id?: string;
}
export function Results({ open, title, subtitle, rows, onAgain, onExit }: { open: boolean; title: string; subtitle?: string; rows: ResultRow[]; onAgain: () => void; onExit: () => void }) {
  const game = useGame();
  const sent = useRef(false);
  useEffect(() => {
    if (open && !sent.current && rows.length) {
      sent.current = true;
      game.finish({ headline: title, subtitle, rows });
    }
    if (!open) sent.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rows.length]);
  const medal = (i: number) => (i === 0 ? <Crown className="h-5 w-5 text-amber-300" /> : i < 3 ? <Medal className={`h-5 w-5 ${i === 1 ? "text-slate-300" : "text-amber-600"}`} /> : <span className="w-5 text-center text-xs text-[var(--faint)]">{i + 1}</span>);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 240, damping: 22 }} className="og-card w-full max-w-md p-5">
            <div className="mb-1 flex items-center gap-3">
              <span className="og-ico h-11 w-11 rounded-2xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_24px_-4px_var(--a1)]">
                <Trophy className="h-6 w-6" />
              </span>
              <div>
                <h3 className="text-xl font-black">{title}</h3>
                {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
                <p className="mt-0.5 text-[11px] text-[var(--a3)]">The AIs are telling the chat what happened</p>
              </div>
            </div>
            <div className="mt-3 grid max-h-[46dvh] gap-1 overflow-y-auto">
              {rows.map((r, i) => (
                <motion.div
                  key={`${r.name}${i}`}
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 * i }}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${r.isUser ? "bg-[color-mix(in_oklab,var(--a1)_22%,transparent)] ring-1 ring-[var(--a1)]" : "bg-[var(--hover)]"}`}
                >
                  {medal(i)}
                  <span className="h-3 w-3 rounded-full" style={{ background: r.color ?? "#fff" }} />
                  <span className="flex-1 truncate font-semibold">{r.name}</span>
                  <span className="font-mono text-xs text-[var(--muted)]">{r.value}</span>
                </motion.div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button className="og-primary h-11 flex-1" onClick={onAgain}>
                <RotateCcw className="h-4 w-4" /> Play again
              </button>
              <button className="og-btn h-11 flex-1 border border-[var(--border)]" onClick={onExit}>
                Games
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** short in-character line from an AI (fire-and-forget) */
export async function aiLine(modelId: string, context: string): Promise<string> {
  try {
    const r = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "taunt", modelId, context }) });
    const j = (await r.json()) as { line?: string };
    return j.line ?? "";
  } catch {
    return "";
  }
}

export function Chip({ children, active, onClick }: { children: ReactNode; active?: boolean; onClick?: () => void }) {
  return (
    <button data-active={active} onClick={onClick} className="og-chip px-3 py-1 text-xs">
      {children}
    </button>
  );
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
export function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, color = "#fff", size = 11) {
  c.save();
  c.font = `700 ${size}px Inter, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "bottom";
  const w = c.measureText(text).width + 10;
  c.fillStyle = "rgba(10,4,24,0.65)";
  c.beginPath();
  c.roundRect(x - w / 2, y - size - 6, w, size + 6, 6);
  c.fill();
  c.fillStyle = color;
  c.fillText(text, x, y - 2);
  c.restore();
}
