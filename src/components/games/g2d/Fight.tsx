"use client";

import { useEffect, useRef, useState } from "react";
import { Crown, Users, X } from "lucide-react";
import { Banner, GameShell, HoldBtn, Joystick, Results, Stage, beep, roster, useGame, useKeys, userPlayer, type GameProps, type Player, type ResultRow } from "../kit";
import { pick, rand } from "../logic";

type Order = "attack" | "defend" | "follow";
interface F extends Player {
  team: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  face: 1 | -1;
  cd: number;
  sp: number;
  hurt: number;
  atk: number;
  leader: boolean;
  boss: boolean;
  bot: boolean;
  follow: boolean;
  kills: number;
  aggro: number;
}
interface FX {
  x: number;
  y: number;
  t: number;
  c: string;
  txt?: string;
}
const W = 2600;
const GROUND = 0;
const BOT_COLORS = ["#94a3b8", "#64748b", "#a1a1aa", "#9ca3af"];

export default function Fight({ userName, onExit }: GameProps) {
  const keys = useKeys();
  const gameApi = useGame();
  const inp = useRef({ x: 0, jump: false, hit: false, run: false, sp: false });
  const [banner, setBanner] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [say, setSay] = useState("");
  const [squad, setSquad] = useState<Array<{ id: string; name: string; follow: boolean; alive: boolean }>>([]);
  const [panel, setPanel] = useState(false);
  const [enemyOrder, setEnemyOrder] = useState<Order>("attack");
  const st = useRef<{ f: F[]; t: number; start: number; over: boolean; cam: number; order: Order; nextOrder: number; fx: FX[]; logged: number } | null>(null);
  const leaderName = userName || "You";

  const syncSquad = () => {
    const s = st.current;
    if (s) setSquad(s.f.filter((x) => x.team === 0 && !x.leader).map((x) => ({ id: x.id, name: x.name, follow: x.follow, alive: x.hp > 0 })));
  };
  const setFollow = (id: string, follow: boolean) => {
    const s = st.current;
    if (!s) return;
    const list = s.f.filter((x) => x.team === 0 && !x.leader && (id === "all" || x.id === id));
    list.forEach((x) => (x.follow = follow));
    if (id === "all") {
      setSay(follow ? "Squad: following you, leader!" : "Squad: unfollowing — attacking freely!");
      gameApi.log(`${leaderName} (leader) ordered the whole squad to ${follow ? "FOLLOW" : "UNFOLLOW and attack freely"}`);
    } else if (list[0]) setSay(`${list[0].name}: ${follow ? "Following you, leader!" : "Going solo!"}`);
    beep(660, 0.06);
    syncSquad();
  };

  const reset = () => {
    const mates = roster(11, ["squid", "nextra", "elina", "sparco", "jarvis"]);
    const mk = (p: Player, team: 0 | 1, i: number, extra: Partial<F> = {}): F => ({
      ...p,
      team,
      x: team === 0 ? 200 + (i % 6) * 70 : W - 200 - (i % 6) * 70,
      y: GROUND,
      vx: 0,
      vy: 0,
      hp: 100,
      max: 100,
      face: team === 0 ? 1 : -1,
      cd: 0,
      sp: 0,
      hurt: 0,
      atk: 0,
      leader: false,
      boss: false,
      bot: false,
      follow: true,
      kills: 0,
      aggro: rand(0.7, 1.2),
      ...extra,
    });
    const f: F[] = [mk(userPlayer(userName), 0, 0, { leader: true }), ...mates.map((p, i) => mk(p, 0, i + 1))];
    for (let i = 0; i < 12; i++) {
      const boss = i === 0;
      f.push(mk({ id: `bot${i}`, name: boss ? "Bot Boss" : `Bot ${String(i).padStart(2, "0")}`, color: boss ? "#ef4444" : BOT_COLORS[i % 4] }, 1, i, { bot: true, boss, hp: boss ? 180 : 100, max: boss ? 180 : 100, aggro: rand(0.6, 1.05) }));
    }
    st.current = { f, t: 0, start: 5, over: false, cam: 0, order: "attack", nextOrder: 8, fx: [], logged: 0 };
    setRows(null);
    setPanel(false);
    setEnemyOrder("attack");
    syncSquad();
    setSay("You are the leader ♛ — all 11 AIs (with Squid) follow you. The enemies are bots led by the Bot Boss!");
    gameApi.log(`${leaderName} led ${mates.map((m) => m.name).join(", ")} against 12 enemy bots and the Bot Boss`);
    [5, 4, 3, 2, 1].forEach((n, i) => setTimeout(() => (setBanner(String(n)), beep(400 + i * 60, 0.12)), i * 1000));
    setTimeout(() => (setBanner("FIGHT!"), beep(900, 0.35, "sawtooth")), 5000);
    setTimeout(() => setBanner(""), 5800);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const strike = (s: NonNullable<typeof st.current>, a: F, power: number, range: number, area = false) => {
    let hit = false;
    for (const b of s.f) {
      if (b.team === a.team || b.hp <= 0) continue;
      const dx = b.x - a.x;
      if (Math.abs(b.y - a.y) > 60) continue;
      if (area ? Math.abs(dx) < range : dx * a.face > -10 && Math.abs(dx) < range) {
        const dmg = power * rand(0.8, 1.2);
        b.hp -= dmg;
        b.hurt = 0.25;
        b.vx += (area ? Math.sign(dx) || 1 : a.face) * (area ? 240 : 160);
        b.vy = area ? 260 : 120;
        s.fx.push({ x: b.x, y: b.y + 60, t: 0.6, c: a.team === 0 ? "#22d3ee" : "#f472b6", txt: `-${Math.round(dmg)}` });
        hit = true;
        if (b.hp <= 0) {
          b.hp = 0;
          a.kills++;
          s.fx.push({ x: b.x, y: b.y + 90, t: 1, c: "#facc15", txt: "K.O." });
          const notable = a.leader || b.boss || b.team === 0 || a.id === "squid" || a.kills === 3 || s.logged < 4;
          if (notable) {
            s.logged++;
            gameApi.log(`${a.name}${a.leader ? " (leader)" : ""} knocked out ${b.name}${a.kills >= 3 ? ` — ${a.kills} KOs` : ""}`);
          }
          if (b.team === 0 && !b.leader) syncSquad();
        }
      }
    }
    if (hit) beep(area ? 140 : 220, 0.07, "square", 0.04);
  };

  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    s.t += dt;
    const live = s.t > s.start && !s.over;
    const k = keys.current;
    const me = s.f[0];
    const ix = inp.current.x || (k.has("arrowright") || k.has("d") ? 1 : 0) - (k.has("arrowleft") || k.has("a") ? 1 : 0);
    const running = inp.current.run || k.has("shift");
    if (live && s.t > s.nextOrder) {
      const alive = (t: number) => s.f.filter((x) => x.team === t && x.hp > 0).length;
      const o: Order = alive(1) < alive(0) - 2 ? "defend" : alive(1) > alive(0) + 2 ? "attack" : pick<Order>(["attack", "attack", "follow"]);
      if (o !== s.order) {
        s.order = o;
        setEnemyOrder(o);
        setSay(`Bot Boss orders the bots: ${o.toUpperCase()}!`);
      }
      s.nextOrder = s.t + rand(7, 12);
    }
    let followIdx = 0;
    for (const a of s.f) {
      a.cd -= dt;
      a.sp -= dt;
      a.hurt -= dt;
      a.atk -= dt;
      if (a.hp <= 0) {
        a.vx *= 0.9;
      } else if (live && a.hurt <= 0) {
        if (a.leader) {
          a.vx = ix * (running ? 380 : 220);
          if (ix) a.face = ix > 0 ? 1 : -1;
          if ((inp.current.jump || k.has("w") || k.has(" ") || k.has("arrowup")) && a.y <= GROUND) a.vy = 520;
          if ((inp.current.hit || k.has("j")) && a.cd <= 0) {
            a.cd = 0.32;
            a.atk = 0.18;
            strike(s, a, 12, 70);
          }
          if ((inp.current.sp || k.has("k")) && a.sp <= 0) {
            a.sp = 4;
            a.atk = 0.4;
            s.fx.push({ x: a.x, y: a.y + 30, t: 0.5, c: "#a855f7", txt: "SPECIAL" });
            strike(s, a, 26, 150, true);
          }
        } else {
          const foes = s.f.filter((b) => b.team !== a.team && b.hp > 0);
          const byDist = (p: F, q: F) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x);
          let target: F | undefined;
          let goal: number;
          if (a.team === 0) {
            target = (a.follow ? foes.filter((b) => Math.abs(b.x - me.x) < 300) : foes).sort(byDist)[0];
            if (target) goal = target.x - Math.sign(target.x - a.x || 1) * 46;
            else if (a.follow) {
              const idx = followIdx++;
              goal = me.x - me.face * (55 + (idx % 6) * 30) + (Math.floor(idx / 6) ? 18 : 0);
            } else goal = a.x;
          } else {
            const boss = s.f.find((x) => x.team === 1 && x.boss && x.hp > 0) ?? a;
            const anchor = s.order === "attack" ? a : boss;
            const range = s.order === "attack" ? 9999 : s.order === "defend" ? 320 : 180;
            target = foes.filter((b) => Math.abs(b.x - anchor.x) < range).sort(byDist)[0];
            goal = target ? target.x - Math.sign(target.x - a.x || 1) * 46 : s.order === "attack" ? 100 : boss.x + 70;
          }
          const dx = goal - a.x;
          a.vx = Math.abs(dx) > 12 ? Math.sign(dx) * (a.team === 0 ? 215 : 185) * a.aggro : 0;
          if (target) a.face = target.x > a.x ? 1 : -1;
          else if (a.vx) a.face = a.vx > 0 ? 1 : -1;
          if (target && Math.abs(target.x - a.x) < 72 && a.cd <= 0 && Math.random() < 0.6) {
            a.cd = rand(0.45, 0.8) / a.aggro;
            a.atk = 0.18;
            strike(s, a, (a.boss ? 14 : 9) + a.aggro * 3, 72);
          }
          if (target && a.sp <= 0 && Math.abs(target.x - a.x) < 120 && Math.random() < 0.01) {
            a.sp = 7;
            a.atk = 0.4;
            strike(s, a, 20, 140, true);
          }
          if (Math.random() < 0.004 && a.y <= GROUND) a.vy = 420;
        }
      }
      a.vy -= 1300 * dt;
      a.x = Math.max(30, Math.min(W - 30, a.x + a.vx * dt));
      a.y = Math.max(GROUND, a.y + a.vy * dt);
      if (a.y <= GROUND) a.vy = Math.max(0, a.vy);
      if (a.hp <= 0 || a.hurt > 0) a.vx *= 0.88;
    }
    if (live) {
      const alive0 = s.f.filter((x) => x.team === 0 && x.hp > 0).length;
      const alive1 = s.f.filter((x) => x.team === 1 && x.hp > 0).length;
      if (!alive1 || me.hp <= 0) {
        s.over = true;
        const won = alive1 === 0;
        gameApi.log(won ? `${leaderName}'s squad destroyed every bot` : `The bots knocked out the leader ${leaderName} (${alive0 - 1} AIs still standing)`);
        setBanner(won ? "VICTORY" : "DEFEAT");
        setTimeout(() => {
          setBanner("");
          setRows(
            [...s.f]
              .filter((x) => x.team === 0)
              .sort((p, q) => q.kills - p.kills || q.hp - p.hp)
              .map((x) => ({ name: `${x.name}${x.leader ? " ♛ leader" : ""}`, id: x.leader ? undefined : x.id, color: x.leader ? "#ffffff" : x.color, isUser: x.leader, value: `${x.kills} KO · ${Math.round(x.hp)} HP` }))
              .concat([{ name: won ? "All 12 bots destroyed" : `Bots left: ${alive1}`, id: undefined, color: "#f472b6", isUser: false, value: "" }]),
          );
        }, 1500);
      }
    }
    s.fx = s.fx.filter((e) => (e.t -= dt) > 0);
    s.cam += (me.x - w / 2 - s.cam) * Math.min(1, dt * 5);
    s.cam = Math.max(0, Math.min(W - w, s.cam));
    const gy = h * 0.78;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1a0533");
    g.addColorStop(1, "#05020c");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(168,85,247,0.12)";
    for (let x = -(s.cam * 0.5) % 60; x < w; x += 60) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, gy);
      c.stroke();
    }
    c.fillStyle = "#130a24";
    c.fillRect(0, gy, w, h - gy);
    c.fillStyle = "#a855f7";
    c.fillRect(0, gy, w, 3);
    for (const a of [...s.f].sort((p, q) => (p.hp > 0 ? 1 : 0) - (q.hp > 0 ? 1 : 0))) {
      const x = a.x - s.cam;
      if (x < -60 || x > w + 60) continue;
      const y = gy - a.y;
      const scale = a.boss ? 1.3 : 1;
      c.save();
      c.globalAlpha = a.hp > 0 ? 1 : 0.35;
      c.translate(x, y);
      c.scale(scale, scale);
      if (a.hp <= 0) c.rotate(a.face * 1.4);
      const tc = a.team === 0 ? (a.follow || a.leader ? "#22d3ee" : "#c084fc") : "#f472b6";
      c.fillStyle = "rgba(0,0,0,0.4)";
      c.beginPath();
      c.ellipse(0, 0, 18, 4, 0, 0, 7);
      c.fill();
      c.fillStyle = a.hurt > 0 ? "#fff" : a.color;
      c.beginPath();
      c.roundRect(-11, -46, 22, 32, a.bot ? 4 : 8);
      c.fill();
      c.strokeStyle = tc;
      c.lineWidth = a.leader ? 3 : 1.5;
      c.stroke();
      c.fillStyle = a.bot ? "#334155" : "#e9e5f5";
      c.beginPath();
      if (a.bot) c.roundRect(-12, -68, 24, 22, 5);
      else c.arc(0, -56, 12, 0, 7);
      c.fill();
      c.fillStyle = "#0b0614";
      c.beginPath();
      c.roundRect(-8 + a.face * 2, -61, 16, 9, 4);
      c.fill();
      c.fillStyle = a.bot ? "#ef4444" : tc;
      c.fillRect(-4 + a.face * 3, -58, 2.5, 3);
      c.fillRect(2 + a.face * 3, -58, 2.5, 3);
      if (a.leader || a.boss) {
        c.fillStyle = a.leader ? "#facc15" : "#ef4444";
        c.beginPath();
        c.moveTo(-8, -72);
        c.lineTo(-8, -80);
        c.lineTo(-3, -75);
        c.lineTo(0, -82);
        c.lineTo(3, -75);
        c.lineTo(8, -80);
        c.lineTo(8, -72);
        c.closePath();
        c.fill();
      }
      c.strokeStyle = a.color;
      c.lineWidth = 5;
      c.lineCap = "round";
      const swing = a.atk > 0 ? 26 : 8;
      c.beginPath();
      c.moveTo(a.face * 6, -38);
      c.lineTo(a.face * (14 + swing), -36 - (a.atk > 0 ? 4 : -6));
      c.stroke();
      const step = Math.sin(performance.now() / 90) * (Math.abs(a.vx) > 10 ? 7 : 0);
      c.beginPath();
      c.moveTo(-5, -14);
      c.lineTo(-6 + step, 0);
      c.moveTo(5, -14);
      c.lineTo(6 - step, 0);
      c.stroke();
      c.restore();
      if (a.hp > 0) {
        const top = y - 88 * scale;
        c.fillStyle = "rgba(0,0,0,0.6)";
        c.fillRect(x - 18, top, 36, 5);
        c.fillStyle = a.hp / a.max > 0.5 ? "#34d399" : a.hp / a.max > 0.25 ? "#facc15" : "#fb7185";
        c.fillRect(x - 18, top, (36 * a.hp) / a.max, 5);
        c.font = `${a.leader ? 800 : 700} 10px Inter, sans-serif`;
        c.textAlign = "center";
        c.fillStyle = a.leader ? "#fff" : tc;
        c.fillText(`${a.leader ? "♛ " : ""}${a.name}`, x, top - 4);
      }
    }
    for (const e of s.fx) {
      c.globalAlpha = Math.min(1, e.t * 2);
      c.fillStyle = e.c;
      c.font = "900 15px Inter, sans-serif";
      c.textAlign = "center";
      c.fillText(e.txt ?? "", e.x - s.cam, gy - e.y - (1 - e.t) * 30);
      c.globalAlpha = 1;
    }
    const alive0 = s.f.filter((x) => x.team === 0 && x.hp > 0).length;
    const alive1 = s.f.filter((x) => x.team === 1 && x.hp > 0).length;
    c.font = "800 13px Inter, sans-serif";
    c.textAlign = "left";
    c.fillStyle = "#22d3ee";
    c.fillText(`YOUR SQUAD ${alive0}/12`, 14, 22);
    c.textAlign = "right";
    c.fillStyle = "#f472b6";
    c.fillText(`BOTS ${alive1}/12`, w - 14, 22);
    c.fillStyle = "rgba(0,0,0,0.5)";
    c.fillRect(14, 30, 160, 10);
    c.fillStyle = "#34d399";
    c.fillRect(14, 30, 1.6 * Math.max(0, me.hp), 10);
    c.textAlign = "left";
    c.fillStyle = "#fff";
    c.font = "700 10px Inter, sans-serif";
    c.fillText(`HP ${Math.round(me.hp)} · special ${me.sp > 0 ? me.sp.toFixed(1) + "s" : "ready"}`, 14, 54);
  };

  const following = squad.filter((x) => x.follow).length;
  return (
    <GameShell title="Fight Squad · You lead" onExit={onExit} onRestart={reset} right={<span className="hidden text-[11px] text-[var(--muted)] sm:block">Bot Boss order: {enemyOrder}</span>}>
      <Stage onFrame={frame} />
      <Banner text={banner} sub={banner && /^\d$/.test(banner) ? "You are the leader — your AIs follow you" : undefined} />
      <div className="absolute left-1/2 top-12 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl bg-black/50 p-1.5">
        <span className="og-ico px-1 text-amber-300">
          <Crown className="h-4 w-4" />
        </span>
        <button className="rounded-full bg-cyan-500/30 px-2.5 py-1 text-[11px] font-bold text-white" onClick={() => setFollow("all", true)}>
          All follow
        </button>
        <button className="rounded-full bg-fuchsia-500/30 px-2.5 py-1 text-[11px] font-bold text-white" onClick={() => setFollow("all", false)}>
          All unfollow
        </button>
        <button className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white" onClick={() => setPanel((p) => !p)}>
          <Users className="h-3 w-3" /> {following}/{squad.length}
        </button>
      </div>
      {panel && (
        <div className="absolute left-1/2 top-24 z-20 w-72 -translate-x-1/2 rounded-2xl border border-white/15 bg-[#0d0820]/95 p-2 text-white">
          <div className="mb-1 flex items-center px-1 text-xs font-bold">
            <span className="flex-1">Tap an AI to follow / unfollow</span>
            <button onClick={() => setPanel(false)} aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid max-h-60 grid-cols-2 gap-1 overflow-y-auto">
            {squad.map((m) => (
              <button key={m.id} onClick={() => setFollow(m.id, !m.follow)} className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] ${m.alive ? "" : "opacity-40"} ${m.follow ? "bg-cyan-500/20" : "bg-fuchsia-500/20"}`}>
                <span className="truncate font-semibold">{m.name}</span>
                <span className="ml-1 shrink-0 text-[9px] font-bold">{m.follow ? "FOLLOW" : "FREE"}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {say && <div className="pointer-events-none absolute left-1/2 top-[88px] z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-black/45 px-3 py-1 text-xs text-cyan-100">{say}</div>}
      <div className="absolute bottom-4 left-4 z-10">
        <Joystick onMove={(x) => (inp.current.x = Math.abs(x) > 0.2 ? Math.sign(x) : 0)} size={110} />
      </div>
      <div className="absolute bottom-4 right-4 z-10 grid grid-cols-2 gap-2">
        <HoldBtn label="Jump" onHold={(d) => (inp.current.jump = d)} />
        <HoldBtn label="Special" onHold={(d) => (inp.current.sp = d)} />
        <HoldBtn label="Run" onHold={(d) => (inp.current.run = d)} />
        <HoldBtn big label="HIT" onHold={(d) => (inp.current.hit = d)} />
      </div>
      <Results open={!!rows} title={st.current && !st.current.f.some((x) => x.team === 1 && x.hp > 0) ? "Your squad wins!" : "The bots won this time"} subtitle="Your squad — knockouts" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
