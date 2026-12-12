"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { useGame, Banner, GameShell, HoldBtn, Results, Stage, aiLine, beep, label, roster, useKeys, userPlayer, type GameProps, type Player, type ResultRow } from "../kit";
import { rand } from "../logic";

const TRACK = 1000;
const PX = 9;
const height = (m: number) => 70 * Math.sin(m / 34) + 38 * Math.sin(m / 11.5 + 1.3) + 16 * Math.sin(m / 5.3);
const slope = (m: number) => (height(m + 0.5) - height(m - 0.5)) / PX;

interface Car extends Player {
  pos: number;
  vel: number;
  max: number;
  accel: number;
  lane: number;
  finish: number;
  burst: number;
  line?: string;
}

export default function Racing({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const keys = useKeys();
  const input = useRef({ run: false, back: false });
  const [banner, setBanner] = useState("3");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const st = useRef<{ cars: Car[]; t: number; start: number; over: boolean; cam: number } | null>(null);

  const reset = () => {
    const ais = roster(11, ["jarvis", "nextra", "sonnet", "solora"]);
    const all: Player[] = [userPlayer(userName), ...ais];
    st.current = {
      cars: all.map((p, i) => ({ ...p, pos: 0, vel: 0, max: p.isUser ? 34 : rand(29, 34.5), accel: p.isUser ? 9 : rand(7, 9.5), lane: i % 4, finish: 0, burst: 0 })),
      t: 0,
      start: 3.2,
      over: false,
      cam: 0,
    };
    setRows(null);
    setBanner("3");
    [3, 2, 1].forEach((n, i) => setTimeout(() => (setBanner(String(n)), beep(440, 0.12)), i * 1000));
    setTimeout(() => (setBanner("GO!"), beep(880, 0.3)), 3000);
    setTimeout(() => setBanner(""), 3800);
    const pickAi = ais[Math.floor(Math.random() * ais.length)];
    void aiLine(pickAi.id, "We're about to start a car race with the user. Hype it up.").then((l) => {
      const car = st.current?.cars.find((c) => c.id === pickAi.id);
      if (car && l) {
        car.line = l;
        gameApi.log(`${pickAi.name} said before the race: "${l}"`);
      }
    });
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishRace = () => {
    const s = st.current;
    if (!s || s.over) return;
    s.over = true;
    const sorted = [...s.cars].sort((a, b) => (a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.pos - a.pos));
    setRows(sorted.map((c) => ({ name: c.name, color: c.color, isUser: c.isUser, value: c.finish ? `${c.finish.toFixed(2)}s` : `${Math.round(c.pos)}m` })));
  };

  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number, time: number) => {
    const s = st.current;
    if (!s) return;
    s.t += dt;
    const racing = s.t > s.start && !s.over;
    const k = keys.current;
    const run = input.current.run || k.has("arrowright") || k.has("d") || k.has("arrowup") || k.has("w");
    const back = input.current.back || k.has("arrowleft") || k.has("a") || k.has("arrowdown") || k.has("s");
    for (const car of s.cars) {
      if (!racing || car.finish) {
        car.vel *= 0.97;
      } else {
        const sl = slope(car.pos);
        const grav = -sl * 10;
        let thr = 0;
        if (car.isUser) thr = run ? 1 : back ? -1.2 : -0.15;
        else {
          car.burst -= dt;
          if (car.burst < -rand(2, 5)) car.burst = rand(0.6, 1.4);
          thr = car.burst > 0 ? 1.15 : rand(0.75, 1);
          const user = s.cars[0];
          if (car.pos > user.pos + 60) thr *= 0.85;
        }
        car.vel += (thr * car.accel + grav) * dt;
        car.vel = Math.max(-8, Math.min(car.max * (car.burst > 0 ? 1.08 : 1), car.vel));
      }
      car.pos = Math.max(0, car.pos + car.vel * dt);
      if (!car.finish && car.pos >= TRACK) {
        car.finish = s.t - s.start;
        if (car.isUser) beep(1046, 0.4, "triangle");
        const place = s.cars.filter((x) => x.finish).length;
        if (place <= 3 || car.isUser) gameApi.log(`${car.isUser ? `${car.name} (the user)` : car.name} crossed the 1000m finish line in position ${place} after ${car.finish.toFixed(1)}s`);
      }
    }
    if (racing && (s.cars[0].finish || s.cars.every((x) => x.finish))) {
      if (s.cars.filter((x) => x.finish).length >= 3 || s.cars.every((x) => x.finish)) finishRace();
    }
    const user = s.cars[0];
    s.cam += (user.pos * PX - w * 0.32 - s.cam) * Math.min(1, dt * 6);
    const cam = s.cam;
    const roadY = h * 0.62;
    const yAt = (m: number) => roadY - height(m) * Math.min(1, h / 520);

    // sky & parallax
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#12052e");
    sky.addColorStop(0.6, "#3b0d63");
    sky.addColorStop(1, "#0b0614");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 40; i++) c.fillRect((i * 97 - cam * 0.05) % w < 0 ? ((i * 97 - cam * 0.05) % w) + w : (i * 97 - cam * 0.05) % w, (i * 53) % (h * 0.4), 1.5, 1.5);
    for (const [f, col, amp] of [
      [0.15, "#2a0d4a", 0.22],
      [0.35, "#3b1166", 0.15],
    ] as Array<[number, string, number]>) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) c.lineTo(x, h * 0.55 - Math.sin((x + cam * f) / 140) * h * amp - Math.sin((x + cam * f) / 53) * h * amp * 0.3);
      c.lineTo(w, h);
      c.fill();
    }
    // road
    const m0 = cam / PX;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, yAt(m0 + x / PX) + 26);
    c.lineTo(w, h);
    c.fillStyle = "#140a24";
    c.fill();
    c.beginPath();
    for (let x = 0; x <= w; x += 6) c.lineTo(x, yAt(m0 + x / PX) - 18);
    for (let x = w; x >= 0; x -= 6) c.lineTo(x, yAt(m0 + x / PX) + 26);
    c.closePath();
    c.fillStyle = "#2a2140";
    c.fill();
    c.strokeStyle = "#a855f7";
    c.lineWidth = 3;
    c.shadowColor = "#a855f7";
    c.shadowBlur = 12;
    c.beginPath();
    for (let x = 0; x <= w; x += 6) c.lineTo(x, yAt(m0 + x / PX) - 18);
    c.stroke();
    c.shadowBlur = 0;
    c.setLineDash([18, 16]);
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= w; x += 6) c.lineTo(x, yAt(m0 + x / PX) + 4);
    c.stroke();
    c.setLineDash([]);
    // distance markers & finish
    for (let m = Math.ceil(m0 / 100) * 100; m < m0 + w / PX; m += 100) {
      const x = m * PX - cam;
      c.fillStyle = "rgba(255,255,255,0.5)";
      c.font = "700 11px Inter, sans-serif";
      c.textAlign = "center";
      c.fillText(`${m}m`, x, yAt(m) + 44);
    }
    const fx = TRACK * PX - cam;
    if (fx > -40 && fx < w + 40) {
      for (let i = 0; i < 10; i++) {
        c.fillStyle = i % 2 ? "#fff" : "#000";
        c.fillRect(fx, yAt(TRACK) - 18 + i * 4.4, 8, 4.4);
        c.fillStyle = i % 2 ? "#000" : "#fff";
        c.fillRect(fx + 8, yAt(TRACK) - 18 + i * 4.4, 8, 4.4);
      }
      c.fillStyle = "#facc15";
      c.fillRect(fx + 6, yAt(TRACK) - 90, 3, 72);
      label(c, "FINISH 1000m", fx + 8, yAt(TRACK) - 90, "#facc15", 12);
    }
    // cars (far lanes first)
    const order = [...s.cars].sort((a, b) => a.lane - b.lane || (a.isUser ? 1 : 0) - (b.isUser ? 1 : 0));
    for (const car of order) {
      const x = car.pos * PX - cam;
      if (x < -80 || x > w + 80) continue;
      const laneOff = (car.lane - 1.5) * 8;
      const y = yAt(car.pos) - 2 + laneOff;
      const ang = Math.atan(slope(car.pos) * Math.min(1, h / 520));
      c.save();
      c.translate(x, y);
      c.rotate(-ang);
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.beginPath();
      c.ellipse(0, 6, 26, 5, 0, 0, 7);
      c.fill();
      const g = c.createLinearGradient(0, -22, 0, 0);
      g.addColorStop(0, car.color);
      g.addColorStop(1, "#1e1b4b");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-26, -2);
      c.lineTo(-24, -12);
      c.lineTo(-10, -14);
      c.lineTo(-4, -22);
      c.lineTo(12, -22);
      c.lineTo(20, -13);
      c.lineTo(27, -10);
      c.lineTo(28, -2);
      c.closePath();
      c.fill();
      if (car.isUser) {
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.stroke();
      }
      c.fillStyle = "rgba(186,230,253,0.8)";
      c.beginPath();
      c.moveTo(-2, -20);
      c.lineTo(11, -20);
      c.lineTo(17, -13);
      c.lineTo(-6, -13);
      c.closePath();
      c.fill();
      for (const wx of [-15, 17]) {
        c.fillStyle = "#0b0614";
        c.beginPath();
        c.arc(wx, -1, 6.5, 0, 7);
        c.fill();
        c.strokeStyle = car.color;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(wx, -1, 3.5, time * car.vel * 0.4, time * car.vel * 0.4 + 4.5);
        c.stroke();
      }
      if (car.vel > 20) {
        c.strokeStyle = "rgba(255,255,255,0.35)";
        c.lineWidth = 1.5;
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(-30 - i * 6, -8 + i * 4);
          c.lineTo(-48 - i * 10, -8 + i * 4);
          c.stroke();
        }
      }
      c.restore();
      label(c, car.isUser ? `${car.name} (You)` : car.name, x, y - 28, car.isUser ? "#fff" : car.color, car.isUser ? 12 : 10);
      if (car.line && s.t < 9) label(c, car.line.slice(0, 48), x, y - 46, "#e9d5ff", 10);
    }
    // HUD: mini-map
    const mx = 14;
    const mw = w - 28;
    c.fillStyle = "rgba(10,4,24,0.6)";
    c.beginPath();
    c.roundRect(mx, 10, mw, 26, 13);
    c.fill();
    for (const car of s.cars) {
      const px = mx + 12 + (Math.min(TRACK, car.pos) / TRACK) * (mw - 24);
      c.fillStyle = car.color;
      c.beginPath();
      c.arc(px, 23, car.isUser ? 6 : 4, 0, 7);
      c.fill();
      if (car.isUser) {
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.stroke();
      }
    }
    const place = [...s.cars].sort((a, b) => b.pos - a.pos).findIndex((x) => x.isUser) + 1;
    c.fillStyle = "#fff";
    c.font = "800 14px Inter, sans-serif";
    c.textAlign = "left";
    c.fillText(`${Math.round(user.pos)} / ${TRACK}m · ${Math.round(user.vel * 3.6)} km/h · P${place}/${s.cars.length}`, 16, 56);
    if (racing) c.fillText(`${(s.t - s.start).toFixed(1)}s`, 16, 76);
  };

  return (
    <GameShell title="Racing · 1000m" onExit={onExit} onRestart={reset}>
      <Stage onFrame={frame} />
      <Banner text={banner} />
      <div className="absolute bottom-4 left-4 z-10 flex gap-2">
        <HoldBtn big label={<span className="flex flex-col items-center"><ChevronsLeft className="h-6 w-6" />Back</span>} onHold={(d) => (input.current.back = d)} />
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex gap-2">
        <HoldBtn big label={<span className="flex flex-col items-center"><ChevronsRight className="h-6 w-6" />Run</span>} onHold={(d) => (input.current.run = d)} className="!h-20 !w-20" />
      </div>
      <Results open={!!rows} title="Race finished!" subtitle="1st · 2nd · 3rd and lap times" rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
