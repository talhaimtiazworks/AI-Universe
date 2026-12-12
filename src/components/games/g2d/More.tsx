"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { ModelAvatar } from "../../Avatars";
import { Banner, Chip, GameShell, HoldBtn, Results, Stage, aiPlayer, beep, label, roster, useGame, useKeys, type GameProps, type ResultRow } from "../kit";
import { pick, rand } from "../logic";

type Level = "easy" | "medium" | "hard";

/* ======================= CONNECT FOUR ======================= */
const C4R = 6;
const C4C = 7;
type G4 = number[][];
const g4empty = (): G4 => Array.from({ length: C4R }, () => Array(C4C).fill(0));
const dropRow = (g: G4, c: number) => {
  for (let r = C4R - 1; r >= 0; r--) if (!g[r][c]) return r;
  return -1;
};
function winLine(g: G4, who: number): Array<[number, number]> | null {
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < C4R; r++)
    for (let c = 0; c < C4C; c++) {
      if (g[r][c] !== who) continue;
      for (const [dr, dc] of dirs) {
        const cells: Array<[number, number]> = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= C4R || cc < 0 || cc >= C4C || g[rr][cc] !== who) break;
          cells.push([rr, cc]);
        }
        if (cells.length === 4) return cells;
      }
    }
  return null;
}
function evalWindow(w: number[]) {
  const a = w.filter((x) => x === 2).length;
  const u = w.filter((x) => x === 1).length;
  const e = w.filter((x) => x === 0).length;
  if (a === 4) return 1000;
  if (a === 3 && e === 1) return 6;
  if (a === 2 && e === 2) return 2;
  if (u === 3 && e === 1) return -9;
  if (u === 2 && e === 2) return -2;
  return 0;
}
function evalBoard(g: G4) {
  let s = 0;
  for (let r = 0; r < C4R; r++) s += g[r][3] === 2 ? 3 : g[r][3] === 1 ? -3 : 0;
  for (let r = 0; r < C4R; r++)
    for (let c = 0; c < C4C; c++) {
      if (c + 3 < C4C) s += evalWindow([g[r][c], g[r][c + 1], g[r][c + 2], g[r][c + 3]]);
      if (r + 3 < C4R) s += evalWindow([g[r][c], g[r + 1][c], g[r + 2][c], g[r + 3][c]]);
      if (r + 3 < C4R && c + 3 < C4C) s += evalWindow([g[r][c], g[r + 1][c + 1], g[r + 2][c + 2], g[r + 3][c + 3]]);
      if (r + 3 < C4R && c - 3 >= 0) s += evalWindow([g[r][c], g[r + 1][c - 1], g[r + 2][c - 2], g[r + 3][c - 3]]);
    }
  return s;
}
function c4minimax(g: G4, depth: number, alpha: number, beta: number, maxing: boolean): [number, number] {
  const cols = [3, 2, 4, 1, 5, 0, 6].filter((c) => dropRow(g, c) >= 0);
  if (winLine(g, 2)) return [1e6 + depth, -1];
  if (winLine(g, 1)) return [-1e6 - depth, -1];
  if (!cols.length) return [0, -1];
  if (depth === 0) return [evalBoard(g), -1];
  let best: [number, number] = [maxing ? -Infinity : Infinity, cols[0]];
  for (const c of cols) {
    const r = dropRow(g, c);
    g[r][c] = maxing ? 2 : 1;
    const [v] = c4minimax(g, depth - 1, alpha, beta, !maxing);
    g[r][c] = 0;
    if (maxing ? v > best[0] : v < best[0]) best = [v, c];
    if (maxing) alpha = Math.max(alpha, v);
    else beta = Math.min(beta, v);
    if (alpha >= beta) break;
  }
  return best;
}
const OPPS = ["jarvis", "sonnet", "solora", "nextra", "clexsa", "sparco"];
function OppPick({ v, set }: { v: string; set: (id: string) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto">
      {OPPS.map((id) => (
        <button key={id} onClick={() => set(id)} className={`rounded-full ${v === id ? "ring-2 ring-[var(--a1)]" : "opacity-50"}`} title={aiPlayer(id).name}>
          <ModelAvatar id={id} size={28} still />
        </button>
      ))}
    </div>
  );
}

export function ConnectFour({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("jarvis");
  const [level, setLevel] = useState<Level>("medium");
  const [g, setG] = useState<G4>(g4empty);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [win, setWin] = useState<{ who: number; cells: Array<[number, number]> } | null>(null);
  const [score, setScore] = useState([0, 0]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const me = userName || "You";
  const oppName = aiPlayer(opp).name;
  const endRound = (who: number, cells: Array<[number, number]>, sc: number[]) => {
    setWin({ who, cells });
    const ns = [...sc];
    if (who === 1) ns[0]++;
    if (who === 2) ns[1]++;
    setScore(ns);
    gameApi.log(who === 0 ? "A Connect Four round ended in a draw" : `${who === 1 ? me : oppName} connected four (${me} ${ns[0]}–${ns[1]} ${oppName})`);
    if (ns[0] >= 3 || ns[1] >= 3)
      setTimeout(
        () =>
          setRows(
            [
              { name: me, isUser: true, color: "#fff", value: `${ns[0]} wins` },
              { name: oppName, id: opp, color: aiPlayer(opp).color, value: `${ns[1]} wins` },
            ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
          ),
        1200,
      );
  };
  const place = (c: number, who: 1 | 2, grid: G4, sc: number[]): G4 | null => {
    const r = dropRow(grid, c);
    if (r < 0) return null;
    const ng = grid.map((row) => [...row]);
    ng[r][c] = who;
    setG(ng);
    beep(who === 1 ? 520 : 380, 0.06);
    const wl = winLine(ng, who);
    if (wl) {
      endRound(who, wl, sc);
      return null;
    }
    if (ng.every((row) => row.every(Boolean))) {
      endRound(0, [], sc);
      return null;
    }
    return ng;
  };
  const userDrop = (c: number) => {
    if (turn !== 1 || win || rows || dropRow(g, c) < 0) return;
    const sc = score;
    const ng = place(c, 1, g, sc);
    if (!ng) return;
    setTurn(2);
    setTimeout(() => {
      const depth = level === "easy" ? 1 : level === "medium" ? 3 : 5;
      let col = c4minimax(
        ng.map((r) => [...r]),
        depth,
        -Infinity,
        Infinity,
        true,
      )[1];
      if (col < 0 || (level === "easy" && Math.random() < 0.35)) col = pick([0, 1, 2, 3, 4, 5, 6].filter((x) => dropRow(ng, x) >= 0));
      place(col, 2, ng, sc);
      setTurn(1);
    }, 420);
  };
  const nextRound = () => {
    setG(g4empty());
    setWin(null);
    setTurn(1);
  };
  const reset = () => {
    nextRound();
    setScore([0, 0]);
    setRows(null);
  };
  const isWin = (r: number, c: number) => win?.cells.some(([a, b]) => a === r && b === c);
  return (
    <GameShell title="Connect Four" onExit={onExit} onRestart={reset}>
      <div className="flex h-full flex-col items-center gap-2 overflow-y-auto p-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          {(["easy", "medium", "hard"] as Level[]).map((l) => (
            <Chip key={l} active={level === l} onClick={() => setLevel(l)}>
              {l}
            </Chip>
          ))}
        </div>
        <div className="text-sm font-bold">
          {me} <span className="text-rose-400">●</span> {score[0]} – {score[1]} <span className="text-amber-300">●</span> {oppName} <span className="text-xs font-normal text-[var(--faint)]">· first to 3</span>
        </div>
        <div className="grid gap-1.5 rounded-3xl bg-gradient-to-b from-indigo-600 to-violet-800 p-2.5 shadow-xl" style={{ gridTemplateColumns: `repeat(${C4C}, minmax(0, 1fr))`, width: "min(94vw, 460px)" }}>
          {g.map((row, r) =>
            row.map((v, c) => (
              <button key={`${r}${c}`} onClick={() => userDrop(c)} className="aspect-square rounded-full bg-[#0b0614]/80 p-[3px]" aria-label={`Drop in column ${c + 1}`}>
                {v > 0 && (
                  <motion.span
                    initial={{ y: -240, opacity: 0.6 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                    className={`block h-full w-full rounded-full ${v === 1 ? "bg-gradient-to-br from-rose-300 to-rose-600" : "bg-gradient-to-br from-amber-200 to-amber-500"} ${isWin(r, c) ? "ring-4 ring-white" : ""}`}
                  />
                )}
              </button>
            )),
          )}
        </div>
        <p className="text-xs text-[var(--muted)]">{win ? (win.who === 0 ? "Draw!" : win.who === 1 ? "You connected four!" : `${oppName} connected four!`) : turn === 1 ? "Your move — tap a column" : `${oppName} is thinking…`}</p>
        {win && !rows && (
          <button className="og-primary h-10 px-6 text-sm" onClick={nextRound}>
            Next round
          </button>
        )}
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Connect Four champion!" : `${oppName} wins the series`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= SNAKE ARENA ======================= */
const SW = 28;
const SH = 18;
const TICK = 0.11;
const SNAKE_TIME = 90;
interface Sn {
  id: string;
  name: string;
  color: string;
  body: Array<[number, number]>;
  dir: [number, number];
  next: [number, number];
  alive: boolean;
  respawn: number;
  eaten: number;
  grow: number;
  crashes: number;
  isUser?: boolean;
}
interface SnState {
  sn: Sn[];
  food: Array<[number, number]>;
  acc: number;
  t: number;
  over: boolean;
  down: null | [number, number];
}
const DIRS: Array<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function SnakeArena({ userName, onExit }: GameProps) {
  const keys = useKeys();
  const gameApi = useGame();
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [banner, setBanner] = useState("");
  const st = useRef<SnState | null>(null);
  const occupied = (s: SnState) => new Set(s.sn.filter((x) => x.alive).flatMap((x) => x.body.map(([a, b]) => a + b * 100)));
  const emptyCell = (s: SnState): [number, number] => {
    const occ = occupied(s);
    for (let i = 0; i < 200; i++) {
      const x = Math.floor(rand(0, SW));
      const y = Math.floor(rand(0, SH));
      if (!occ.has(x + y * 100) && !s.food.some(([a, b]) => a === x && b === y)) return [x, y];
    }
    return [0, 0];
  };
  const spawn = (s: SnState, sn: Sn) => {
    const occ = occupied(s);
    for (let i = 0; i < 100; i++) {
      const x = Math.floor(rand(3, SW - 3));
      const y = Math.floor(rand(3, SH - 3));
      const d = pick(DIRS);
      const body: Array<[number, number]> = [
        [x, y],
        [x - d[0], y - d[1]],
        [x - 2 * d[0], y - 2 * d[1]],
      ];
      if (body.every(([a, b]) => !occ.has(a + b * 100))) {
        sn.body = body;
        sn.dir = d;
        sn.next = d;
        sn.alive = true;
        sn.grow = 0;
        return;
      }
    }
  };
  const reset = () => {
    const ais = roster(3, ["sparco", "solora", "flash"]);
    const s: SnState = { sn: [], food: [], acc: 0, t: 0, over: false, down: null };
    s.sn = [{ id: "user", name: userName || "You", color: "#ffffff", isUser: true }, ...ais.map((a) => ({ id: a.id, name: a.name, color: a.color, isUser: false }))].map((p) => ({
      ...p,
      body: [],
      dir: [1, 0] as [number, number],
      next: [1, 0] as [number, number],
      alive: false,
      respawn: 0,
      eaten: 0,
      grow: 0,
      crashes: 0,
    }));
    s.sn.forEach((sn) => spawn(s, sn));
    for (let i = 0; i < 6; i++) s.food.push(emptyCell(s));
    st.current = s;
    setRows(null);
    setBanner("EAT!");
    setTimeout(() => setBanner(""), 900);
    gameApi.log(`${s.sn.map((x) => x.name).join(", ")} started a ${SNAKE_TIME}-second Snake Arena`);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setDir = (d: [number, number]) => {
    const u = st.current?.sn[0];
    if (!u || !u.alive || (d[0] === -u.dir[0] && d[1] === -u.dir[1])) return;
    u.next = d;
  };
  const flood = (s: SnState, x: number, y: number, occ: Set<number>, limit: number) => {
    const seen = new Set([x + y * 100]);
    const q: Array<[number, number]> = [[x, y]];
    while (q.length && seen.size < limit) {
      const [a, b] = q.shift() as [number, number];
      for (const [dx, dy] of DIRS) {
        const nx = a + dx;
        const ny = b + dy;
        const k = nx + ny * 100;
        if (nx < 0 || ny < 0 || nx >= SW || ny >= SH || occ.has(k) || seen.has(k)) continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    return seen.size;
  };
  const aiDir = (s: SnState, sn: Sn, occ: Set<number>): [number, number] => {
    const [hx, hy] = sn.body[0];
    let best = sn.dir;
    let bestScore = -Infinity;
    for (const [dx, dy] of DIRS) {
      if (dx === -sn.dir[0] && dy === -sn.dir[1]) continue;
      const nx = hx + dx;
      const ny = hy + dy;
      if (nx < 0 || ny < 0 || nx >= SW || ny >= SH || occ.has(nx + ny * 100)) continue;
      const fd = Math.min(...s.food.map(([fx, fy]) => Math.abs(fx - nx) + Math.abs(fy - ny)));
      const space = flood(s, nx, ny, occ, 40);
      const score = -fd + (space < 14 ? -60 + space : 0) + Math.random() * 0.8;
      if (score > bestScore) {
        bestScore = score;
        best = [dx, dy];
      }
    }
    return best;
  };
  const tick = (s: SnState) => {
    for (const sn of s.sn)
      if (!sn.alive) {
        sn.respawn -= TICK;
        if (sn.respawn <= 0) spawn(s, sn);
      }
    const occ = occupied(s);
    for (const sn of s.sn) if (sn.alive && !sn.isUser) sn.next = aiDir(s, sn, occ);
    const alive = s.sn.filter((x) => x.alive);
    for (const sn of alive) {
      sn.dir = sn.next;
      const [hx, hy] = sn.body[0];
      sn.body.unshift([hx + sn.dir[0], hy + sn.dir[1]]);
      if (sn.grow > 0) sn.grow--;
      else sn.body.pop();
    }
    const cnt = new Map<number, number>();
    for (const sn of alive) for (const [a, b] of sn.body) cnt.set(a + b * 100, (cnt.get(a + b * 100) ?? 0) + 1);
    for (const sn of alive) {
      const [hx, hy] = sn.body[0];
      if (hx < 0 || hy < 0 || hx >= SW || hy >= SH || (cnt.get(hx + hy * 100) ?? 0) > 1) {
        sn.alive = false;
        sn.respawn = sn.isUser ? 2 : 2.5;
        sn.crashes++;
        if (sn.isUser || sn.crashes === 1) gameApi.log(`${sn.name} crashed with ${sn.eaten} apples eaten`);
        sn.body.forEach(([a, b], i) => {
          if (i % 2 === 0 && a >= 0 && b >= 0 && a < SW && b < SH && s.food.length < 16) s.food.push([a, b]);
        });
        beep(sn.isUser ? 150 : 260, 0.12);
      }
    }
    for (const sn of s.sn) {
      if (!sn.alive) continue;
      const [hx, hy] = sn.body[0];
      const fi = s.food.findIndex(([a, b]) => a === hx && b === hy);
      if (fi >= 0) {
        sn.eaten++;
        sn.grow += 2;
        s.food.splice(fi, 1);
        if (s.food.length < 6) s.food.push(emptyCell(s));
        if (sn.isUser) beep(700, 0.04);
      }
    }
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    if (!s.over) {
      const k = keys.current;
      if (k.has("arrowup") || k.has("w")) setDir([0, -1]);
      else if (k.has("arrowdown") || k.has("s")) setDir([0, 1]);
      else if (k.has("arrowleft") || k.has("a")) setDir([-1, 0]);
      else if (k.has("arrowright") || k.has("d")) setDir([1, 0]);
      s.t += dt;
      s.acc += dt;
      while (s.acc >= TICK) {
        s.acc -= TICK;
        tick(s);
      }
      if (s.t >= SNAKE_TIME) {
        s.over = true;
        const order = [...s.sn].sort((a, b) => b.eaten - a.eaten);
        gameApi.log(`${order[0].name} won Snake Arena with ${order[0].eaten} apples`);
        setRows(order.map((sn) => ({ name: sn.name, id: sn.isUser ? undefined : sn.id, isUser: sn.isUser, color: sn.color, value: `${sn.eaten} apples` })));
      }
    }
    const cs = Math.floor(Math.min(w / SW, (h - 30) / SH));
    const ox = Math.floor((w - cs * SW) / 2);
    const oy = Math.floor((h - cs * SH) / 2) + 10;
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#0f0a1e";
    c.fillRect(ox, oy, cs * SW, cs * SH);
    c.strokeStyle = "rgba(168,85,247,0.1)";
    c.lineWidth = 1;
    for (let x = 0; x <= SW; x++) {
      c.beginPath();
      c.moveTo(ox + x * cs, oy);
      c.lineTo(ox + x * cs, oy + SH * cs);
      c.stroke();
    }
    for (let y = 0; y <= SH; y++) {
      c.beginPath();
      c.moveTo(ox, oy + y * cs);
      c.lineTo(ox + SW * cs, oy + y * cs);
      c.stroke();
    }
    c.strokeStyle = "#a855f7";
    c.lineWidth = 2;
    c.strokeRect(ox, oy, cs * SW, cs * SH);
    for (const [fx, fy] of s.food) {
      c.fillStyle = "#ef4444";
      c.beginPath();
      c.arc(ox + fx * cs + cs / 2, oy + fy * cs + cs / 2, cs * 0.36, 0, 7);
      c.fill();
      c.fillStyle = "#22c55e";
      c.fillRect(ox + fx * cs + cs / 2 - 1, oy + fy * cs + cs * 0.1, 2, cs * 0.2);
    }
    for (const sn of s.sn) {
      if (!sn.alive) continue;
      sn.body.forEach(([bx, by], i) => {
        c.fillStyle = sn.color;
        c.globalAlpha = i === 0 ? 1 : 0.85 - Math.min(0.4, i * 0.02);
        c.beginPath();
        c.roundRect(ox + bx * cs + 1, oy + by * cs + 1, cs - 2, cs - 2, i === 0 ? cs * 0.35 : cs * 0.25);
        c.fill();
      });
      c.globalAlpha = 1;
      const [hx, hy] = sn.body[0];
      c.fillStyle = "#0b0614";
      c.beginPath();
      c.arc(ox + hx * cs + cs * (0.5 + sn.dir[0] * 0.2 - sn.dir[1] * 0.18), oy + hy * cs + cs * (0.5 + sn.dir[1] * 0.2 - sn.dir[0] * 0.18), cs * 0.1, 0, 7);
      c.arc(ox + hx * cs + cs * (0.5 + sn.dir[0] * 0.2 + sn.dir[1] * 0.18), oy + hy * cs + cs * (0.5 + sn.dir[1] * 0.2 + sn.dir[0] * 0.18), cs * 0.1, 0, 7);
      c.fill();
      label(c, `${sn.name} · ${sn.eaten}`, ox + hx * cs + cs / 2, oy + hy * cs - 2, sn.isUser ? "#fff" : sn.color, 10);
    }
    c.fillStyle = "#fff";
    c.font = "800 13px Inter, sans-serif";
    c.textAlign = "center";
    c.fillText(`${Math.max(0, Math.ceil(SNAKE_TIME - s.t))}s · apples ${s.sn[0].eaten}${s.sn[0].alive ? "" : " · respawning…"}`, w / 2, 18);
  };
  const pad = (d: [number, number], icon: React.ReactNode) => <HoldBtn label={icon} onHold={(down) => down && setDir(d)} />;
  return (
    <GameShell title="Snake Arena" onExit={onExit} onRestart={reset}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y) => {
          const s = st.current;
          if (!s) return;
          if (t === "down") s.down = [x, y];
          else if (t === "up" && s.down) {
            const dx = x - s.down[0];
            const dy = y - s.down[1];
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 18) setDir(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
            s.down = null;
          }
        }}
      />
      <Banner text={banner} />
      <div className="absolute bottom-3 right-3 z-10 grid grid-cols-3 gap-1">
        <span />
        {pad([0, -1], <ArrowUp className="h-5 w-5" />)}
        <span />
        {pad([-1, 0], <ArrowLeft className="h-5 w-5" />)}
        {pad([0, 1], <ArrowDown className="h-5 w-5" />)}
        {pad([1, 0], <ArrowRight className="h-5 w-5" />)}
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Snake champion!" : `${rows?.[0]?.name ?? "AI"} ate the most`} subtitle="Most apples after 90 seconds" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= FLAPPY RACE ======================= */
interface Bird {
  id: string;
  name: string;
  color: string;
  y: number;
  vy: number;
  alive: boolean;
  dist: number;
  off: number;
  skill: number;
  err: number;
  errT: number;
  isUser?: boolean;
}
interface FlState {
  birds: Bird[];
  pipes: Array<{ x: number; gy: number; gap: number }>;
  x: number;
  speed: number;
  t: number;
  started: boolean;
  over: boolean;
  endT: number;
  logged: number;
}
const WH0 = 600;
const BIRD_X = 150;
const GOAL = 30000;

export function FlappyRace({ userName, onExit }: GameProps) {
  const keys = useKeys();
  const gameApi = useGame();
  const flap = useRef(false);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const st = useRef<FlState | null>(null);
  const reset = () => {
    const ais = roster(4, ["flash", "elina", "nextra", "marshmello"]);
    const offs = [0, -16, 16, -32, 32];
    const birds: Bird[] = [{ id: "user", name: userName || "You", color: "#ffffff", isUser: true }, ...ais.map((a) => ({ id: a.id, name: a.name, color: a.color, isUser: false }))].map((b, i) => ({
      ...b,
      y: 280 + i * 6,
      vy: 0,
      alive: true,
      dist: 0,
      off: offs[i] ?? 0,
      skill: [1, 0.62, 0.7, 0.78, 0.86][i] ?? 0.7,
      err: 0,
      errT: 0,
    }));
    const pipes: FlState["pipes"] = [];
    for (let i = 0; i < 6; i++) pipes.push({ x: 600 + i * 270, gy: rand(190, 410), gap: 185 });
    st.current = { birds, pipes, x: 0, speed: 190, t: 0, started: false, over: false, endT: 0, logged: 0 };
    setRows(null);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const finish = (s: FlState) => {
    if (s.over) return;
    s.over = true;
    for (const b of s.birds) if (b.alive) b.dist = s.x;
    const order = [...s.birds].sort((a, b) => b.dist - a.dist);
    gameApi.log(`${order[0].name} flew furthest in Flappy Race: ${Math.round(order[0].dist / 10)}m`);
    setTimeout(() => setRows(order.map((b) => ({ name: b.name, id: b.isUser ? undefined : b.id, isUser: b.isUser, color: b.color, value: `${Math.round(b.dist / 10)}m` }))), 600);
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    const sc = h / WH0;
    const wantFlap = flap.current || keys.current.has(" ") || keys.current.has("arrowup");
    flap.current = false;
    if (!s.started && wantFlap) s.started = true;
    if (s.started && !s.over) {
      s.t += dt;
      s.speed = 190 + s.t * 3;
      s.x += s.speed * dt;
      const last = s.pipes[s.pipes.length - 1];
      if (last.x < s.x + w / sc + 400) s.pipes.push({ x: last.x + 270, gy: rand(170, 430), gap: Math.max(125, 185 - s.t * 0.9) });
      while (s.pipes.length && s.pipes[0].x < s.x - 300) s.pipes.shift();
      for (const b of s.birds) {
        if (!b.alive) continue;
        const bx = s.x + BIRD_X + b.off;
        if (b.isUser) {
          if (wantFlap) b.vy = -430;
        } else {
          b.errT -= dt;
          if (b.errT <= 0) {
            b.err = rand(-1, 1) * (1 - b.skill) * 70;
            b.errT = rand(0.5, 1.4);
          }
          const next = s.pipes.find((p) => p.x + 62 > bx - 14) ?? s.pipes[0];
          if (b.y > next.gy + b.err + 16 && b.vy > -40) b.vy = -430;
        }
        b.vy += 1500 * dt;
        b.y += b.vy * dt;
        const hitPipe = s.pipes.some((p) => bx + 13 > p.x && bx - 13 < p.x + 62 && (b.y - 13 < p.gy - p.gap / 2 || b.y + 13 > p.gy + p.gap / 2));
        if (b.y < 0 || b.y > WH0 - 40 || hitPipe) {
          b.alive = false;
          b.dist = s.x;
          if (b.isUser || s.logged < 2) {
            s.logged++;
            gameApi.log(`${b.name} ${b.y > WH0 - 40 ? "hit the ground" : "crashed into a pipe"} at ${Math.round(s.x / 10)}m`);
          }
          beep(b.isUser ? 150 : 260, 0.15);
        }
      }
      const user = s.birds[0];
      if (!user.alive) s.endT += dt;
      if (s.endT > 1.4 || s.birds.every((b) => !b.alive) || s.x >= GOAL) finish(s);
    }
    const toX = (wx: number) => w * 0.3 + (wx - (s.x + BIRD_X)) * sc;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#1e1b4b");
    sky.addColorStop(1, "#7c3aed");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255,255,255,0.6)";
    for (let i = 0; i < 30; i++) c.fillRect((((i * 137 - s.x * 0.1) % w) + w) % w, (i * 71) % (h * 0.6), 2, 2);
    for (const p of s.pipes) {
      const x = toX(p.x);
      if (x < -80 || x > w + 80) continue;
      const pw = 62 * sc;
      c.fillStyle = "#22c55e";
      c.fillRect(x, 0, pw, (p.gy - p.gap / 2) * sc);
      c.fillRect(x, (p.gy + p.gap / 2) * sc, pw, h);
      c.fillStyle = "#15803d";
      c.fillRect(x - 4, (p.gy - p.gap / 2) * sc - 14, pw + 8, 14);
      c.fillRect(x - 4, (p.gy + p.gap / 2) * sc, pw + 8, 14);
    }
    c.fillStyle = "#3b0764";
    c.fillRect(0, (WH0 - 40) * sc, w, h);
    for (const b of [...s.birds].reverse()) {
      const x = toX(s.x + BIRD_X + b.off);
      const y = b.y * sc;
      c.save();
      c.globalAlpha = b.alive ? 1 : 0.35;
      c.translate(x, y);
      c.rotate(Math.max(-0.5, Math.min(1.1, b.vy / 700)));
      c.fillStyle = b.color;
      c.beginPath();
      c.ellipse(0, 0, 15 * sc + 4, 12 * sc + 3, 0, 0, 7);
      c.fill();
      c.strokeStyle = b.isUser ? "#facc15" : "#0b0614";
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = "#f97316";
      c.beginPath();
      c.moveTo(12 * sc + 3, 0);
      c.lineTo(22 * sc + 4, 3);
      c.lineTo(12 * sc + 3, 6);
      c.fill();
      c.fillStyle = "#0b0614";
      c.beginPath();
      c.arc(6 * sc + 2, -4, 2.5, 0, 7);
      c.fill();
      c.restore();
      if (b.alive) label(c, b.name, x, y - 18 * sc - 6, b.isUser ? "#fff" : b.color, 10);
    }
    c.fillStyle = "#fff";
    c.font = "800 14px Inter, sans-serif";
    c.textAlign = "center";
    c.fillText(s.started ? `${Math.round(s.x / 10)}m / ${GOAL / 10}m · alive ${s.birds.filter((b) => b.alive).length}/5` : "Tap / Space to start flapping!", w / 2, 26);
  };
  return (
    <GameShell title="Flappy Race" onExit={onExit} onRestart={reset}>
      <Stage onFrame={frame} onPointer={(t) => t === "down" && (flap.current = true)} />
      <div className="absolute bottom-4 right-4 z-10">
        <HoldBtn big label="FLAP" onHold={(d) => d && (flap.current = true)} className="!h-20 !w-20" />
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You flew furthest!" : `${rows?.[0]?.name ?? "AI"} wins the race`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= RPS LEAGUE ======================= */
const MOVES = ["rock", "paper", "scissors"] as const;
type Move = (typeof MOVES)[number];
const BEATS: Record<Move, Move> = { rock: "scissors", paper: "rock", scissors: "paper" };
const COUNTER: Record<Move, Move> = { rock: "paper", paper: "scissors", scissors: "rock" };
const EMO: Record<Move, string> = { rock: "✊", paper: "✋", scissors: "✌️" };
const STYLES = ["reads your favourite move", "copies your last move", "plays totally random", "beats your last move"];

export function RpsLeague({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opps] = useState(() => roster(4, ["jarvis", "solora", "sparco", "ness"]));
  const [mi, setMi] = useState(0);
  const [wins, setWins] = useState([0, 0]);
  const [hist, setHist] = useState<Move[]>([]);
  const [last, setLast] = useState<{ me: Move; ai: Move; res: "win" | "lose" | "draw"; n: number } | null>(null);
  const [table, setTable] = useState<Array<{ id: string; name: string; w: number; l: number }>>([]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const me = userName || "You";
  const aiMove = (strategy: number, h: Move[]): Move => {
    if (!h.length || strategy === 2) return pick([...MOVES]);
    if (strategy === 0) {
      const counts = MOVES.map((m) => h.filter((x) => x === m).length);
      const fav = MOVES[counts.indexOf(Math.max(...counts))];
      return Math.random() < 0.75 ? COUNTER[fav] : pick([...MOVES]);
    }
    if (strategy === 1) return Math.random() < 0.8 ? h[h.length - 1] : pick([...MOVES]);
    return Math.random() < 0.75 ? COUNTER[h[h.length - 1]] : pick([...MOVES]);
  };
  const finish = (nt: typeof table) => {
    const myWins = nt.filter((x) => x.w > x.l).length;
    gameApi.log(`${me} finished the RPS League winning ${myWins} of ${nt.length} matches`);
    setRows(
      [{ name: me, isUser: true, color: "#fff", value: `${myWins} match wins` }, ...nt.map((x) => ({ name: x.name, id: x.id, color: aiPlayer(x.id).color, value: `${x.l > x.w ? 1 : 0} match wins · ${x.l}–${x.w} vs you` }))].sort(
        (a, b) => parseInt(b.value) - parseInt(a.value),
      ),
    );
  };
  const play = (m: Move) => {
    if (busy || rows) return;
    const opp = opps[mi];
    const ai = aiMove(mi % 4, hist);
    const res = m === ai ? "draw" : BEATS[m] === ai ? "win" : "lose";
    setLast((l) => ({ me: m, ai, res, n: (l?.n ?? 0) + 1 }));
    setHist((h) => [...h, m]);
    beep(res === "win" ? 880 : res === "lose" ? 200 : 440, 0.12, "triangle");
    const nw = [...wins];
    if (res === "win") nw[0]++;
    if (res === "lose") nw[1]++;
    setWins(nw);
    if (nw[0] >= 3 || nw[1] >= 3) {
      setBusy(true);
      gameApi.log(`${nw[0] >= 3 ? me : opp.name} won the rock-paper-scissors match ${me} ${nw[0]}–${nw[1]} ${opp.name} (${opp.name} ${STYLES[mi % 4]})`);
      const nt = [...table, { id: opp.id, name: opp.name, w: nw[0], l: nw[1] }];
      setTable(nt);
      setTimeout(() => {
        setBusy(false);
        if (mi + 1 >= opps.length) finish(nt);
        else {
          setMi(mi + 1);
          setWins([0, 0]);
          setHist([]);
          setLast(null);
        }
      }, 1600);
    }
  };
  const reset = () => {
    setMi(0);
    setWins([0, 0]);
    setHist([]);
    setLast(null);
    setTable([]);
    setRows(null);
    setBusy(false);
  };
  const opp = opps[mi];
  return (
    <GameShell title="RPS League" onExit={onExit} onRestart={reset}>
      <div className="mx-auto flex h-full max-w-md flex-col items-center gap-4 overflow-y-auto p-4">
        <div className="flex gap-1.5">
          {opps.map((o, i) => {
            const done = table.find((x) => x.id === o.id);
            return (
              <div key={o.id} className={`flex flex-col items-center rounded-xl p-1.5 ${i === mi && !rows ? "bg-[var(--hover)] ring-1 ring-[var(--a1)]" : ""}`}>
                <ModelAvatar id={o.id} size={34} still />
                <span className="text-[10px] font-semibold">{o.name}</span>
                <span className="text-[10px] text-[var(--faint)]">{done ? (done.w > done.l ? "beaten ✓" : "lost") : i === mi ? "now" : "next"}</span>
              </div>
            );
          })}
        </div>
        <div className="og-card w-full p-4 text-center">
          <div className="text-xs text-[var(--muted)]">
            Match {mi + 1}/4 · {opp.name} {STYLES[mi % 4]}
          </div>
          <div className="mt-1 text-2xl font-black">
            {me} {wins[0]} – {wins[1]} {opp.name}
          </div>
          <div className="mt-3 flex items-center justify-center gap-6 text-6xl">
            <motion.span key={`m${last?.n ?? 0}`} initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}>
              {last ? EMO[last.me] : "❔"}
            </motion.span>
            <span className="text-base font-bold text-[var(--faint)]">vs</span>
            <motion.span key={`a${last?.n ?? 0}`} initial={{ scale: 0.3, rotate: 30 }} animate={{ scale: 1, rotate: 0 }}>
              {last ? EMO[last.ai] : "❔"}
            </motion.span>
          </div>
          <div className={`mt-2 text-sm font-bold ${last?.res === "win" ? "text-emerald-400" : last?.res === "lose" ? "text-rose-400" : "text-[var(--muted)]"}`}>
            {last ? (last.res === "win" ? "You win the round!" : last.res === "lose" ? `${opp.name} wins the round` : "Draw!") : "First to 3 wins the match"}
          </div>
        </div>
        <div className="grid w-full grid-cols-3 gap-2">
          {MOVES.map((m) => (
            <button key={m} disabled={busy || !!rows} onClick={() => play(m)} className="og-card flex flex-col items-center gap-1 py-4 text-5xl transition active:scale-95 disabled:opacity-50">
              {EMO[m]}
              <span className="text-xs font-semibold capitalize">{m}</span>
            </button>
          ))}
        </div>
      </div>
      <Results open={!!rows} title="League finished!" subtitle="Match wins across the league" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
