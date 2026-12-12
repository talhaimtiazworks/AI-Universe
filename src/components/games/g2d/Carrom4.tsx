"use client";

import { useEffect, useRef, useState } from "react";
import { GameShell, Results, Stage, beep, colorOf, roster, useGame, userPlayer, type GameProps, type Player, type ResultRow } from "../kit";
import { carromMargin, carromMoving, carromPocketR, carromPockets, carromSetup, carromStep, clamp, rand, type Disc } from "../logic";

const S = 1000;
type Side = 0 | 1 | 2 | 3; // 0 bottom (you) · 1 right · 2 top · 3 left
const MAX_TURNS = 64;

/** point on a player's baseline, t = 0 (red end) … 1 (black end) */
function basePos(side: Side, t: number) {
  const a = S * (0.27 + 0.46 * clamp(t, 0, 1));
  if (side === 0) return { x: a, y: S * 0.8 };
  if (side === 1) return { x: S * 0.8, y: S - a };
  if (side === 2) return { x: S - a, y: S * 0.2 };
  return { x: S * 0.2, y: a };
}
function baseT(side: Side, x: number, y: number) {
  const a = side === 0 ? x : side === 1 ? S - y : side === 2 ? S - x : y;
  return clamp((a / S - 0.27) / 0.46, 0, 1);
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
/** AI aiming from any of the 4 baselines (ghost-ball method) */
function aiShot(d: Disc[], side: Side, skill: number) {
  const striker = d[0];
  let best: { t: number; vx: number; vy: number; score: number } | null = null;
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
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const sp = basePos(side, t);
        if (d.slice(1).some((o) => !o.in && Math.hypot(o.x - sp.x, o.y - sp.y) < o.r + striker.r + 2)) continue;
        const ax = gx - sp.x;
        const ay = gy - sp.y;
        const al = Math.hypot(ax, ay);
        if (al < striker.r * 2) continue;
        const cos = (ax * ux + ay * uy) / al;
        if (cos < 0.3) continue;
        if (segBlocked(d, sp.x, sp.y, gx, gy, [striker, coin], striker.r) || segBlocked(d, coin.x, coin.y, px, py, [coin, striker], coin.r * 0.6)) continue;
        const score = cos * 2 - dl / S - (al / S) * 0.5 + (coin.kind === "queen" ? 0.35 : 0);
        if (!best || score > best.score) {
          const speed = S * (1.5 + ((al + dl) / S) * 1.6);
          best = { t, vx: (ax / al) * speed, vy: (ay / al) * speed, score };
        }
      }
    }
  }
  if (!best) {
    const t = rand(0.2, 0.8);
    const sp = basePos(side, t);
    const ax = S / 2 - sp.x;
    const ay = S / 2 - sp.y;
    const al = Math.hypot(ax, ay);
    return { t, vx: (ax / al) * S * 2.6, vy: (ay / al) * S * 2.6 };
  }
  const err = (1 - skill) * 0.14;
  const ang = Math.atan2(best.vy, best.vx) + rand(-err, err);
  const sp = Math.hypot(best.vx, best.vy) * rand(0.92, 1.08);
  return { t: best.t, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp };
}

function arrowHead(c: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - Math.cos(ang - 0.45) * size, y - Math.sin(ang - 0.45) * size);
  c.moveTo(x, y);
  c.lineTo(x - Math.cos(ang + 0.45) * size, y - Math.sin(ang + 0.45) * size);
  c.stroke();
}

/** classic carrom board — same style as the reference picture */
function drawBoard(c: CanvasRenderingContext2D, ox: number, oy: number, size: number) {
  const k = size / S;
  const P = (v: number) => v * k;
  const fr = c.createLinearGradient(ox, 0, ox + size, 0);
  fr.addColorStop(0, "#d9a777");
  fr.addColorStop(0.25, "#cc9364");
  fr.addColorStop(0.26, "#c88d5d");
  fr.addColorStop(0.74, "#c88d5d");
  fr.addColorStop(0.75, "#bb8152");
  fr.addColorStop(1, "#b37a4b");
  c.fillStyle = fr;
  c.beginPath();
  c.roundRect(ox, oy, size, size, P(10));
  c.fill();
  const m = P(carromMargin(S));
  const inner = size - 2 * m;
  c.fillStyle = "#e2bd94";
  c.fillRect(ox + m, oy + m, inner, inner);
  c.strokeStyle = "#8f6238";
  c.lineWidth = Math.max(1, P(2.2));
  c.strokeRect(ox + m, oy + m, inner, inner);
  for (const [px, py] of carromPockets(S)) {
    c.fillStyle = "#1f0e06";
    c.beginPath();
    c.arc(ox + P(px), oy + P(py), P(carromPocketR(S)) * 0.95, 0, 7);
    c.fill();
  }
  const ink = "#2a1a0e";
  c.strokeStyle = ink;
  c.lineWidth = Math.max(1, P(2.4));
  const r = 30;
  for (const side of [0, 1, 2, 3] as Side[]) {
    const a = basePos(side, 0);
    const b = basePos(side, 1);
    const horiz = side === 0 || side === 2;
    c.beginPath();
    for (const off of [-r, r]) {
      c.moveTo(ox + P(a.x + (horiz ? 0 : off)), oy + P(a.y + (horiz ? off : 0)));
      c.lineTo(ox + P(b.x + (horiz ? 0 : off)), oy + P(b.y + (horiz ? off : 0)));
    }
    c.stroke();
    for (const [pt, col] of [
      [a, "#d61f1f"],
      [b, "#2b2b2b"],
    ] as const) {
      c.fillStyle = "#e2bd94";
      c.beginPath();
      c.arc(ox + P(pt.x), oy + P(pt.y), P(r), 0, 7);
      c.fill();
      c.stroke();
      c.fillStyle = col;
      c.beginPath();
      c.arc(ox + P(pt.x), oy + P(pt.y), P(r * 0.76), 0, 7);
      c.fill();
    }
  }
  c.lineWidth = Math.max(1, P(2));
  for (const [px, py] of carromPockets(S)) {
    const dx = S / 2 - px;
    const dy = S / 2 - py;
    const l = Math.hypot(dx, dy);
    const ux = dx / l;
    const uy = dy / l;
    const sx = px + ux * 78;
    const sy = py + uy * 78;
    const ex = px + ux * 250;
    const ey = py + uy * 250;
    const ang = Math.atan2(uy, ux);
    c.beginPath();
    c.moveTo(ox + P(sx), oy + P(sy));
    c.lineTo(ox + P(ex), oy + P(ey));
    c.stroke();
    arrowHead(c, ox + P(ex), oy + P(ey), ang, P(14));
    const cx = ox + P(ex + ux * 16);
    const cy = oy + P(ey + uy * 16);
    const rot = ang + Math.PI / 2;
    c.beginPath();
    c.ellipse(cx, cy, P(34), P(20), rot, 0.3 * Math.PI, 1.7 * Math.PI);
    c.stroke();
    for (const th of [0.3 * Math.PI, 1.7 * Math.PI]) {
      const ex2 = Math.cos(th) * P(34);
      const ey2 = Math.sin(th) * P(20);
      const px2 = cx + ex2 * Math.cos(rot) - ey2 * Math.sin(rot);
      const py2 = cy + ex2 * Math.sin(rot) + ey2 * Math.cos(rot);
      const tx = -Math.sin(th) * P(34);
      const ty = Math.cos(th) * P(20);
      const tang = Math.atan2(tx * Math.sin(rot) + ty * Math.cos(rot), tx * Math.cos(rot) - ty * Math.sin(rot)) + (th < Math.PI ? Math.PI : 0);
      arrowHead(c, px2, py2, tang, P(9));
    }
  }
  const cxp = ox + size / 2;
  const cyp = oy + size / 2;
  c.strokeStyle = "#c81e1e";
  c.lineWidth = P(13);
  c.beginPath();
  c.arc(cxp, cyp, P(118), 0, 7);
  c.stroke();
  c.lineWidth = Math.max(1, P(3));
  c.beginPath();
  c.arc(cxp, cyp, P(102), 0, 7);
  c.stroke();
  const tri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.lineTo(x3, y3);
    c.closePath();
    c.fill();
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const long = i % 2 === 0;
    const len = P(long ? 92 : 62);
    const wdt = P(long ? 13 : 10);
    const tx = cxp + Math.cos(a) * len;
    const ty = cyp + Math.sin(a) * len;
    c.fillStyle = "#1f1f1f";
    tri(cxp, cyp, cxp + Math.cos(a - Math.PI / 2) * wdt, cyp + Math.sin(a - Math.PI / 2) * wdt, tx, ty);
    c.fillStyle = long ? "#c81e1e" : "#2b2b2b";
    tri(cxp, cyp, cxp + Math.cos(a + Math.PI / 2) * wdt, cyp + Math.sin(a + Math.PI / 2) * wdt, tx, ty);
  }
  c.fillStyle = "#1f1f1f";
  c.beginPath();
  c.arc(cxp, cyp, P(15), 0, 7);
  c.fill();
}

interface St {
  d: Disc[];
  turn: Side;
  score: number[];
  shooting: boolean;
  drag: boolean;
  aim: null | { x: number; y: number };
  got: number;
  foul: boolean;
  placing: boolean;
  turns: number;
  over: boolean;
}

export function Carrom4({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [players] = useState<Player[]>(() => [userPlayer(userName), ...roster(3, ["clexsa", "jarvis", "solora"])]);
  const skills = useRef([1, 0.66, 0.74, 0.82]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [msg, setMsg] = useState("Your turn — slide the striker on your baseline, then drag back & release");
  const st = useRef<St>({ d: carromSetup(S), turn: 0, score: [0, 0, 0, 0], shooting: false, drag: false, aim: null, got: 0, foul: false, placing: true, turns: 0, over: false });
  const geom = (w: number, h: number) => {
    const size = Math.max(200, Math.min(w, h) - 64);
    return { size, ox: (w - size) / 2, oy: (h - size) / 2, k: size / S };
  };
  const placeStriker = (side: Side, t: number) => {
    const s = st.current;
    const striker = s.d[0];
    for (const dt of [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2, 0.3, -0.3]) {
      const p = basePos(side, t + dt);
      if (!s.d.slice(1).some((o) => !o.in && Math.hypot(o.x - p.x, o.y - p.y) < o.r + striker.r + 2)) {
        striker.x = p.x;
        striker.y = p.y;
        return;
      }
    }
    const p = basePos(side, t);
    striker.x = p.x;
    striker.y = p.y;
  };
  const finish = () => {
    const s = st.current;
    if (s.over) return;
    s.over = true;
    const order = [0, 1, 2, 3].sort((a, b) => s.score[b] - s.score[a]);
    gameApi.log(`${players[order[0]].name} won the 4-player carrom game with ${s.score[order[0]]} points`);
    setRows(order.map((i) => ({ name: players[i].name, id: players[i].isUser ? undefined : players[i].id, isUser: players[i].isUser, color: players[i].isUser ? "#ffffff" : colorOf(players[i].id), value: `${s.score[i]} pts` })));
  };
  const aiTurn = () => {
    const s = st.current;
    if (s.over || s.turn === 0) return;
    const side = s.turn;
    setMsg(`${players[side].name} is aiming…`);
    const shot = aiShot(s.d, side, skills.current[side]);
    placeStriker(side, shot.t);
    setTimeout(() => {
      if (st.current.over) return;
      s.d[0].vx = shot.vx;
      s.d[0].vy = shot.vy;
      s.shooting = true;
      s.placing = false;
      beep(330, 0.05);
    }, 700);
  };
  const endTurn = () => {
    const s = st.current;
    const striker = s.d[0];
    if (striker.in) {
      striker.in = false;
      s.score[s.turn] = Math.max(0, s.score[s.turn] - 1);
      s.foul = true;
      gameApi.log(`${players[s.turn].name} pocketed the striker — foul, −1`);
    }
    s.turns++;
    if (!s.d.slice(1).some((x) => !x.in) || s.turns >= MAX_TURNS) return finish();
    if (!(s.got > 0 && !s.foul)) s.turn = ((s.turn + 1) % 4) as Side;
    s.got = 0;
    s.foul = false;
    striker.vx = 0;
    striker.vy = 0;
    placeStriker(s.turn, 0.5);
    s.placing = true;
    if (s.turn === 0) setMsg("Your turn — slide the striker, then drag back & release");
    else setTimeout(aiTurn, 800);
  };
  const reset = () => {
    st.current = { d: carromSetup(S), turn: 0, score: [0, 0, 0, 0], shooting: false, drag: false, aim: null, got: 0, foul: false, placing: true, turns: 0, over: false };
    setRows(null);
    setMsg("Your turn — slide the striker on your baseline, then drag back & release");
  };
  useEffect(() => {
    gameApi.log(`${players.map((p) => p.name).join(", ")} sat down for a 4-player carrom game`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (s.shooting) {
      for (const p of carromStep(s.d, dt, S)) {
        if (p.kind === "striker") continue;
        s.score[s.turn] += p.kind === "queen" ? 3 : 1;
        s.got++;
        beep(660, 0.15, "triangle");
        gameApi.log(`${players[s.turn].name} pocketed ${p.kind === "queen" ? "the QUEEN (+3)" : `a ${p.kind} coin`}`);
      }
      if (!carromMoving(s.d)) {
        s.shooting = false;
        endTurn();
      }
    }
    const { size, ox, oy, k } = geom(w, h);
    c.fillStyle = "#e9fbfb";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(10,4,24,0.06)";
    c.fillRect(ox + 6, oy + 8, size, size);
    drawBoard(c, ox, oy, size);
    for (const d of s.d) {
      if (d.in) continue;
      const x = ox + d.x * k;
      const y = oy + d.y * k;
      const rr = d.r * k;
      const fill = d.kind === "striker" ? "#f8f4ec" : d.kind === "queen" ? "#d61f1f" : d.kind === "white" ? "#f3e3c3" : "#262626";
      c.fillStyle = "rgba(0,0,0,0.25)";
      c.beginPath();
      c.arc(x + 1.5, y + 2, rr, 0, 7);
      c.fill();
      c.fillStyle = fill;
      c.beginPath();
      c.arc(x, y, rr, 0, 7);
      c.fill();
      c.strokeStyle = d.kind === "striker" ? "#7c3aed" : d.kind === "black" ? "#5b5b5b" : d.kind === "queen" ? "#fff" : "#b08a5c";
      c.lineWidth = d.kind === "striker" ? 3 : 1.5;
      c.beginPath();
      c.arc(x, y, rr * (d.kind === "striker" ? 0.92 : 0.66), 0, 7);
      c.stroke();
    }
    if (s.drag && s.aim) {
      const st0 = s.d[0];
      const dx = st0.x - s.aim.x;
      const dy = st0.y - s.aim.y;
      c.strokeStyle = "rgba(124,58,237,0.9)";
      c.setLineDash([8, 6]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ox + st0.x * k, oy + st0.y * k);
      c.lineTo(ox + (st0.x + dx * 2.2) * k, oy + (st0.y + dy * 2.2) * k);
      c.stroke();
      c.setLineDash([]);
      const pw = Math.min(1, Math.hypot(dx, dy) / 260);
      c.fillStyle = "#7c3aed";
      c.fillRect(ox, oy + size + 8, size * pw, 5);
    }
    const tags: Array<{ i: Side; x: number; y: number; rot: number }> = [
      { i: 0, x: ox + size / 2, y: oy + size + 22, rot: 0 },
      { i: 1, x: ox + size + 22, y: oy + size / 2, rot: -Math.PI / 2 },
      { i: 2, x: ox + size / 2, y: oy - 22, rot: Math.PI },
      { i: 3, x: ox - 22, y: oy + size / 2, rot: Math.PI / 2 },
    ];
    for (const tg of tags) {
      const p = players[tg.i];
      const active = s.turn === tg.i && !s.over;
      const text = `${p.isUser ? "You" : p.name} · ${s.score[tg.i]}`;
      c.save();
      c.translate(tg.x, tg.y);
      c.rotate(tg.rot === Math.PI ? 0 : tg.rot);
      c.font = "800 12px Inter, system-ui, sans-serif";
      const tw = c.measureText(text).width + 22;
      c.fillStyle = active ? (p.isUser ? "#7c3aed" : colorOf(p.id)) : "rgba(30,20,50,0.75)";
      c.beginPath();
      c.roundRect(-tw / 2, -11, tw, 22, 11);
      c.fill();
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 0, 1);
      c.restore();
    }
  };

  return (
    <GameShell title="Carrom · 4 players" onExit={onExit} onRestart={reset}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          const s = st.current;
          if (s.turn !== 0 || s.shooting || s.over || rows) return;
          const { ox, oy, k } = geom(cw, ch);
          const bx = (x - ox) / k;
          const by = (y - oy) / k;
          const striker = s.d[0];
          const nearBase = Math.abs(by - S * 0.8) < 70;
          if (t === "down") {
            s.drag = Math.hypot(bx - striker.x, by - striker.y) < striker.r * 2.4;
            if (!s.drag && nearBase && s.placing) placeStriker(0, baseT(0, bx, by));
          } else if (t === "move") {
            if (s.drag) s.aim = { x: bx, y: by };
            else if (nearBase && s.placing) {
              const p = basePos(0, baseT(0, bx, by));
              if (!s.d.slice(1).some((o) => !o.in && Math.hypot(o.x - p.x, o.y - p.y) < o.r + striker.r)) {
                striker.x = p.x;
                striker.y = p.y;
              }
            }
          } else if (t === "up" && s.drag && s.aim) {
            const dx = striker.x - s.aim.x;
            const dy = striker.y - s.aim.y;
            const pw = Math.min(1, Math.hypot(dx, dy) / 260);
            if (pw > 0.05) {
              const l = Math.hypot(dx, dy);
              striker.vx = (dx / l) * S * 3.4 * pw;
              striker.vy = (dy / l) * S * 3.4 * pw;
              s.shooting = true;
              s.placing = false;
              setMsg("…");
              beep(330, 0.05);
            }
            s.drag = false;
            s.aim = null;
          } else if (t === "up") s.drag = false;
        }}
      />
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-black/60 px-4 py-2 text-xs font-semibold text-white">{msg}</div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You win at Carrom!" : `${rows?.[0]?.name ?? "AI"} wins`} subtitle="Coin 1 · Queen 3 · Striker foul −1" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
