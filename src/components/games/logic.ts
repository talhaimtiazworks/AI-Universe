/* Shared pure game logic used by both the 2D and the 3D games. */

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randi = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/* ======================= LUDO ======================= */
export const LUDO_COLORS = ["#ef4444", "#22c55e", "#facc15", "#3b82f6"];
export const LUDO_NAMES = ["Red", "Green", "Yellow", "Blue"];
type RC = [number, number];
const seg = (r0: number, c0: number, dr: number, dc: number, n: number): RC[] => Array.from({ length: n }, (_, i) => [r0 + dr * i, c0 + dc * i] as RC);
export const LUDO_TRACK: RC[] = [
  ...seg(6, 1, 0, 1, 5),
  ...seg(5, 6, -1, 0, 6),
  [0, 7],
  [0, 8],
  ...seg(1, 8, 1, 0, 5),
  ...seg(6, 9, 0, 1, 6),
  [7, 14],
  [8, 14],
  ...seg(8, 13, 0, -1, 5),
  ...seg(9, 8, 1, 0, 6),
  [14, 7],
  [14, 6],
  ...seg(13, 6, -1, 0, 5),
  ...seg(8, 5, 0, -1, 6),
  [7, 0],
  [6, 0],
];
export const LUDO_START = [0, 13, 26, 39];
export const LUDO_SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_HOME: RC[][] = [seg(7, 1, 0, 1, 5), seg(1, 7, 1, 0, 5), seg(7, 13, 0, -1, 5), seg(13, 7, -1, 0, 5)];
const BASE_ORIGIN: RC[] = [
  [0, 0],
  [0, 9],
  [9, 9],
  [9, 0],
];
export const LUDO_BASE: RC[][] = BASE_ORIGIN.map(([r, c]) => [
  [r + 1.5, c + 1.5],
  [r + 1.5, c + 3.5],
  [r + 3.5, c + 1.5],
  [r + 3.5, c + 3.5],
]);
export interface LudoState {
  tokens: number[][]; // [color][token] progress: -1 base, 0..50 track, 51..55 home, 56 finished
  turn: number;
  winner: number;
}
export const ludoNew = (): LudoState => ({ tokens: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), turn: 0, winner: -1 });
export const ludoTrackIndex = (color: number, p: number) => (LUDO_START[color] + p) % 52;
/** cell (row, col) of a token; fractional for base spots */
export function ludoCell(color: number, p: number, t: number): RC {
  if (p < 0) return LUDO_BASE[color][t];
  if (p <= 50) return LUDO_TRACK[ludoTrackIndex(color, p)];
  if (p <= 55) return LUDO_HOME[color][p - 51];
  return [7, 7];
}
export const ludoMovable = (s: LudoState, color: number, die: number) =>
  s.tokens[color].map((p, i) => ((p < 0 && die === 6) || (p >= 0 && p + die <= 56) ? i : -1)).filter((i) => i >= 0);
export function ludoMove(s: LudoState, color: number, t: number, die: number): { state: LudoState; captured: boolean; finished: boolean; extra: boolean } {
  const tokens = s.tokens.map((x) => [...x]);
  const p = tokens[color][t];
  const np = p < 0 ? 0 : p + die;
  tokens[color][t] = np;
  let captured = false;
  if (np <= 50) {
    const idx = ludoTrackIndex(color, np);
    if (!LUDO_SAFE.has(idx)) {
      for (let c = 0; c < 4; c++) {
        if (c === color) continue;
        tokens[c] = tokens[c].map((q) => {
          if (q >= 0 && q <= 50 && ludoTrackIndex(c, q) === idx) {
            captured = true;
            return -1;
          }
          return q;
        });
      }
    }
  }
  const finished = np === 56;
  const won = tokens[color].every((q) => q === 56);
  return { state: { tokens, turn: s.turn, winner: won ? color : s.winner }, captured, finished, extra: die === 6 || captured || finished };
}
function danger(s: LudoState, color: number, p: number) {
  if (p < 0 || p > 50) return false;
  const idx = ludoTrackIndex(color, p);
  if (LUDO_SAFE.has(idx)) return false;
  for (let c = 0; c < 4; c++) {
    if (c === color) continue;
    for (const q of s.tokens[c]) {
      if (q < 0 || q > 50) continue;
      const qi = ludoTrackIndex(c, q);
      const d = (idx - qi + 52) % 52;
      if (d >= 1 && d <= 6) return true;
    }
  }
  return false;
}
export function ludoAiPick(s: LudoState, color: number, die: number): number {
  const opts = ludoMovable(s, color, die);
  let best = opts[0] ?? -1;
  let bestScore = -1e9;
  for (const t of opts) {
    const p = s.tokens[color][t];
    const r = ludoMove(s, color, t, die);
    const np = r.state.tokens[color][t];
    let sc = np * 0.5;
    if (r.captured) sc += 100;
    if (r.finished) sc += 80;
    if (p < 0) sc += 60;
    if (np > 50 && p <= 50) sc += 40;
    if (np <= 50 && LUDO_SAFE.has(ludoTrackIndex(color, np))) sc += 20;
    if (danger(s, color, p)) sc += 30;
    if (danger(r.state, color, np)) sc -= 25;
    sc += Math.random() * 4;
    if (sc > bestScore) {
      bestScore = sc;
      best = t;
    }
  }
  return best;
}

/* ======================= SNAKES & LADDERS ======================= */
export const SNAKES: Record<number, number> = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
export const LADDERS: Record<number, number> = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
/** board cell → screen [row from top, col] */
export function snakeCell(n: number): RC {
  const k = Math.max(1, Math.min(100, n)) - 1;
  const r = Math.floor(k / 10);
  let c = k % 10;
  if (r % 2 === 1) c = 9 - c;
  return [9 - r, c];
}
export function snakeStep(pos: number, die: number): { path: number[]; final: number; jump?: "snake" | "ladder" } {
  const path: number[] = [];
  let p = pos;
  for (let i = 0; i < die; i++) {
    p = p + 1 > 100 ? p - 1 : p + 1;
    path.push(p);
  }
  if (pos + die > 100) {
    const over = pos + die - 100;
    p = 100 - over;
  }
  if (SNAKES[p]) return { path, final: SNAKES[p], jump: "snake" };
  if (LADDERS[p]) return { path, final: LADDERS[p], jump: "ladder" };
  return { path, final: p };
}

/* ======================= BUBBLE MATCH ======================= */
export type BGrid = number[][]; // [row][col], -1 empty
export const BUBBLE_COLORS = ["#f472b6", "#a855f7", "#22d3ee", "#34d399", "#facc15", "#60a5fa"];
export const bubbleNew = (rows: number, cols: number, colors: number): BGrid => Array.from({ length: rows }, () => Array.from({ length: cols }, () => randi(0, colors - 1)));
export function bubbleCluster(g: BGrid, r: number, c: number): Array<[number, number]> {
  const col = g[r]?.[c];
  if (col === undefined || col < 0) return [];
  const seen = new Set<string>([`${r},${c}`]);
  const out: Array<[number, number]> = [];
  const q: Array<[number, number]> = [[r, c]];
  while (q.length) {
    const [y, x] = q.pop() as [number, number];
    out.push([y, x]);
    for (const [dy, dx] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const ny = y + dy;
      const nx = x + dx;
      const k = `${ny},${nx}`;
      if (!seen.has(k) && g[ny]?.[nx] === col) {
        seen.add(k);
        q.push([ny, nx]);
      }
    }
  }
  return out;
}
export function bubblePop(g: BGrid, cells: Array<[number, number]>): BGrid {
  const rows = g.length;
  const cols = g[0]?.length ?? 0;
  const n = g.map((row) => [...row]);
  for (const [r, c] of cells) n[r][c] = -1;
  const colsArr: number[][] = [];
  for (let c = 0; c < cols; c++) {
    const stack = [];
    for (let r = rows - 1; r >= 0; r--) if (n[r][c] >= 0) stack.push(n[r][c]);
    if (stack.length) colsArr.push(stack);
  }
  const out: BGrid = Array.from({ length: rows }, () => Array(cols).fill(-1));
  colsArr.forEach((stack, c) => stack.forEach((v, i) => (out[rows - 1 - i][c] = v)));
  return out;
}
export function bubbleClusters(g: BGrid): Array<Array<[number, number]>> {
  const seen = new Set<string>();
  const out: Array<Array<[number, number]>> = [];
  g.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v < 0 || seen.has(`${r},${c}`)) return;
      const cl = bubbleCluster(g, r, c);
      cl.forEach(([y, x]) => seen.add(`${y},${x}`));
      if (cl.length >= 2) out.push(cl);
    }),
  );
  return out;
}
export const bubbleScore = (n: number) => n * (n - 1);
export function bubbleAiPick(g: BGrid, level: "easy" | "medium" | "hard"): Array<[number, number]> | null {
  const cl = bubbleClusters(g);
  if (!cl.length) return null;
  if (level === "easy") return pick(cl);
  const sorted = [...cl].sort((a, b) => b.length - a.length);
  if (level === "medium") return Math.random() < 0.7 ? sorted[0] : pick(cl);
  let best = sorted[0];
  let bestV = -1e9;
  for (const c of sorted.slice(0, 12)) {
    const next = bubblePop(g, c);
    const reply = bubbleClusters(next).reduce((m, x) => Math.max(m, x.length), 0);
    const v = bubbleScore(c.length) - 0.6 * bubbleScore(reply);
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best;
}

/* ======================= CARROM PHYSICS ======================= */
export interface Disc {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  kind: "striker" | "white" | "black" | "queen";
  in: boolean;
}
export const carromMargin = (S: number) => S * 0.045;
export const carromPocketR = (S: number) => S * 0.05;
export const carromPockets = (S: number): RC[] => {
  const m = carromMargin(S) + carromPocketR(S) * 0.55;
  return [
    [m, m],
    [S - m, m],
    [m, S - m],
    [S - m, S - m],
  ];
};
export const carromBaseline = (S: number, side: "bottom" | "top") => (side === "bottom" ? S * 0.8 : S * 0.2);
export function carromSetup(S: number): Disc[] {
  const r = S * 0.022;
  const cx = S / 2;
  const cy = S / 2;
  const d: Disc[] = [{ x: cx, y: carromBaseline(S, "bottom"), vx: 0, vy: 0, r: r * 1.35, m: 1.6, kind: "striker", in: false }];
  d.push({ x: cx, y: cy, vx: 0, vy: 0, r, m: 1, kind: "queen", in: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    d.push({ x: cx + Math.cos(a) * r * 2.05, y: cy + Math.sin(a) * r * 2.05, vx: 0, vy: 0, r, m: 1, kind: i % 2 ? "black" : "white", in: false });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    d.push({ x: cx + Math.cos(a) * r * 4.1, y: cy + Math.sin(a) * r * 4.1, vx: 0, vy: 0, r, m: 1, kind: i % 2 ? "white" : "black", in: false });
  }
  return d;
}
export const carromMoving = (d: Disc[]) => d.some((b) => !b.in && Math.hypot(b.vx, b.vy) > 0.5);
/** advances physics; returns discs pocketed during this step */
export function carromStep(d: Disc[], dt: number, S: number): Disc[] {
  const pocketed: Disc[] = [];
  const m = carromMargin(S);
  const pr = carromPocketR(S);
  const pockets = carromPockets(S);
  const sub = 4;
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const b of d) {
      if (b.in) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      const f = Math.pow(0.32, h);
      b.vx *= f;
      b.vy *= f;
      if (Math.hypot(b.vx, b.vy) < S * 0.004) {
        b.vx = 0;
        b.vy = 0;
      }
      if (b.x - b.r < m) {
        b.x = m + b.r;
        b.vx = Math.abs(b.vx) * 0.78;
      }
      if (b.x + b.r > S - m) {
        b.x = S - m - b.r;
        b.vx = -Math.abs(b.vx) * 0.78;
      }
      if (b.y - b.r < m) {
        b.y = m + b.r;
        b.vy = Math.abs(b.vy) * 0.78;
      }
      if (b.y + b.r > S - m) {
        b.y = S - m - b.r;
        b.vy = -Math.abs(b.vy) * 0.78;
      }
      for (const [px, py] of pockets) {
        if (Math.hypot(b.x - px, b.y - py) < pr) {
          b.in = true;
          b.vx = 0;
          b.vy = 0;
          pocketed.push(b);
          break;
        }
      }
    }
    for (let i = 0; i < d.length; i++) {
      const a = d[i];
      if (a.in) continue;
      for (let j = i + 1; j < d.length; j++) {
        const b = d[j];
        if (b.in) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (dist > 0 && dist < min) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (min - dist) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel > 0) {
            const imp = (2 * rel) / (a.m + b.m) * 0.95;
            a.vx -= imp * b.m * nx;
            a.vy -= imp * b.m * ny;
            b.vx += imp * a.m * nx;
            b.vy += imp * a.m * ny;
          }
        }
      }
    }
  }
  return pocketed;
}
function segBlocked(d: Disc[], ax: number, ay: number, bx: number, by: number, skip: Disc[], pad: number) {
  const L = Math.hypot(bx - ax, by - ay) || 1;
  for (const o of d) {
    if (o.in || skip.includes(o)) continue;
    const t = clamp(((o.x - ax) * (bx - ax) + (o.y - ay) * (by - ay)) / (L * L), 0, 1);
    if (Math.hypot(ax + (bx - ax) * t - o.x, ay + (by - ay) * t - o.y) < o.r + pad) return true;
  }
  return false;
}
/** AI aiming: picks a coin & pocket, computes the ghost-ball contact point and a striker position on its baseline */
export function carromAiShot(d: Disc[], S: number, side: "bottom" | "top", skill: number): { x: number; vx: number; vy: number } {
  const striker = d[0];
  const by = carromBaseline(S, side);
  let best: { x: number; vx: number; vy: number; score: number } | null = null;
  for (const coin of d.slice(1)) {
    if (coin.in) continue;
    for (const [px, py] of carromPockets(S)) {
      const dx = px - coin.x;
      const dy = py - coin.y;
      const dl = Math.hypot(dx, dy);
      const ux = dx / dl;
      const uy = dy / dl;
      const gx = coin.x - ux * (coin.r + striker.r);
      const gy = coin.y - uy * (coin.r + striker.r);
      for (let k = 0; k <= 8; k++) {
        const sx = S * (0.27 + 0.46 * (k / 8));
        const ax = gx - sx;
        const ay = gy - by;
        const al = Math.hypot(ax, ay);
        if (al < striker.r * 2) continue;
        const cos = (ax * ux + ay * uy) / al;
        if (cos < 0.25) continue;
        if (segBlocked(d, sx, by, gx, gy, [striker, coin], striker.r) || segBlocked(d, coin.x, coin.y, px, py, [coin, striker], coin.r * 0.6)) continue;
        const score = cos * 2 - dl / S - al / S * 0.5 + (coin.kind === "queen" ? 0.3 : 0);
        if (!best || score > best.score) {
          const speed = S * (1.5 + (al + dl) / S * 1.6);
          best = { x: sx, vx: (ax / al) * speed, vy: (ay / al) * speed, score };
        }
      }
    }
  }
  const err = (1 - skill) * 0.14;
  if (!best) {
    const sx = S * (0.35 + Math.random() * 0.3);
    const ax = S / 2 - sx;
    const ay = S / 2 - by;
    const al = Math.hypot(ax, ay);
    return { x: sx, vx: (ax / al) * S * 2.6, vy: (ay / al) * S * 2.6 };
  }
  const ang = Math.atan2(best.vy, best.vx) + rand(-err, err);
  const sp = Math.hypot(best.vx, best.vy) * rand(0.92, 1.08);
  return { x: best.x, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp };
}

/* ======================= SUDOKU ======================= */
export function sudoku(holes = 45): { solution: number[][]; puzzle: number[][] } {
  const b = 3;
  const pattern = (r: number, c: number) => (b * (r % b) + Math.floor(r / b) + c) % 9;
  const g3 = [0, 1, 2];
  const rows = shuffle(g3).flatMap((g) => shuffle(g3).map((r) => g * b + r));
  const cols = shuffle(g3).flatMap((g) => shuffle(g3).map((c) => g * b + c));
  const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const solution = rows.map((r) => cols.map((c) => nums[pattern(r, c)]));
  const puzzle = solution.map((row) => [...row]);
  shuffle(Array.from({ length: 81 }, (_, i) => i))
    .slice(0, holes)
    .forEach((i) => (puzzle[Math.floor(i / 9)][i % 9] = 0));
  return { solution, puzzle };
}

/* ======================= MAZE ======================= */
/** returns a (2h+1) x (2w+1) grid, 1 = wall */
export function maze(w: number, h: number): number[][] {
  const g = Array.from({ length: h * 2 + 1 }, () => Array(w * 2 + 1).fill(1));
  const stack: RC[] = [[0, 0]];
  const seen = new Set(["0,0"]);
  g[1][1] = 0;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const nb = shuffle<RC>([
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]).filter(([y, x]) => y >= 0 && x >= 0 && y < h && x < w && !seen.has(`${y},${x}`));
    if (!nb.length) {
      stack.pop();
      continue;
    }
    const [y, x] = nb[0];
    seen.add(`${y},${x}`);
    g[y * 2 + 1][x * 2 + 1] = 0;
    g[r + y + 1][c + x + 1] = 0;
    stack.push([y, x]);
  }
  for (let i = 0; i < w * h * 0.12; i++) {
    const y = randi(1, h * 2 - 1);
    const x = randi(1, w * 2 - 1);
    if ((y + x) % 2 === 1) g[y][x] = 0;
  }
  return g;
}
/** BFS path on a 0/1 grid */
export function bfs(g: number[][], from: RC, to: RC): RC[] {
  const key = (r: number, c: number) => r * 1000 + c;
  const prev = new Map<number, number>();
  const q: RC[] = [from];
  prev.set(key(from[0], from[1]), -1);
  while (q.length) {
    const [r, c] = q.shift() as RC;
    if (r === to[0] && c === to[1]) break;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + dr;
      const nc = c + dc;
      if (g[nr]?.[nc] === 0 && !prev.has(key(nr, nc))) {
        prev.set(key(nr, nc), key(r, c));
        q.push([nr, nc]);
      }
    }
  }
  const path: RC[] = [];
  let k = key(to[0], to[1]);
  if (!prev.has(k)) return [];
  while (k !== -1) {
    path.unshift([Math.floor(k / 1000), k % 1000]);
    k = prev.get(k) as number;
  }
  return path;
}

/* ======================= TRIVIA ======================= */
export interface Question {
  q: string;
  a: string[];
  c: number;
}
export const TRIVIA_BANK: Question[] = [
  { q: "Which planet is known as the Red Planet?", a: ["Venus", "Mars", "Jupiter", "Mercury"], c: 1 },
  { q: "What is the largest ocean on Earth?", a: ["Atlantic", "Indian", "Pacific", "Arctic"], c: 2 },
  { q: "How many sides does a hexagon have?", a: ["5", "6", "7", "8"], c: 1 },
  { q: "Which language runs in web browsers natively?", a: ["Python", "C++", "JavaScript", "Java"], c: 2 },
  { q: "What gas do plants absorb from the air?", a: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], c: 2 },
  { q: "Who painted the Mona Lisa?", a: ["Van Gogh", "Picasso", "Da Vinci", "Monet"], c: 2 },
  { q: "What is the capital of Japan?", a: ["Seoul", "Tokyo", "Beijing", "Osaka"], c: 1 },
  { q: "How many players are on a football (soccer) team on the field?", a: ["9", "10", "11", "12"], c: 2 },
  { q: "What is H2O commonly called?", a: ["Salt", "Water", "Hydrogen", "Ozone"], c: 1 },
  { q: "Which is the fastest land animal?", a: ["Lion", "Cheetah", "Horse", "Leopard"], c: 1 },
  { q: "What does CPU stand for?", a: ["Central Processing Unit", "Computer Power Unit", "Core Program Utility", "Central Print Unit"], c: 0 },
  { q: "Which country has the pyramids of Giza?", a: ["Mexico", "Egypt", "Peru", "Iraq"], c: 1 },
  { q: "What is 12 × 12?", a: ["124", "132", "144", "154"], c: 2 },
  { q: "Which is the largest mammal?", a: ["Elephant", "Blue whale", "Giraffe", "Orca"], c: 1 },
  { q: "In which sport is a 'googly' bowled?", a: ["Baseball", "Cricket", "Tennis", "Golf"], c: 1 },
  { q: "What is the boiling point of water at sea level (°C)?", a: ["90", "100", "110", "120"], c: 1 },
];

/* ======================= FINDER / HIDDEN OBJECTS ======================= */
export const OBJECTS: Array<{ e: string; name: string; hint: string }> = [
  { e: "🍎", name: "apple", hint: "a shiny red fruit that keeps doctors away" },
  { e: "🚀", name: "rocket", hint: "it blasts off to space with fire under it" },
  { e: "🎸", name: "guitar", hint: "six strings and a lot of rock'n'roll" },
  { e: "⚽", name: "football", hint: "round, black & white, and loves goals" },
  { e: "🐱", name: "cat", hint: "it purrs, meows and knocks things off tables" },
  { e: "🌵", name: "cactus", hint: "a spiky plant that loves the desert" },
  { e: "🎩", name: "top hat", hint: "magicians pull rabbits out of it" },
  { e: "🔑", name: "key", hint: "small, metal, and opens doors" },
  { e: "🍩", name: "donut", hint: "a sweet ring with a hole in the middle" },
  { e: "🦋", name: "butterfly", hint: "it was a caterpillar once" },
  { e: "⏰", name: "alarm clock", hint: "it rings when you want to keep sleeping" },
  { e: "🎈", name: "balloon", hint: "full of air and floats at parties" },
  { e: "🐢", name: "turtle", hint: "slow, wise and carries its house" },
  { e: "🍕", name: "pizza", hint: "a cheesy triangle slice" },
  { e: "🎧", name: "headphones", hint: "they bring music straight to your ears" },
  { e: "🌙", name: "moon", hint: "it glows in the night sky" },
  { e: "🦄", name: "unicorn", hint: "a magical horse with one horn" },
  { e: "📷", name: "camera", hint: "it captures moments with a click" },
  { e: "🍦", name: "ice cream", hint: "a cold sweet treat in a cone" },
  { e: "🐙", name: "octopus", hint: "eight arms under the sea" },
  { e: "🎁", name: "gift", hint: "wrapped box with a surprise inside" },
  { e: "🚲", name: "bicycle", hint: "two wheels and pedals" },
  { e: "🧲", name: "magnet", hint: "it pulls metal towards it" },
  { e: "🍄", name: "mushroom", hint: "grows in forests and has a cap" },
  { e: "🐧", name: "penguin", hint: "a bird that can't fly but loves ice" },
  { e: "🕶️", name: "sunglasses", hint: "cool eyes on a sunny day" },
  { e: "🍓", name: "strawberry", hint: "red, sweet, with seeds outside" },
  { e: "🦊", name: "fox", hint: "clever orange animal with a bushy tail" },
  { e: "🎲", name: "dice", hint: "six faces of luck" },
  { e: "💎", name: "diamond", hint: "the hardest sparkling gem" },
  { e: "🐝", name: "bee", hint: "buzzes and makes honey" },
  { e: "🎺", name: "trumpet", hint: "a shiny brass instrument" },
];
