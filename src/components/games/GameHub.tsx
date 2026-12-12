"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, Crown, Gamepad2, Loader2, RotateCcw, Trophy, X } from "lucide-react";
import { ModelAvatar } from "../Avatars";
import { ErrorBoundary } from "../ErrorBoundary";
import { CHAT_MODELS } from "@/lib/models";
import { GAMES_2D, GAMES_3D, findGame, type Engine, type GameEntry } from "./catalog";
import { GameCtx, type GameApi, type GameProps, type ResultRow } from "./kit";

export interface GameEndReport {
  game: string;
  headline: string;
  subtitle?: string;
  rows: ResultRow[];
  events: string[];
  partial?: boolean;
}

const load = () => (
  <div className="og-ico h-full w-full text-[var(--muted)]">
    <Loader2 className="h-8 w-8 animate-spin" />
  </div>
);
const d2 = <K extends string>(imp: () => Promise<Record<K, ComponentType<GameProps>>>, key: K) => dynamic(() => imp().then((m) => m[key]), { ssr: false, loading: load });

const COMP_2D: Record<string, ComponentType<GameProps>> = {
  racing: dynamic(() => import("./g2d/Racing"), { ssr: false, loading: load }),
  fight: d2(() => import("./g2d/Fight"), "default"),
  shooter: d2(() => import("./g2d/Squad"), "SquadShooter"),
  carrom: d2(() => import("./g2d/Carrom4"), "Carrom4"),
  ludo: d2(() => import("./g2d/Board"), "Ludo"),
  snakes: d2(() => import("./g2d/Board"), "Snakes"),
  snakearena: d2(() => import("./g2d/More"), "SnakeArena"),
  flappy: d2(() => import("./g2d/More"), "FlappyRace"),
  connect4: d2(() => import("./g2d/More"), "ConnectFour"),
  rps: d2(() => import("./g2d/More"), "RpsLeague"),
  bubble: d2(() => import("./g2d/Puzzles"), "Bubble"),
  trivia: d2(() => import("./g2d/Puzzles"), "Trivia"),
  spy: d2(() => import("./g2d/Puzzles"), "HiddenSpy"),
  finder: d2(() => import("./g2d/Puzzles"), "Finder"),
  brain: d2(() => import("./g2d/Puzzles"), "BrainBoost"),
  hockey: d2(() => import("./g2d/Arcade"), "Hockey"),
  football: d2(() => import("./g2d/Arcade"), "Football"),
  cake: d2(() => import("./g2d/Sandbox"), "Cake"),
  ttt: d2(() => import("./g2d/Puzzles"), "TicTacToe"),
  memory: d2(() => import("./g2d/Puzzles"), "Memory"),
};

type P3 = GameProps & { mode: string };
const E3: Record<Engine, ComponentType<P3>> = {
  shooter: dynamic(() => import("./g3d/Shooter3D"), { ssr: false, loading: load }),
  world: dynamic(() => import("./g3d/World3D"), { ssr: false, loading: load }),
  table: dynamic(() => import("./g3d/Table3D"), { ssr: false, loading: load }),
  board: dynamic(() => import("./g3d/Board3D"), { ssr: false, loading: load }),
  room: dynamic(() => import("./g3d/Room3D"), { ssr: false, loading: load }),
  sports: dynamic(() => import("./g3d/Sports3D"), { ssr: false, loading: load }),
};

/** default squad order — the leader (you) picks how many follow */
const ORDER = ["nextra", "jarvis", "sonnet", "solora", "sparco", "elina", "squid", "bermuda", "ness", "clexsa", "kalahre", "liss"];
const SQUAD_ORDER = [...ORDER, ...CHAT_MODELS.map((m) => m.id).filter((id) => !ORDER.includes(id))];
const DEFAULT_SQUAD = SQUAD_ORDER.slice(0, 6);

/** static 3D tile (no animation) */
function Cube({ e, onClick }: { e: GameEntry; onClick: () => void }) {
  const face = (tf: string, extra = "") => <div className={`absolute inset-0 rounded-xl border border-white/25 bg-gradient-to-br ${e.grad} ${extra}`} style={{ transform: tf }} />;
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2 rounded-2xl p-1 transition hover:bg-[var(--hover)]">
      <div className="relative mt-2 h-16 w-16 [perspective:520px]">
        <div className="og-cube3 relative h-full w-full">
          {face("translateZ(32px)")}
          {face("rotateY(90deg) translateZ(32px)", "brightness-75")}
          {face("rotateX(90deg) translateZ(32px)", "brightness-110")}
          <div className="og-ico absolute inset-0 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.8)]" style={{ transform: "translateZ(33px)" }}>
            {e.icon}
          </div>
        </div>
      </div>
      <span className="mt-1 text-center text-xs font-bold leading-tight">{e.title}</span>
      <span className="-mt-1.5 text-center text-[10px] leading-tight text-[var(--faint)]">{e.desc}</span>
    </button>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  userName: string;
  start?: string | null;
  onStartUsed?: () => void;
  onGameEnd?: (r: GameEndReport) => void;
}

export default function GameHub({ open, onClose, userName, start, onStartUsed, onGameEnd }: Props) {
  const [tab, setTab] = useState<"2d" | "3d">("2d");
  const [active, setActive] = useState<string | null>(null);
  const [pending3d, setPending3d] = useState<string | null>(null);
  const [squad, setSquad] = useState<string[]>(DEFAULT_SQUAD);
  const [session, setSession] = useState(0);
  const events = useRef<string[]>([]);
  const reported = useRef(true);
  const title = useRef("Game");
  const endRef = useRef(onGameEnd);
  endRef.current = onGameEnd;

  const api = useMemo<GameApi>(
    () => ({
      log: (e) => {
        const ev = e.replace(/\s+/g, " ").trim().slice(0, 220);
        if (!ev) return;
        const list = events.current;
        if (list[list.length - 1] !== ev) list.push(ev);
        if (list.length > 40) list.splice(0, list.length - 40);
        reported.current = false;
      },
      finish: (r) => {
        endRef.current?.({ game: title.current, ...r, events: [...events.current] });
        events.current = [];
        reported.current = true;
      },
    }),
    [],
  );

  const launch = (id: string) => {
    title.current = findGame(id)?.title ?? "Game";
    events.current = [];
    reported.current = true;
    setActive(id);
    setSession((n) => n + 1);
  };
  const exit = () => {
    if (!reported.current && events.current.length >= 3) {
      endRef.current?.({ game: title.current, headline: "session ended", rows: [], events: [...events.current], partial: true });
    }
    events.current = [];
    reported.current = true;
    setActive(null);
  };

  useEffect(() => {
    if (!open || !start) return;
    if (COMP_2D[start]) {
      setTab("2d");
      launch(start);
    } else if (GAMES_3D.some((g) => g.id === start)) {
      setTab("3d");
      setActive(null);
      setPending3d(start);
    }
    onStartUsed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, start]);

  const Comp2 = active ? COMP_2D[active] : undefined;
  const g3 = GAMES_3D.find((g) => g.id === active);
  const E = g3 ? E3[g3.engine] : null;
  const pendingGame = pending3d ? GAMES_3D.find((g) => g.id === pending3d) : undefined;
  const toggle = (id: string) => setSquad((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const crashed = (err: Error, reset: () => void) => (
    <div className="flex h-full items-center justify-center p-6">
      <div className="og-card flex max-w-sm flex-col items-center gap-3 p-6 text-center">
        <span className="og-ico h-12 w-12 rounded-2xl bg-gradient-to-br from-[var(--a2)] to-[var(--a1)] text-white">
          <AlertTriangle className="h-6 w-6" />
        </span>
        <div className="font-bold">This game couldn&apos;t run on this device</div>
        <p className="text-xs text-[var(--muted)]">{/webgl|context/i.test(err.message) ? "3D graphics (WebGL) aren't available in this browser. Try a 2D game or another browser." : err.message || "Something went wrong."}</p>
        <div className="flex w-full gap-2">
          <button className="og-btn h-10 flex-1 border border-[var(--border)]" onClick={exit}>
            <ArrowLeft className="h-4 w-4" /> Games
          </button>
          <button className="og-primary h-10 flex-1" onClick={reset}>
            <RotateCcw className="h-4 w-4" /> Retry
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[55] flex flex-col bg-[var(--bg)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {active && (Comp2 || E) ? (
            <ErrorBoundary resetKey={session} label={`game/${active}`} fallback={crashed}>
              <GameCtx.Provider value={api}>
                {Comp2 ? <Comp2 key={session} userName={userName} onExit={exit} /> : E && g3 ? <E key={session} userName={userName} onExit={exit} mode={g3.mode} team="beta" mates={squad} /> : null}
              </GameCtx.Provider>
            </ErrorBoundary>
          ) : (
            <>
              <div className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: "linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)", backgroundSize: "40px 40px" }} />
              <div className="relative flex h-16 shrink-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--bg2)] px-3">
                <span className="og-ico h-10 w-10 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                  <Gamepad2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-black leading-tight">
                    <span className="og-text-grad">Oggling Games</span>
                  </h2>
                  <p className="truncate text-[11px] text-[var(--faint)]">You lead the AIs · they remember every match & talk about it in chat</p>
                </div>
                <div className="grid grid-cols-2 rounded-xl bg-[var(--hover)] p-1 text-sm font-bold">
                  {(["2d", "3d"] as const).map((t) => (
                    <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-1.5 ${tab === t ? "bg-gradient-to-r from-[var(--a1)] to-[var(--a2)] text-white" : "text-[var(--muted)]"}`}>
                      {t.toUpperCase()}
                    </button>
                  ))}
                </div>
                <button className="og-btn og-ico h-10 w-10" onClick={onClose} aria-label="Close games">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="relative min-h-0 flex-1 overflow-y-auto">
                {tab === "2d" ? (
                  <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
                    {GAMES_2D.map((g) => (
                      <button key={g.id} onClick={() => launch(g.id)} className="og-card flex flex-col items-start gap-2 p-4 text-left transition hover:brightness-110">
                        <span className={`og-ico h-11 w-11 rounded-2xl bg-gradient-to-br ${g.grad} text-white`}>{g.icon}</span>
                        <span className="font-bold">{g.title}</span>
                        <span className="text-[11px] leading-snug text-[var(--faint)]">{g.desc}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mx-auto max-w-5xl p-4">
                    <div className="og-card mb-5 flex flex-wrap items-center gap-3 p-4">
                      <Trophy className="h-5 w-5 text-[var(--a3)]" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">3D AI Gaming Hub</div>
                        <div className="text-xs text-[var(--muted)]">You are the leader ♛ — every AI you pick is on your side and follows you. In battle games the enemies are bots.</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
                      {GAMES_3D.map((g) => (
                        <Cube key={g.id} e={g} onClick={() => setPending3d(g.id)} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <AnimatePresence>
                {pendingGame && (
                  <motion.div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} className="og-card og-lite max-h-[92dvh] w-full max-w-2xl overflow-y-auto p-5">
                      <div className="mb-3 flex items-center gap-3">
                        <h3 className="flex-1 text-lg font-black">
                          {pendingGame.squad ? "Your squad" : "AI players"} · <span className="og-text-grad">{pendingGame.title}</span>
                        </h3>
                        <button className="og-btn og-ico h-9 w-9" onClick={() => setPending3d(null)} aria-label="Close">
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                      <div className="mb-3 flex items-start gap-3 rounded-2xl bg-[var(--hover)] p-3 text-xs text-[var(--muted)]">
                        <Crown className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                        {pendingGame.squad
                          ? "You are the leader. Every AI you pick fights on YOUR side and follows you — inside the game tap Squad to make any AI follow or unfollow (free hunt). No AI vs AI teams: the enemies are bots."
                          : "Pick the AIs who play with you. The first ones join this game as your rivals, wingmen or helpers."}
                      </div>
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-[var(--muted)]">Quick pick:</span>
                        {(
                          [
                            ["4", 4],
                            ["6", 6],
                            ["8", 8],
                            ["12", 12],
                            [`All ${SQUAD_ORDER.length}`, SQUAD_ORDER.length],
                          ] as Array<[string, number]>
                        ).map(([l, n]) => (
                          <button key={l} data-active={squad.length === n} className="og-chip px-3 py-1 text-xs" onClick={() => setSquad(SQUAD_ORDER.slice(0, n))}>
                            {l}
                          </button>
                        ))}
                      </div>
                      <div className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto rounded-2xl border border-[var(--border)] p-2 sm:grid-cols-9">
                        {SQUAD_ORDER.map((id) => (
                          <button key={id} title={CHAT_MODELS.find((m) => m.id === id)?.name} onClick={() => toggle(id)} className={`flex flex-col items-center gap-0.5 rounded-xl p-1 ${squad.includes(id) ? "bg-[color-mix(in_oklab,var(--a1)_22%,transparent)] ring-1 ring-[var(--a1)]" : "opacity-45"}`}>
                            <ModelAvatar id={id} size={30} still />
                            <span className="w-full truncate text-center text-[9px]">{CHAT_MODELS.find((m) => m.id === id)?.name}</span>
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 text-xs text-[var(--faint)]">
                        {pendingGame.squad ? `Squad: You ♛ + ${squad.length} AIs` : `${squad.length} AIs selected`}
                        {pendingGame.squad && squad.length > 16 ? " · big squads may run slower on phones" : ""}
                      </div>
                      <button
                        disabled={pendingGame.squad ? false : squad.length === 0}
                        className="og-primary mt-4 h-12 w-full text-base"
                        onClick={() => {
                          launch(pendingGame.id);
                          setPending3d(null);
                        }}
                      >
                        <Gamepad2 className="h-5 w-5" /> Start game
                      </button>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
