"use client";

import { useEffect, useRef, useState } from "react";
import { useGame, Banner, Chip, GameShell, HoldBtn, Joystick, Results, Stage, aiPlayer, beep, label, useKeys, type GameProps, type ResultRow } from "../kit";
import { carromAiShot, carromBaseline, carromMargin, carromMoving, carromPocketR, carromPockets, carromSetup, carromStep, clamp, pick, rand, type Disc } from "../logic";

type Level = "easy" | "medium" | "hard";
const SKILL: Record<Level, number> = { easy: 0.45, medium: 0.7, hard: 0.92 };
function LevelPick({ v, set }: { v: Level; set: (l: Level) => void }) {
  return (
    <div className="hidden gap-1 sm:flex">
      {(["easy", "medium", "hard"] as Level[]).map((l) => (
        <Chip key={l} active={v === l} onClick={() => set(l)}>
          {l}
        </Chip>
      ))}
    </div>
  );
}

/* ======================= TACTICAL SHOOTER (top-down) ======================= */
interface Unit {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  hp: number;
  cd: number;
  team: 0 | 1;
  respawn: number;
  kills: number;
}
interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: 0 | 1;
  life: number;
  from: Unit;
}
export function Shooter({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const keys = useKeys();
  const inp = useRef({ mx: 0, my: 0, fire: false, aim: null as null | [number, number] });
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [banner, setBanner] = useState("");
  const st = useRef<{ u: Unit[]; b: Bullet[]; walls: number[][]; wave: number; t: number; over: boolean; next: number; cam: [number, number] } | null>(null);
  const WW = 1800;
  const WH = 1200;
  const reset = () => {
    const mk = (id: string, name: string, color: string, x: number, y: number, team: 0 | 1): Unit => ({ id, name, color, x, y, hp: 100, cd: 0, team, respawn: 0, kills: 0 });
    const j = aiPlayer("jarvis");
    const n = aiPlayer("nextra");
    const walls: number[][] = [];
    for (let i = 0; i < 16; i++) walls.push([rand(150, WW - 300), rand(150, WH - 250), rand(60, 160), rand(40, 120)]);
    st.current = { u: [mk("user", userName || "You", "#ffffff", WW / 2, WH / 2, 0), mk("jarvis", j.name, j.color, WW / 2 - 60, WH / 2 + 40, 0), mk("nextra", n.name, n.color, WW / 2 + 60, WH / 2 + 40, 0)], b: [], walls, wave: 0, t: 0, over: false, next: 1.5, cam: [0, 0] };
    setRows(null);
    setBanner("SQUAD UP");
    setTimeout(() => setBanner(""), 1400);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const hitWall = (s: NonNullable<typeof st.current>, x: number, y: number, r = 0) => s.walls.some(([wx, wy, ww, wh]) => x > wx - r && x < wx + ww + r && y > wy - r && y < wy + wh + r);
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    s.t += dt;
    const me = s.u[0];
    const k = keys.current;
    if (!s.over) {
      if (s.u.filter((x) => x.team === 1 && x.hp > 0).length === 0 && s.t > s.next) {
        s.wave++;
        const n = 3 + s.wave * 2;
        for (let i = 0; i < n; i++) {
          const side = Math.floor(Math.random() * 4);
          const x = side === 0 ? 40 : side === 1 ? WW - 40 : rand(40, WW - 40);
          const y = side === 2 ? 40 : side === 3 ? WH - 40 : rand(40, WH - 40);
          s.u.push({ id: `bot${s.wave}-${i}`, name: `Bot ${i + 1}`, color: "#fb7185", x, y, hp: 40 + s.wave * 8, cd: rand(0.5, 1.5), team: 1, respawn: 0, kills: 0 });
        }
        setBanner(`WAVE ${s.wave}`);
        gameApi.log(`Wave ${s.wave}: ${n} enemy bots attacked the squad (${userName}, Jarvis and NeXtra)`);
        setTimeout(() => setBanner(""), 1100);
        s.next = s.t + 3;
      }
      const mx = inp.current.mx + ((k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0));
      const my = inp.current.my + ((k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0));
      const ml = Math.hypot(mx, my) || 1;
      if (me.hp > 0 && (mx || my)) {
        const nx = me.x + (mx / Math.max(1, ml)) * 260 * dt;
        const ny = me.y + (my / Math.max(1, ml)) * 260 * dt;
        if (!hitWall(s, nx, me.y, 14)) me.x = clamp(nx, 20, WW - 20);
        if (!hitWall(s, me.x, ny, 14)) me.y = clamp(ny, 20, WH - 20);
      }
      const shoot = (u: Unit, tx: number, ty: number, acc: number) => {
        const a = Math.atan2(ty - u.y, tx - u.x) + rand(-acc, acc);
        s.b.push({ x: u.x, y: u.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, team: u.team, life: 1.2, from: u });
      };
      for (const u of s.u) {
        u.cd -= dt;
        if (u.hp <= 0) {
          if (u.team === 0 && u.id !== "user") {
            u.respawn -= dt;
            if (u.respawn <= 0) {
              u.hp = 100;
              u.x = me.x;
              u.y = me.y + 30;
            }
          }
          continue;
        }
        const foes = s.u.filter((v) => v.team !== u.team && v.hp > 0);
        const near = foes.sort((p, q) => Math.hypot(p.x - u.x, p.y - u.y) - Math.hypot(q.x - u.x, q.y - u.y))[0];
        if (u.id === "user") {
          const aim = inp.current.aim ?? (near && Math.hypot(near.x - u.x, near.y - u.y) < 520 ? [near.x, near.y] : null);
          if ((inp.current.fire || k.has(" ") || k.has("j")) && aim && u.cd <= 0) {
            u.cd = 0.16;
            shoot(u, aim[0], aim[1], 0.04);
            beep(880, 0.03, "square", 0.02);
          }
          continue;
        }
        if (u.team === 0) {
          const slot = u.id === "jarvis" ? -1 : 1;
          const gx = me.x + slot * 55;
          const gy = me.y + 45;
          const d = Math.hypot(gx - u.x, gy - u.y);
          if (d > 20) {
            const nx = u.x + ((gx - u.x) / d) * Math.min(d, 250 * dt);
            const ny = u.y + ((gy - u.y) / d) * Math.min(d, 250 * dt);
            if (!hitWall(s, nx, ny, 12)) {
              u.x = nx;
              u.y = ny;
            }
          }
          if (near && Math.hypot(near.x - u.x, near.y - u.y) < 480 && u.cd <= 0) {
            u.cd = rand(0.25, 0.4);
            shoot(u, near.x, near.y, 0.1);
          }
        } else if (near) {
          const d = Math.hypot(near.x - u.x, near.y - u.y);
          if (d > 160) {
            const nx = u.x + ((near.x - u.x) / d) * 120 * dt;
            const ny = u.y + ((near.y - u.y) / d) * 120 * dt;
            if (!hitWall(s, nx, u.y, 12)) u.x = nx;
            if (!hitWall(s, u.x, ny, 12)) u.y = ny;
          }
          if (d < 520 && u.cd <= 0) {
            u.cd = rand(0.9, 1.6);
            shoot(u, near.x, near.y, 0.18);
          }
        }
      }
      for (const b of s.b) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (hitWall(s, b.x, b.y)) b.life = 0;
        for (const u of s.u) {
          if (u.team === b.team || u.hp <= 0 || b.life <= 0) continue;
          if (Math.hypot(u.x - b.x, u.y - b.y) < 16) {
            u.hp -= b.team === 0 ? 25 : 9;
            b.life = 0;
            if (u.hp <= 0) {
              b.from.kills++;
              if (u.team === 0 && u.id !== "user") u.respawn = 6;
            }
          }
        }
      }
      s.b = s.b.filter((b) => b.life > 0);
      s.u = s.u.filter((u) => u.team === 0 || u.hp > 0);
      if (me.hp <= 0) {
        s.over = true;
        setRows([...s.u.filter((u) => u.team === 0).map((u): ResultRow => ({ name: u.name, color: u.color, isUser: u.id === "user", value: `${u.kills} kills` })), { name: `Reached wave ${s.wave}`, color: "#fb7185", value: "" }]);
      }
    }
    s.cam = [clamp(me.x - w / 2, 0, Math.max(0, WW - w)), clamp(me.y - h / 2, 0, Math.max(0, WH - h))];
    const [cx, cy] = s.cam;
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(168,85,247,0.12)";
    for (let x = -cx % 50; x < w; x += 50) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = -cy % 50; y < h; y += 50) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.strokeStyle = "#a855f7";
    c.lineWidth = 3;
    c.strokeRect(-cx, -cy, WW, WH);
    for (const [wx, wy, ww, wh] of s.walls) {
      c.fillStyle = "#1e1238";
      c.fillRect(wx - cx, wy - cy, ww, wh);
      c.strokeStyle = "rgba(34,211,238,0.6)";
      c.lineWidth = 1.5;
      c.strokeRect(wx - cx, wy - cy, ww, wh);
    }
    for (const b of s.b) {
      c.strokeStyle = b.team === 0 ? "#67e8f9" : "#fb7185";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(b.x - cx, b.y - cy);
      c.lineTo(b.x - cx - b.vx * 0.02, b.y - cy - b.vy * 0.02);
      c.stroke();
    }
    for (const u of s.u) {
      if (u.hp <= 0) continue;
      const x = u.x - cx;
      const y = u.y - cy;
      c.fillStyle = u.color;
      c.shadowColor = u.team === 0 ? "#22d3ee" : "#fb7185";
      c.shadowBlur = 12;
      c.beginPath();
      c.arc(x, y, u.team === 1 ? 13 : 15, 0, 7);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = "#0b0614";
      c.fillRect(x - 7, y - 4, 14, 6);
      c.fillStyle = "rgba(0,0,0,0.6)";
      c.fillRect(x - 16, y - 26, 32, 4);
      c.fillStyle = u.team === 0 ? "#34d399" : "#fb7185";
      c.fillRect(x - 16, y - 26, (32 * Math.max(0, u.hp)) / (u.team === 0 ? 100 : 40 + s.wave * 8), 4);
      if (u.team === 0) label(c, u.name, x, y - 28, u.id === "user" ? "#fff" : u.color, 10);
    }
    c.fillStyle = "#fff";
    c.font = "800 13px Inter, sans-serif";
    c.textAlign = "left";
    c.fillText(`Wave ${s.wave} · HP ${Math.max(0, Math.round(me.hp))} · Kills ${me.kills}`, 12, 20);
  };
  return (
    <GameShell title="Shooting · Squad" onExit={onExit} onRestart={reset}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          const s = st.current;
          if (!s) return;
          if (t === "up") {
            inp.current.aim = null;
            inp.current.fire = false;
          } else if (window.matchMedia("(pointer: fine)").matches) {
            inp.current.aim = [x + s.cam[0], y + s.cam[1]];
            if (t === "down") inp.current.fire = true;
          }
        }}
      />
      <Banner text={banner} />
      <div className="absolute bottom-4 left-4 z-10">
        <Joystick
          onMove={(x, y) => {
            inp.current.mx = x;
            inp.current.my = y;
          }}
        />
      </div>
      <div className="absolute bottom-4 right-4 z-10">
        <HoldBtn big label="FIRE" onHold={(d) => (inp.current.fire = d)} className="!h-20 !w-20" />
      </div>
      <Results open={!!rows} title="Squad down!" subtitle="You, Jarvis and NeXtra fought bravely" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= AIR HOCKEY ======================= */
export function Hockey({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [level, setLevel] = useState<Level>("medium");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const opp = useRef(aiPlayer(pick(["sparco", "jarvis", "flash", "maximum", "squid"])));
  const st = useRef({ px: 0.5, py: 0.5, vx: 0, vy: 0, me: [0.5, 0.85], ai: [0.5, 0.15], mePrev: [0.5, 0.85], score: [0, 0], wait: 1, over: false, target: [0.5, 0.85] });
  const reset = () => {
    st.current = { px: 0.5, py: 0.5, vx: 0, vy: 0, me: [0.5, 0.85], ai: [0.5, 0.15], mePrev: [0.5, 0.85], score: [0, 0], wait: 1, over: false, target: [0.5, 0.85] };
    setRows(null);
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    const W = Math.min(w - 20, (h - 20) * 0.6);
    const H = W / 0.6;
    const ox = (w - W) / 2;
    const oy = (h - H) / 2;
    const R = 0.035;
    const PR = 0.06;
    const goalW = 0.34;
    if (!s.over) {
      s.mePrev = [...s.me];
      s.me[0] += (s.target[0] - s.me[0]) * Math.min(1, dt * 18);
      s.me[1] += (s.target[1] - s.me[1]) * Math.min(1, dt * 18);
      s.me = [clamp(s.me[0], PR, 1 - PR), clamp(s.me[1], 0.52, 1 - PR)];
      const sk = SKILL[level];
      const defend = s.vy < 0 || s.py < 0.5;
      const tx = defend ? s.px + s.vx * 0.08 * sk : 0.5 + (s.px - 0.5) * 0.4;
      const ty = defend && s.py < 0.5 ? Math.max(0.08, s.py - 0.05) : 0.16;
      const spd = (0.7 + sk * 1.3) * dt;
      s.ai[0] += clamp(tx - s.ai[0], -spd, spd);
      s.ai[1] += clamp(ty - s.ai[1], -spd, spd);
      s.ai = [clamp(s.ai[0], PR, 1 - PR), clamp(s.ai[1], PR, 0.48)];
      if (s.wait > 0) s.wait -= dt;
      else {
        s.px += s.vx * dt;
        s.py += (s.vy * dt) / 1.666;
        s.vx *= 0.995;
        s.vy *= 0.995;
        if (s.px < R || s.px > 1 - R) {
          s.vx = -s.vx;
          s.px = clamp(s.px, R, 1 - R);
          beep(300, 0.03);
        }
        const inGoal = Math.abs(s.px - 0.5) < goalW / 2;
        if (s.py < R && !inGoal) {
          s.vy = Math.abs(s.vy);
          s.py = R;
        }
        if (s.py > 1 - R && !inGoal) {
          s.vy = -Math.abs(s.vy);
          s.py = 1 - R;
        }
        if (s.py < -0.02 || s.py > 1.02) {
          const who = s.py < 0 ? 0 : 1;
          s.score[who]++;
          beep(who === 0 ? 880 : 200, 0.25, "triangle");
          gameApi.log(`${who === 0 ? userName || "The user" : opp.current.name} scored a goal (${userName || "user"} ${s.score[0]} – ${s.score[1]} ${opp.current.name})`);
          s.px = 0.5;
          s.py = 0.5;
          s.vx = 0;
          s.vy = 0;
          s.wait = 1;
          if (s.score[who] >= 7) {
            s.over = true;
            setRows([
              { name: userName || "You", isUser: true, color: "#fff", value: `${s.score[0]}` },
              { name: opp.current.name, color: opp.current.color, value: `${s.score[1]}` },
            ].sort((a, b) => Number(b.value) - Number(a.value)));
          }
        }
        for (const [p, prev] of [
          [s.me, s.mePrev],
          [s.ai, s.ai],
        ] as Array<[number[], number[]]>) {
          const dx = s.px - p[0];
          const dy = (s.py - p[1]) * 1.666;
          const d = Math.hypot(dx, dy);
          if (d < R + PR) {
            const nx = dx / d;
            const ny = dy / d;
            const pvx = (p[0] - prev[0]) / Math.max(dt, 0.001);
            const pvy = ((p[1] - prev[1]) * 1.666) / Math.max(dt, 0.001);
            const rel = (s.vx - pvx) * nx + (s.vy - pvy) * ny;
            if (rel < 0) {
              s.vx -= 2 * rel * nx;
              s.vy -= 2 * rel * ny;
            }
            if (p === s.ai) {
              s.vx += nx * 0.4 * (0.5 + SKILL[level]);
              s.vy += ny * 0.6 * (0.5 + SKILL[level]);
            }
            s.px = p[0] + nx * (R + PR);
            s.py = p[1] + (ny * (R + PR)) / 1.666;
            const sp = Math.hypot(s.vx, s.vy);
            if (sp > 2.4) {
              s.vx *= 2.4 / sp;
              s.vy *= 2.4 / sp;
            }
            beep(520, 0.03);
          }
        }
      }
    }
    c.fillStyle = "#05020c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#0f0820";
    c.strokeStyle = "#a855f7";
    c.lineWidth = 3;
    c.shadowColor = "#a855f7";
    c.shadowBlur = 18;
    c.beginPath();
    c.roundRect(ox, oy, W, H, 24);
    c.fill();
    c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = "rgba(34,211,238,0.5)";
    c.beginPath();
    c.moveTo(ox, oy + H / 2);
    c.lineTo(ox + W, oy + H / 2);
    c.stroke();
    c.beginPath();
    c.arc(ox + W / 2, oy + H / 2, W * 0.15, 0, 7);
    c.stroke();
    c.fillStyle = "#22d3ee";
    c.fillRect(ox + W * (0.5 - goalW / 2), oy - 3, W * goalW, 6);
    c.fillStyle = "#f472b6";
    c.fillRect(ox + W * (0.5 - goalW / 2), oy + H - 3, W * goalW, 6);
    const disc = (x: number, y: number, r: number, col: string) => {
      c.fillStyle = col;
      c.shadowColor = col;
      c.shadowBlur = 16;
      c.beginPath();
      c.arc(ox + x * W, oy + y * H, r * W, 0, 7);
      c.fill();
      c.shadowBlur = 0;
    };
    disc(s.ai[0], s.ai[1], PR, opp.current.color);
    disc(s.me[0], s.me[1], PR, "#ffffff");
    disc(s.px, s.py, R, "#facc15");
    label(c, opp.current.name, ox + s.ai[0] * W, oy + s.ai[1] * H - PR * W, opp.current.color, 10);
    c.fillStyle = "#fff";
    c.font = "900 28px Inter, sans-serif";
    c.textAlign = "left";
    c.fillText(`${s.score[1]}`, ox + 10, oy + H / 2 - 12);
    c.fillText(`${s.score[0]}`, ox + 10, oy + H / 2 + 36);
  };
  return (
    <GameShell title={`Air Hockey vs ${opp.current.name}`} onExit={onExit} onRestart={reset} right={<LevelPick v={level} set={setLevel} />}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          if (t === "up") return;
          const w = cw;
          const h = ch;
          const W = Math.min(w - 20, (h - 20) * 0.6);
          const H = W / 0.6;
          st.current.target = [(x - (w - W) / 2) / W, (y - (h - H) / 2) / H];
        }}
      />
      <Results open={!!rows} title={rows && rows[0]?.isUser ? "You win!" : `${opp.current.name} wins`} subtitle="First to 7 goals" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= FOOTBALL PENALTIES ======================= */
export function Football({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const opp = useRef(aiPlayer(pick(["sparco", "maximum", "jarvis", "heroic", "squid", "flash"])));
  const [level, setLevel] = useState<Level>("medium");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [msg, setMsg] = useState("Tap where you want to shoot!");
  const st = useRef({ round: 0, role: "shoot" as "shoot" | "keep", score: [0, 0], ball: null as null | { t: number; tx: number; ty: number }, keeper: { x: 0.5, tx: 0.5, dive: 0 }, userDive: 0.5, busy: false, log: [] as string[] });
  const reset = () => {
    st.current = { round: 0, role: "shoot", score: [0, 0], ball: null, keeper: { x: 0.5, tx: 0.5, dive: 0 }, userDive: 0.5, busy: false, log: [] };
    setRows(null);
    setMsg("Tap where you want to shoot!");
  };
  const resolve = () => {
    const s = st.current;
    const b = s.ball;
    if (!b) return;
    const keeperX = s.role === "shoot" ? s.keeper.tx : s.userDive;
    const saved = Math.abs(keeperX - b.tx) < 0.13 && b.ty > 0.15;
    const scored = !saved && b.tx > 0.04 && b.tx < 0.96 && b.ty > 0.05;
    if (s.role === "shoot") {
      if (scored) s.score[0]++;
      setMsg(scored ? "GOAL! " : `Saved by ${opp.current.name}!`);
    } else {
      if (scored) s.score[1]++;
      setMsg(scored ? `${opp.current.name} scores!` : "WHAT A SAVE!");
    }
    beep(scored ? 880 : 220, 0.3, "triangle");
    gameApi.log(s.role === "shoot" ? `${userName || "The user"} took a penalty — ${scored ? "GOAL" : `no goal (${opp.current.name} was in goal)`}` : `${opp.current.name} took a penalty — ${scored ? "GOAL" : `${userName || "the user"} stopped it`}`);
    setTimeout(() => {
      s.ball = null;
      s.keeper = { x: 0.5, tx: 0.5, dive: 0 };
      s.userDive = 0.5;
      if (s.role === "keep") s.round++;
      s.role = s.role === "shoot" ? "keep" : "shoot";
      s.busy = false;
      const done = s.round >= 5 && s.score[0] !== s.score[1];
      if (done || s.round >= 10) {
        setRows([
          { name: userName || "You", isUser: true, color: "#fff", value: `${s.score[0]}` },
          { name: opp.current.name, color: opp.current.color, value: `${s.score[1]}` },
        ].sort((a, b) => Number(b.value) - Number(a.value)));
        return;
      }
      if (s.role === "keep") {
        setMsg(`${opp.current.name} is shooting — tap where to dive!`);
        s.busy = true;
        setTimeout(() => {
          const tx = rand(0.08, 0.92);
          s.ball = { t: 0, tx, ty: rand(0.2, 0.85) };
          setTimeout(resolve, 900);
        }, 1400);
      } else setMsg("Your turn — tap where you want to shoot!");
    }, 1300);
  };
  const tap = (fx: number, fy: number) => {
    const s = st.current;
    if (rows) return;
    if (s.role === "shoot" && !s.busy) {
      s.busy = true;
      s.ball = { t: 0, tx: fx, ty: fy };
      const sk = SKILL[level];
      s.keeper.tx = Math.random() < sk * 0.6 ? fx + rand(-0.08, 0.08) : rand(0.15, 0.85);
      setTimeout(resolve, 900);
    } else if (s.role === "keep" && s.ball) {
      s.userDive = fx;
    } else if (s.role === "keep") s.userDive = fx;
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0b1a3a");
    sky.addColorStop(1, "#06240f");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#0f5132";
    c.fillRect(0, h * 0.55, w, h * 0.45);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.05)";
      c.fillRect(0, h * 0.55 + (i * h * 0.45) / 8, w, (h * 0.45) / 8);
    }
    const gw = Math.min(w * 0.8, 560);
    const gh = gw * 0.38;
    const gx = (w - gw) / 2;
    const gy = h * 0.55 - gh;
    c.strokeStyle = "rgba(255,255,255,0.2)";
    for (let i = 0; i <= 12; i++) {
      c.beginPath();
      c.moveTo(gx + (gw * i) / 12, gy);
      c.lineTo(gx + (gw * i) / 12, gy + gh);
      c.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      c.beginPath();
      c.moveTo(gx, gy + (gh * i) / 5);
      c.lineTo(gx + gw, gy + (gh * i) / 5);
      c.stroke();
    }
    c.strokeStyle = "#fff";
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(gx, gy + gh);
    c.lineTo(gx, gy);
    c.lineTo(gx + gw, gy);
    c.lineTo(gx + gw, gy + gh);
    c.stroke();
    const keeperTarget = s.role === "shoot" ? s.keeper.tx : s.userDive;
    if (s.ball) s.keeper.x += (keeperTarget - s.keeper.x) * Math.min(1, dt * (s.role === "shoot" ? 4 + SKILL[level] * 4 : 9));
    else s.keeper.x += (0.5 + Math.sin(performance.now() / 500) * 0.06 - s.keeper.x) * dt * 3;
    const kx = gx + s.keeper.x * gw;
    const kc = s.role === "shoot" ? opp.current.color : "#ffffff";
    c.fillStyle = kc;
    c.beginPath();
    c.roundRect(kx - 16, gy + gh - 70, 32, 52, 10);
    c.fill();
    c.beginPath();
    c.arc(kx, gy + gh - 82, 13, 0, 7);
    c.fill();
    c.strokeStyle = kc;
    c.lineWidth = 7;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(kx - 14, gy + gh - 60);
    c.lineTo(kx - 38, gy + gh - 88);
    c.moveTo(kx + 14, gy + gh - 60);
    c.lineTo(kx + 38, gy + gh - 88);
    c.stroke();
    label(c, s.role === "shoot" ? `${opp.current.name} (keeper)` : `${userName || "You"} (keeper)`, kx, gy + gh - 98, kc, 10);
    const bx0 = w / 2;
    const by0 = h * 0.88;
    let bx = bx0;
    let by = by0;
    let br = 16;
    if (s.ball) {
      s.ball.t = Math.min(1, s.ball.t + dt / 0.85);
      const p = s.ball.t;
      bx = bx0 + (gx + s.ball.tx * gw - bx0) * p;
      by = by0 + (gy + (1 - s.ball.ty) * gh - by0) * p - Math.sin(p * Math.PI) * 60;
      br = 16 - p * 7;
    }
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(bx, by, br, 0, 7);
    c.fill();
    c.fillStyle = "#111";
    c.beginPath();
    c.arc(bx, by, br * 0.35, 0, 7);
    c.fill();
    c.fillStyle = "#fff";
    c.font = "900 22px Inter, sans-serif";
    c.textAlign = "center";
    c.fillText(`${userName || "You"} ${s.score[0]} – ${s.score[1]} ${opp.current.name}`, w / 2, 34);
    c.font = "600 12px Inter, sans-serif";
    c.fillText(`Round ${Math.min(5, s.round + 1)} / 5${s.round >= 5 ? " · sudden death" : ""}`, w / 2, 54);
  };
  return (
    <GameShell title="Football · Penalties" onExit={onExit} onRestart={reset} right={<LevelPick v={level} set={setLevel} />}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          if (t !== "down") return;
                    const w = cw;
          const h = ch;
          const gw = Math.min(w * 0.8, 560);
          const gh = gw * 0.38;
          const gx = (w - gw) / 2;
          const gy = h * 0.55 - gh;
          tap(clamp((x - gx) / gw, -0.1, 1.1), clamp(1 - (y - gy) / gh, 0, 1.2));
        }}
      />
      <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur">{msg}</div>
      <Results open={!!rows} title={rows && rows[0]?.isUser ? "You win the shootout!" : `${opp.current.name} wins`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= CARROM ======================= */
export function Carrom({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const opp = useRef(aiPlayer(pick(["jarvis", "clexsa", "carbon", "neuroto", "minxim"])));
  const [level, setLevel] = useState<Level>("medium");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [msg, setMsg] = useState("Your turn: slide the striker, then drag back & release to shoot");
  const S = 1000;
  const st = useRef({ d: carromSetup(S), turn: 0 as 0 | 1, score: [0, 0], shooting: false, drag: null as null | { x: number; y: number }, aim: null as null | { x: number; y: number }, pocketedThisTurn: 0, foul: false, placing: true });
  const reset = () => {
    st.current = { d: carromSetup(S), turn: 0, score: [0, 0], shooting: false, drag: null, aim: null, pocketedThisTurn: 0, foul: false, placing: true };
    setRows(null);
    setMsg("Your turn: slide the striker, then drag back & release to shoot");
  };
  const geom = (w: number, h: number) => {
    const size = Math.min(w, h) - 20;
    return { size, ox: (w - size) / 2, oy: (h - size) / 2, k: size / S };
  };
  const endTurn = () => {
    const s = st.current;
    const striker = s.d[0];
    if (striker.in) {
      striker.in = false;
      s.score[s.turn] = Math.max(0, s.score[s.turn] - 1);
    }
    const left = s.d.slice(1).filter((x) => !x.in).length;
    if (!left) {
      setRows([
        { name: userName || "You", isUser: true, color: "#fff", value: `${s.score[0]} pts` },
        { name: opp.current.name, color: opp.current.color, value: `${s.score[1]} pts` },
      ].sort((a, b) => parseInt(b.value) - parseInt(a.value)));
      return;
    }
    const again = s.pocketedThisTurn > 0 && !s.foul;
    if (!again) s.turn = s.turn === 0 ? 1 : 0;
    s.pocketedThisTurn = 0;
    s.foul = false;
    striker.vx = 0;
    striker.vy = 0;
    striker.x = S / 2;
    striker.y = carromBaseline(S, s.turn === 0 ? "bottom" : "top");
    s.placing = true;
    if (s.turn === 1) {
      setMsg(`${opp.current.name} is aiming…`);
      setTimeout(() => {
        const shot = carromAiShot(s.d, S, "top", SKILL[level]);
        striker.x = shot.x;
        setTimeout(() => {
          striker.vx = shot.vx;
          striker.vy = shot.vy;
          s.shooting = true;
          s.placing = false;
          beep(330, 0.05);
        }, 600);
      }, 900);
    } else setMsg(again ? "Pocketed! Shoot again" : "Your turn: slide the striker, then drag back & release");
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (s.shooting) {
      const got = carromStep(s.d, dt, S);
      for (const p of got) {
        if (p.kind === "striker") s.foul = true;
        else {
          s.score[s.turn] += p.kind === "queen" ? 3 : 1;
          s.pocketedThisTurn++;
          gameApi.log(`${s.turn === 0 ? userName || "The user" : opp.current.name} pocketed ${p.kind === "queen" ? "the QUEEN (+3)" : `a ${p.kind} coin`}`);
          beep(660, 0.15, "triangle");
        }
      }
      if (!carromMoving(s.d)) {
        s.shooting = false;
        endTurn();
      }
    }
    const { size, ox, oy, k } = geom(w, h);
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#3b1d0e";
    c.fillRect(ox, oy, size, size);
    const m = carromMargin(S) * k;
    const wood = c.createLinearGradient(ox, oy, ox + size, oy + size);
    wood.addColorStop(0, "#f5deb3");
    wood.addColorStop(1, "#e2c08d");
    c.fillStyle = wood;
    c.fillRect(ox + m, oy + m, size - 2 * m, size - 2 * m);
    c.strokeStyle = "#7c2d12";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ox + size / 2, oy + size / 2, size * 0.12, 0, 7);
    c.stroke();
    for (const side of ["bottom", "top"] as const) {
      const y = oy + carromBaseline(S, side) * k;
      c.strokeRect(ox + size * 0.25, y - 14 * k * 1.6, size * 0.5, 28 * k * 1.6);
    }
    for (const [px, py] of carromPockets(S)) {
      c.fillStyle = "#111";
      c.beginPath();
      c.arc(ox + px * k, oy + py * k, carromPocketR(S) * k, 0, 7);
      c.fill();
    }
    for (const d of s.d) {
      if (d.in) continue;
      const col = d.kind === "striker" ? "#a855f7" : d.kind === "queen" ? "#e11d48" : d.kind === "white" ? "#fefce8" : "#1c1917";
      c.fillStyle = col;
      c.beginPath();
      c.arc(ox + d.x * k, oy + d.y * k, d.r * k, 0, 7);
      c.fill();
      c.strokeStyle = d.kind === "black" ? "#57534e" : "rgba(0,0,0,0.3)";
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(ox + d.x * k, oy + d.y * k, d.r * k * 0.65, 0, 7);
      c.stroke();
    }
    if (s.drag && s.aim) {
      const st0 = s.d[0];
      const dx = st0.x - s.aim.x;
      const dy = st0.y - s.aim.y;
      c.strokeStyle = "rgba(34,211,238,0.9)";
      c.setLineDash([8, 6]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ox + st0.x * k, oy + st0.y * k);
      c.lineTo(ox + (st0.x + dx * 2.2) * k, oy + (st0.y + dy * 2.2) * k);
      c.stroke();
      c.setLineDash([]);
    }
    c.fillStyle = "#fff";
    c.font = "800 14px Inter, sans-serif";
    c.textAlign = "left";
    c.fillText(`${opp.current.name}: ${s.score[1]}`, 12, 22);
    c.fillText(`${userName || "You"}: ${s.score[0]}`, 12, h - 12);
  };
  return (
    <GameShell title={`Carrom vs ${opp.current.name}`} onExit={onExit} onRestart={reset} right={<LevelPick v={level} set={setLevel} />}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y, cw, ch) => {
          const s = st.current;
          if (s.turn !== 0 || s.shooting || rows) return;
                    const { ox, oy, k } = geom(cw, ch);
          const bx = (x - ox) / k;
          const by = (y - oy) / k;
          const striker = s.d[0] as Disc;
          if (t === "down") {
            s.drag = Math.hypot(bx - striker.x, by - striker.y) < striker.r * 2.2 ? { x: bx, y: by } : null;
            if (!s.drag && Math.abs(by - carromBaseline(S, "bottom")) < 60) striker.x = clamp(bx, S * 0.27, S * 0.73);
          } else if (t === "move") {
            if (s.drag) s.aim = { x: bx, y: by };
            else if (Math.abs(by - carromBaseline(S, "bottom")) < 60 && s.placing) striker.x = clamp(bx, S * 0.27, S * 0.73);
          } else if (t === "up" && s.drag && s.aim) {
            const dx = striker.x - s.aim.x;
            const dy = striker.y - s.aim.y;
            const p = Math.min(1, Math.hypot(dx, dy) / 260);
            if (p > 0.05) {
              const l = Math.hypot(dx, dy);
              striker.vx = (dx / l) * S * 3.4 * p;
              striker.vy = (dy / l) * S * 3.4 * p;
              s.shooting = true;
              s.placing = false;
              setMsg("…");
              beep(330, 0.05);
            }
            s.drag = null;
            s.aim = null;
          }
        }}
      />
      <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-black/50 px-4 py-2 text-xs font-semibold text-white backdrop-blur">{msg}</div>
      <Results open={!!rows} title={rows && rows[0]?.isUser ? "You win at Carrom!" : `${opp.current.name} wins`} subtitle="Coin = 1 · Queen = 3 · Striker foul = −1" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
