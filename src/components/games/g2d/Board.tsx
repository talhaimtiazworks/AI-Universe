"use client";

import { useEffect, useRef, useState } from "react";
import { Dices } from "lucide-react";
import { useGame, GameShell, Results, Stage, aiPlayer, beep, roster, type GameProps, type Player, type ResultRow } from "../kit";
import { LADDERS, LUDO_COLORS, LUDO_HOME, LUDO_SAFE, LUDO_TRACK, SNAKES, ludoAiPick, ludoCell, ludoMovable, ludoMove, ludoNew, snakeCell, snakeStep, type LudoState } from "../logic";

/* ---------------- shared board painters (also used as 3D textures) ---------------- */
export function drawLudoBoard(c: CanvasRenderingContext2D, x0: number, y0: number, size: number) {
  const u = size / 15;
  c.fillStyle = "#f8f5ff";
  c.fillRect(x0, y0, size, size);
  const bases: Array<[number, number, number]> = [
    [0, 0, 0],
    [0, 9, 1],
    [9, 9, 2],
    [9, 0, 3],
  ];
  for (const [r, col, k] of bases) {
    c.fillStyle = LUDO_COLORS[k];
    c.fillRect(x0 + col * u, y0 + r * u, 6 * u, 6 * u);
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(x0 + (col + 0.8) * u, y0 + (r + 0.8) * u, 4.4 * u, 4.4 * u, u * 0.6);
    c.fill();
  }
  c.strokeStyle = "#cbd5e1";
  c.lineWidth = 1;
  LUDO_TRACK.forEach(([r, col], i) => {
    const start = [0, 13, 26, 39].indexOf(i);
    c.fillStyle = start >= 0 ? LUDO_COLORS[start] : LUDO_SAFE.has(i) ? "#e9d5ff" : "#fff";
    c.fillRect(x0 + col * u, y0 + r * u, u, u);
    c.strokeRect(x0 + col * u, y0 + r * u, u, u);
    if (LUDO_SAFE.has(i) && start < 0) {
      c.fillStyle = "#a855f7";
      c.font = `${u * 0.6}px sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("★", x0 + (col + 0.5) * u, y0 + (r + 0.5) * u);
    }
  });
  LUDO_HOME.forEach((cells, k) =>
    cells.forEach(([r, col]) => {
      c.fillStyle = LUDO_COLORS[k];
      c.globalAlpha = 0.8;
      c.fillRect(x0 + col * u, y0 + r * u, u, u);
      c.globalAlpha = 1;
      c.strokeRect(x0 + col * u, y0 + r * u, u, u);
    }),
  );
  const cx = x0 + 7.5 * u;
  const cy = y0 + 7.5 * u;
  const tri = (k: number, ax: number, ay: number, bx: number, by: number) => {
    c.fillStyle = LUDO_COLORS[k];
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(x0 + ax * u, y0 + ay * u);
    c.lineTo(x0 + bx * u, y0 + by * u);
    c.closePath();
    c.fill();
  };
  tri(0, 6, 6, 6, 9);
  tri(1, 6, 6, 9, 6);
  tri(2, 9, 6, 9, 9);
  tri(3, 6, 9, 9, 9);
}

export function drawSnakesBoard(c: CanvasRenderingContext2D, x0: number, y0: number, size: number) {
  const u = size / 10;
  for (let n = 1; n <= 100; n++) {
    const [r, col] = snakeCell(n);
    c.fillStyle = (r + col) % 2 ? "#ede9fe" : "#fdf4ff";
    if (n === 100) c.fillStyle = "#fde68a";
    c.fillRect(x0 + col * u, y0 + r * u, u, u);
    c.fillStyle = "#6b5b95";
    c.font = `700 ${u * 0.24}px Inter, sans-serif`;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillText(String(n), x0 + col * u + 3, y0 + r * u + 3);
  }
  const ctr = (n: number) => {
    const [r, col] = snakeCell(n);
    return [x0 + (col + 0.5) * u, y0 + (r + 0.5) * u] as const;
  };
  for (const [a, b] of Object.entries(LADDERS)) {
    const [x1, y1] = ctr(Number(a));
    const [x2, y2] = ctr(b);
    const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2;
    const ox = Math.cos(ang) * u * 0.18;
    const oy = Math.sin(ang) * u * 0.18;
    c.strokeStyle = "#b45309";
    c.lineWidth = u * 0.07;
    c.beginPath();
    c.moveTo(x1 + ox, y1 + oy);
    c.lineTo(x2 + ox, y2 + oy);
    c.moveTo(x1 - ox, y1 - oy);
    c.lineTo(x2 - ox, y2 - oy);
    c.stroke();
    const steps = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) / (u * 0.4)));
    c.lineWidth = u * 0.05;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      c.beginPath();
      c.moveTo(x1 + (x2 - x1) * t + ox, y1 + (y2 - y1) * t + oy);
      c.lineTo(x1 + (x2 - x1) * t - ox, y1 + (y2 - y1) * t - oy);
      c.stroke();
    }
  }
  for (const [a, b] of Object.entries(SNAKES)) {
    const [x1, y1] = ctr(Number(a));
    const [x2, y2] = ctr(b);
    const g = c.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, "#16a34a");
    g.addColorStop(1, "#a3e635");
    c.strokeStyle = g;
    c.lineCap = "round";
    c.lineWidth = u * 0.16;
    c.beginPath();
    c.moveTo(x1, y1);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    c.bezierCurveTo(mx + u, y1, mx - u, y2, x2, y2);
    c.stroke();
    c.fillStyle = "#15803d";
    c.beginPath();
    c.arc(x1, y1, u * 0.16, 0, 7);
    c.fill();
    c.fillStyle = "#fff";
    c.fillRect(x1 - u * 0.07, y1 - u * 0.05, u * 0.04, u * 0.04);
    c.fillRect(x1 + u * 0.03, y1 - u * 0.05, u * 0.04, u * 0.04);
  }
}

function Die({ value, rolling, onRoll, disabled, color }: { value: number; rolling: boolean; onRoll: () => void; disabled: boolean; color: string }) {
  return (
    <button onClick={onRoll} disabled={disabled} className="og-ico h-16 w-16 rounded-2xl border-2 bg-white text-3xl font-black text-[#120a24] shadow-[0_0_24px_-4px_var(--a1)] transition disabled:opacity-60" style={{ borderColor: color, transform: rolling ? `rotate(${Math.random() * 40 - 20}deg)` : undefined }} aria-label="Roll dice">
      {value || <Dices className="h-7 w-7" />}
    </button>
  );
}

/* ======================= LUDO ======================= */
export function Ludo({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [players] = useState<Player[]>(() => [{ id: "user", name: userName || "You", color: LUDO_COLORS[0], isUser: true }, ...roster(3, ["jarvis", "solora", "nextra"]).map((p, i) => ({ ...p, color: LUDO_COLORS[i + 1] }))]);
  const [s, setS] = useState<LudoState>(ludoNew);
  const [die, setDie] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [awaitPick, setAwaitPick] = useState<number[]>([]);
  const [msg, setMsg] = useState("Your turn — roll the dice!");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const sRef = useRef(s);
  sRef.current = s;
  const finishOrder = useRef<number[]>([]);

  const next = (st: LudoState, extra: boolean) => {
    const won = [0, 1, 2, 3].filter((c) => st.tokens[c].every((p) => p === 56) && !finishOrder.current.includes(c));
    finishOrder.current.push(...won);
    if (finishOrder.current.includes(0) || finishOrder.current.length >= 3) {
      const order = [...finishOrder.current, ...[0, 1, 2, 3].filter((c) => !finishOrder.current.includes(c)).sort((a, b) => st.tokens[b].reduce((x, y) => x + Math.max(0, y), 0) - st.tokens[a].reduce((x, y) => x + Math.max(0, y), 0))];
      setRows(order.map((c) => ({ name: players[c].name, color: LUDO_COLORS[c], isUser: c === 0, value: `${st.tokens[c].filter((p) => p === 56).length}/4 home` })));
      return;
    }
    let turn = st.turn;
    if (!extra || finishOrder.current.includes(turn)) {
      do turn = (turn + 1) % 4;
      while (finishOrder.current.includes(turn));
    }
    const ns = { ...st, turn };
    setS(ns);
    setDie(0);
    if (turn === 0) setMsg(extra ? "Bonus turn — roll again!" : "Your turn — roll the dice!");
    else {
      setMsg(`${players[turn].name} is rolling…`);
      setTimeout(() => roll(ns), 750);
    }
  };
  const apply = (st: LudoState, t: number, d: number) => {
    const r = ludoMove(st, st.turn, t, d);
    beep(r.captured ? 200 : 520, r.captured ? 0.25 : 0.06);
    if (r.captured) {
      setMsg(`${players[st.turn].name} captured a token!`);
      gameApi.log(`${players[st.turn].name} captured an opponent token and sent it back to base`);
    }
    if (r.finished) gameApi.log(`${players[st.turn].name} brought a token home`);
    setAwaitPick([]);
    setS(r.state);
    setTimeout(() => next(r.state, r.extra), 650);
  };
  const roll = (st = sRef.current) => {
    if (rolling || rows) return;
    setRolling(true);
    let n = 0;
    const iv = setInterval(() => {
      setDie(1 + Math.floor(Math.random() * 6));
      if (++n > 7) {
        clearInterval(iv);
        const d = 1 + Math.floor(Math.random() * 6);
        setDie(d);
        setRolling(false);
        beep(700, 0.06);
        const opts = ludoMovable(st, st.turn, d);
        if (!opts.length) {
          setMsg(`${players[st.turn].name} rolled ${d} — no move`);
          setTimeout(() => next(st, d === 6), 800);
        } else if (st.turn === 0) {
          if (opts.length === 1) apply(st, opts[0], d);
          else {
            setAwaitPick(opts);
            setMsg(`You rolled ${d} — tap a glowing token`);
          }
        } else setTimeout(() => apply(st, ludoAiPick(st, st.turn, d), d), 450);
      }
    }, 70);
  };
  const reset = () => {
    finishOrder.current = [];
    const ns = ludoNew();
    setS(ns);
    setDie(0);
    setAwaitPick([]);
    setRows(null);
    setMsg("Your turn — roll the dice!");
  };

  const geo = (w: number, h: number) => {
    const size = Math.min(w, h) - 16;
    return { size, x0: (w - size) / 2, y0: (h - size) / 2, u: size / 15 };
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const { size, x0, y0, u } = geo(w, h);
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    drawLudoBoard(c, x0, y0, size);
    const t = performance.now() / 300;
    s.tokens.forEach((arr, color) =>
      arr.forEach((p, i) => {
        const same = arr.filter((q, j) => j < i && q === p && p >= 0 && p < 56).length;
        const [r, col] = ludoCell(color, p, i);
        const x = x0 + (col + 0.5) * u + same * u * 0.18;
        const y = y0 + (r + 0.5) * u - same * u * 0.12;
        const glow = color === 0 && awaitPick.includes(i);
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.beginPath();
        c.ellipse(x, y + u * 0.28, u * 0.3, u * 0.1, 0, 0, 7);
        c.fill();
        c.fillStyle = LUDO_COLORS[color];
        c.strokeStyle = glow ? "#fff" : "rgba(0,0,0,0.5)";
        c.lineWidth = glow ? 3 + Math.sin(t) * 1.5 : 1.5;
        if (glow) {
          c.shadowColor = "#fff";
          c.shadowBlur = 14;
        }
        c.beginPath();
        c.arc(x, y, u * 0.34, 0, 7);
        c.fill();
        c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = "rgba(255,255,255,0.7)";
        c.beginPath();
        c.arc(x - u * 0.1, y - u * 0.1, u * 0.09, 0, 7);
        c.fill();
      }),
    );
  };
  return (
    <GameShell title="Ludo · You vs 3 AIs" onExit={onExit} onRestart={reset}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          if (t !== "down" || !awaitPick.length) return;
                    const { x0, y0, u } = geo(cw, ch);
          for (const i of awaitPick) {
            const [r, col] = ludoCell(0, s.tokens[0][i], i);
            if (Math.hypot(x - (x0 + (col + 0.5) * u), y - (y0 + (r + 0.5) * u)) < u * 0.6) {
              apply(s, i, die);
              return;
            }
          }
        }}
      />
      <div className="absolute left-3 top-3 z-10 grid gap-1">
        {players.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-2 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur ${s.turn === i ? "ring-2 ring-white" : ""}`}>
            <span className="h-3 w-3 rounded-full" style={{ background: LUDO_COLORS[i] }} /> {p.name}
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="max-w-[60vw] rounded-full bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">{msg}</div>
        <Die value={die} rolling={rolling} onRoll={() => roll()} disabled={s.turn !== 0 || rolling || awaitPick.length > 0 || !!rows} color={LUDO_COLORS[s.turn]} />
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You win Ludo!" : `${rows?.[0]?.name} wins Ludo`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= SNAKES & LADDERS ======================= */
export function Snakes({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [players] = useState<Player[]>(() => [{ id: "user", name: userName || "You", color: "#ffffff", isUser: true }, ...roster(3, ["sonnet", "elina", "bermuda"])]);
  const [pos, setPos] = useState([0, 0, 0, 0]);
  const [turn, setTurn] = useState(0);
  const [die, setDie] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("Roll the dice!");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const posRef = useRef(pos);
  posRef.current = pos;
  const play = (who: number) => {
    setBusy(true);
    let n = 0;
    const iv = setInterval(() => {
      setDie(1 + Math.floor(Math.random() * 6));
      if (++n > 7) {
        clearInterval(iv);
        const d = 1 + Math.floor(Math.random() * 6);
        setDie(d);
        const cur = posRef.current[who];
        const r = snakeStep(cur, d);
        let i = 0;
        const walk = setInterval(() => {
          if (i < r.path.length) {
            const p = [...posRef.current];
            p[who] = r.path[i++];
            setPos(p);
            beep(500 + i * 40, 0.04);
            return;
          }
          clearInterval(walk);
          const p = [...posRef.current];
          p[who] = r.final;
          setPos(p);
          if (r.jump) {
            beep(r.jump === "ladder" ? 900 : 160, 0.3, "triangle");
            gameApi.log(`${players[who].name} ${r.jump === "ladder" ? "climbed a ladder" : "was bitten by a snake"}: square ${r.path[r.path.length - 1]} → ${r.final}`);
            setMsg(`${players[who].name} ${r.jump === "ladder" ? "climbed a ladder!" : "got bitten by a snake!"}`);
          }
          if (r.final === 100) {
            const order = [0, 1, 2, 3].sort((a, b) => (b === who ? 1 : 0) - (a === who ? 1 : 0) || p[b] - p[a]);
            setTimeout(() => setRows(order.map((k) => ({ name: players[k].name, color: players[k].color, isUser: k === 0, value: `square ${p[k]}` }))), 500);
            return;
          }
          const nt = d === 6 ? who : (who + 1) % 4;
          setTimeout(() => {
            setTurn(nt);
            setBusy(false);
            if (nt !== 0) {
              if (!r.jump) setMsg(`${players[nt].name}'s turn`);
              setTimeout(() => play(nt), 600);
            } else setMsg(d === 6 && who === 0 ? "Rolled a 6 — roll again!" : "Your turn — roll!");
          }, 500);
        }, 180);
      }
    }, 70);
  };
  const reset = () => {
    setPos([0, 0, 0, 0]);
    setTurn(0);
    setDie(0);
    setBusy(false);
    setRows(null);
    setMsg("Roll the dice!");
  };
  useEffect(() => () => undefined, []);
  const frame = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const size = Math.min(w, h) - 16;
    const x0 = (w - size) / 2;
    const y0 = (h - size) / 2;
    const u = size / 10;
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    drawSnakesBoard(c, x0, y0, size);
    pos.forEach((p, i) => {
      const [r, col] = p === 0 ? [9, -0.6] : snakeCell(p);
      const x = x0 + (col + 0.5) * u + ((i % 2) - 0.5) * u * 0.32;
      const y = y0 + (r + 0.5) * u + (Math.floor(i / 2) - 0.5) * u * 0.32;
      c.fillStyle = players[i].color;
      c.strokeStyle = i === turn ? "#a855f7" : "#1e1b4b";
      c.lineWidth = i === turn ? 3 : 2;
      c.beginPath();
      c.arc(x, y, u * 0.2, 0, 7);
      c.fill();
      c.stroke();
    });
  };
  return (
    <GameShell title="Snakes & Ladders" onExit={onExit} onRestart={reset}>
      <Stage onFrame={frame} />
      <div className="absolute left-3 top-3 z-10 grid gap-1">
        {players.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-2 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur ${turn === i ? "ring-2 ring-[var(--a1)]" : ""}`}>
            <span className="h-3 w-3 rounded-full border border-black/30" style={{ background: p.color }} /> {p.name} · {pos[i]}
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="max-w-[60vw] rounded-full bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">{msg}</div>
        <Die value={die} rolling={busy} onRoll={() => play(0)} disabled={turn !== 0 || busy || !!rows} color={players[turn].color} />
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You reached 100!" : `${rows?.[0]?.name} wins`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

export const ludoAi = aiPlayer;
