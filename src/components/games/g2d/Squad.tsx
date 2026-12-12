"use client";

import { useEffect, useRef, useState } from "react";
import { Crown } from "lucide-react";
import { getModel } from "@/lib/models";
import { Banner, GameShell, HoldBtn, Joystick, Results, Stage, beep, colorOf, label, useGame, useKeys, type GameProps, type ResultRow } from "../kit";
import { clamp, rand } from "../logic";

const SQUAD = ["nextra", "jarvis", "sonnet", "solora", "sparco"];
const WW = 1800;
const WH = 1200;

interface Unit {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  cd: number;
  team: 0 | 1;
  respawn: number;
  kills: number;
  follow: boolean;
  isUser?: boolean;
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

/** 2D top-down squad shooter: you lead your AI squad against bot waves */
export function SquadShooter({ userName, onExit }: GameProps) {
  const keys = useKeys();
  const gameApi = useGame();
  const inp = useRef({ mx: 0, my: 0, fire: false, aim: null as null | [number, number] });
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [banner, setBanner] = useState("");
  const [chips, setChips] = useState<Array<{ id: string; name: string; color: string; follow: boolean; alive: boolean }>>([]);
  const st = useRef<{ u: Unit[]; b: Bullet[]; walls: number[][]; wave: number; t: number; over: boolean; next: number; cam: [number, number] } | null>(null);
  const leaderName = userName || "You";

  const sync = () => {
    const s = st.current;
    if (s) setChips(s.u.filter((u) => u.team === 0 && !u.isUser).map((u) => ({ id: u.id, name: u.name, color: u.color, follow: u.follow, alive: u.hp > 0 })));
  };
  const setFollow = (id: string, follow: boolean) => {
    const s = st.current;
    if (!s) return;
    s.u.filter((u) => u.team === 0 && !u.isUser && (id === "all" || u.id === id)).forEach((u) => (u.follow = follow));
    if (id === "all") gameApi.log(`${leaderName} (leader) told the squad to ${follow ? "FOLLOW" : "UNFOLLOW and hunt bots freely"}`);
    beep(660, 0.05);
    sync();
  };
  const reset = () => {
    const walls: number[][] = [];
    for (let i = 0; i < 16; i++) {
      const x = rand(150, WW - 300);
      const y = rand(150, WH - 250);
      if (Math.abs(x - WW / 2) < 160 && Math.abs(y - WH / 2) < 160) continue;
      walls.push([x, y, rand(60, 160), rand(40, 120)]);
    }
    const mk = (id: string, name: string, color: string, i: number, team: 0 | 1, isUser = false): Unit => ({ id, name, color, x: WW / 2 + (i - 2.5) * 40, y: WH / 2 + (isUser ? 0 : 50), hp: 100, max: 100, cd: 0, team, respawn: 0, kills: 0, follow: true, isUser });
    st.current = {
      u: [mk("user", leaderName, "#ffffff", 2.5, 0, true), ...SQUAD.map((id, i) => mk(id, getModel(id)?.name ?? id, colorOf(id), i, 0))],
      b: [],
      walls,
      wave: 0,
      t: 0,
      over: false,
      next: 1.5,
      cam: [0, 0],
    };
    setRows(null);
    sync();
    setBanner("YOU LEAD THE SQUAD");
    setTimeout(() => setBanner(""), 1500);
    gameApi.log(`${leaderName} led ${SQUAD.map((id) => getModel(id)?.name).join(", ")} against waves of enemy bots`);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hitWall = (s: NonNullable<typeof st.current>, x: number, y: number, r = 0) => s.walls.some(([wx, wy, ww, wh]) => x > wx - r && x < wx + ww + r && y > wy - r && y < wy + wh + r);
  const moveUnit = (s: NonNullable<typeof st.current>, u: Unit, gx: number, gy: number, speed: number, dt: number) => {
    const d = Math.hypot(gx - u.x, gy - u.y);
    if (d < 8) return;
    const nx = u.x + ((gx - u.x) / d) * Math.min(d, speed * dt);
    const ny = u.y + ((gy - u.y) / d) * Math.min(d, speed * dt);
    if (!hitWall(s, nx, u.y, 12)) u.x = clamp(nx, 20, WW - 20);
    if (!hitWall(s, u.x, ny, 12)) u.y = clamp(ny, 20, WH - 20);
  };

  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    s.t += dt;
    const me = s.u[0];
    const k = keys.current;
    if (!s.over) {
      if (!s.u.some((x) => x.team === 1 && x.hp > 0) && s.t > s.next) {
        s.wave++;
        const n = 4 + s.wave * 3;
        for (let i = 0; i < n; i++) {
          const side = Math.floor(Math.random() * 4);
          const x = side === 0 ? 40 : side === 1 ? WW - 40 : rand(40, WW - 40);
          const y = side === 2 ? 40 : side === 3 ? WH - 40 : rand(40, WH - 40);
          s.u.push({ id: `bot${s.wave}-${i}`, name: `Bot ${i + 1}`, color: "#94a3b8", x, y, hp: 40 + s.wave * 8, max: 40 + s.wave * 8, cd: rand(0.5, 1.5), team: 1, respawn: 0, kills: 0, follow: false });
        }
        setBanner(`WAVE ${s.wave}`);
        setTimeout(() => setBanner(""), 1100);
        gameApi.log(`Wave ${s.wave}: ${n} bots attacked ${leaderName}'s squad`);
        s.next = s.t + 3;
      }
      const mx = inp.current.mx + ((k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0));
      const my = inp.current.my + ((k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0));
      if (me.hp > 0 && (mx || my)) {
        const ml = Math.max(1, Math.hypot(mx, my));
        moveUnit(s, me, me.x + (mx / ml) * 100, me.y + (my / ml) * 100, 260, dt);
      }
      const shoot = (u: Unit, tx: number, ty: number, acc: number) => {
        const a = Math.atan2(ty - u.y, tx - u.x) + rand(-acc, acc);
        s.b.push({ x: u.x, y: u.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, team: u.team, life: 1.2, from: u });
      };
      const followers = s.u.filter((u) => u.team === 0 && !u.isUser && u.hp > 0 && u.follow);
      for (const u of s.u) {
        u.cd -= dt;
        if (u.hp <= 0) {
          if (u.team === 0 && !u.isUser) {
            u.respawn -= dt;
            if (u.respawn <= 0) {
              u.hp = u.max;
              u.x = me.x + rand(-30, 30);
              u.y = me.y + 40;
              sync();
            }
          }
          continue;
        }
        const foes = s.u.filter((v) => v.team !== u.team && v.hp > 0);
        const nearestOf = (list: Unit[]) => list.sort((p, q) => Math.hypot(p.x - u.x, p.y - u.y) - Math.hypot(q.x - u.x, q.y - u.y))[0];
        if (u.isUser) {
          const near = nearestOf(foes);
          const aim = inp.current.aim ?? (near && Math.hypot(near.x - u.x, near.y - u.y) < 520 ? [near.x, near.y] : null);
          if ((inp.current.fire || k.has(" ") || k.has("j")) && aim && u.cd <= 0) {
            u.cd = 0.16;
            shoot(u, aim[0], aim[1], 0.04);
            beep(880, 0.03, "square", 0.02);
          }
          continue;
        }
        if (u.team === 0) {
          const pool = u.follow ? foes.filter((v) => Math.hypot(v.x - me.x, v.y - me.y) < 380) : foes;
          const target = nearestOf(pool);
          if (u.follow) {
            const i = followers.indexOf(u);
            const ang = (i / Math.max(1, followers.length)) * Math.PI * 2 + s.t * 0.15;
            const r = 62 + (i % 2) * 22;
            moveUnit(s, u, me.x + Math.cos(ang) * r, me.y + Math.sin(ang) * r, 250, dt);
          } else if (target && Math.hypot(target.x - u.x, target.y - u.y) > 220) moveUnit(s, u, target.x, target.y, 230, dt);
          if (target && Math.hypot(target.x - u.x, target.y - u.y) < 480 && u.cd <= 0) {
            u.cd = rand(0.25, 0.4);
            shoot(u, target.x, target.y, 0.1);
          }
        } else {
          const near = nearestOf(foes);
          if (!near) continue;
          const d = Math.hypot(near.x - u.x, near.y - u.y);
          if (d > 160) moveUnit(s, u, near.x, near.y, 120, dt);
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
              if (u.team === 0 && !u.isUser) {
                u.respawn = 6;
                gameApi.log(`${u.name} went down — back in 6 seconds`);
                sync();
              }
              if (b.from.team === 0 && !b.from.isUser && b.from.kills % 5 === 0) gameApi.log(`${b.from.name} has destroyed ${b.from.kills} bots`);
            }
          }
        }
      }
      s.b = s.b.filter((b) => b.life > 0);
      s.u = s.u.filter((u) => u.team === 0 || u.hp > 0);
      if (me.hp <= 0) {
        s.over = true;
        gameApi.log(`The leader ${leaderName} fell on wave ${s.wave}`);
        setRows([
          ...s.u
            .filter((u) => u.team === 0)
            .sort((a, b) => b.kills - a.kills)
            .map((u): ResultRow => ({ name: u.isUser ? `${u.name} ♛ leader` : u.name, id: u.isUser ? undefined : u.id, color: u.color, isUser: u.isUser, value: `${u.kills} kills` })),
          { name: `Reached wave ${s.wave}`, color: "#f472b6", value: "" },
        ]);
      }
    }
    s.cam = [clamp(me.x - w / 2, 0, Math.max(0, WW - w)), clamp(me.y - h / 2, 0, Math.max(0, WH - h))];
    const [cx, cy] = s.cam;
    c.fillStyle = "#07040f";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(168,85,247,0.12)";
    c.lineWidth = 1;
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
      c.beginPath();
      if (u.team === 1) c.roundRect(x - 12, y - 12, 24, 24, 5);
      else c.arc(x, y, 15, 0, 7);
      c.fill();
      c.strokeStyle = u.team === 1 ? "#ef4444" : u.isUser ? "#facc15" : u.follow ? "#22d3ee" : "#c084fc";
      c.lineWidth = 2.5;
      c.stroke();
      c.fillStyle = "#0b0614";
      c.fillRect(x - 7, y - 4, 14, 6);
      c.fillStyle = "rgba(0,0,0,0.6)";
      c.fillRect(x - 16, y - 26, 32, 4);
      c.fillStyle = u.team === 0 ? "#34d399" : "#fb7185";
      c.fillRect(x - 16, y - 26, (32 * Math.max(0, u.hp)) / u.max, 4);
      if (u.team === 0) label(c, `${u.isUser ? "♛ " : ""}${u.name}`, x, y - 28, u.isUser ? "#fff" : u.color, 10);
    }
    c.fillStyle = "#fff";
    c.font = "800 13px Inter, sans-serif";
    c.textAlign = "left";
    c.fillText(`Wave ${s.wave} · HP ${Math.max(0, Math.round(me.hp))} · Kills ${me.kills}`, 12, h - 12);
  };

  return (
    <GameShell title="Shooting Squad · You lead" onExit={onExit} onRestart={reset}>
      <Stage
        onFrame={frame}
        onPointer={(t, x, y) => {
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
      <div className="absolute inset-x-2 top-2 z-10 flex items-center gap-1 overflow-x-auto rounded-2xl bg-black/50 p-1.5">
        <span className="og-ico shrink-0 px-1 text-amber-300">
          <Crown className="h-4 w-4" />
        </span>
        <button className="shrink-0 rounded-full bg-cyan-500/30 px-2.5 py-1 text-[11px] font-bold text-white" onClick={() => setFollow("all", true)}>
          All follow
        </button>
        <button className="shrink-0 rounded-full bg-fuchsia-500/30 px-2.5 py-1 text-[11px] font-bold text-white" onClick={() => setFollow("all", false)}>
          All unfollow
        </button>
        {chips.map((m) => (
          <button key={m.id} onClick={() => setFollow(m.id, !m.follow)} className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-white ${m.alive ? "" : "opacity-40"} ${m.follow ? "bg-cyan-500/20" : "bg-fuchsia-500/25"}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
            {m.name} · {m.follow ? "follow" : "free"}
          </button>
        ))}
      </div>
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
      <Results open={!!rows} title="Squad down!" subtitle={`Leader ${leaderName} ♛ and the AI squad vs bot waves`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
