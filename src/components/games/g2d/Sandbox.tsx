"use client";

import { useEffect, useRef, useState } from "react";
import { Hammer, Loader2, Star, Undo2 } from "lucide-react";
import { ModelAvatar } from "../../Avatars";
import { useGame, Chip, GameShell, HoldBtn, Joystick, Stage, aiLine, aiPlayer, beep, label, useKeys, type GameProps } from "../kit";
import { rand } from "../logic";

/* ======================= MINECRAFT 2D ======================= */
const BLOCKS = [
  { id: 1, name: "Grass", c: "#4ade80", top: "#22c55e" },
  { id: 2, name: "Dirt", c: "#92400e" },
  { id: 3, name: "Stone", c: "#64748b" },
  { id: 4, name: "Wood", c: "#a16207" },
  { id: 5, name: "Leaves", c: "#15803d" },
  { id: 6, name: "Diamond", c: "#67e8f9" },
  { id: 7, name: "Glass", c: "#c7d2fe" },
  { id: 8, name: "Neon", c: "#e879f9" },
];
const TS = 28;
const MW = 140;
const MH = 44;
export function Minecraft2D({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const gathered = useRef(0);
  const placed = useRef(0);
  const keys = useKeys();
  const inp = useRef({ x: 0, jump: false });
  const [sel, setSel] = useState(4);
  const [mode, setMode] = useState<"break" | "place">("break");
  const [inv, setInv] = useState<Record<number, number>>({ 1: 10, 2: 10, 3: 10, 4: 8, 5: 6, 6: 1, 7: 10, 8: 10 });
  const [say, setSay] = useState("");
  const pal = useRef(aiPlayer("jarvis"));
  const st = useRef<{ w: number[][]; p: { x: number; y: number; vx: number; vy: number }; bot: { x: number; y: number; vy: number; task: number; target: [number, number] | null; cool: number }; cam: [number, number]; t: number } | null>(null);
  const invRef = useRef(inv);
  invRef.current = inv;
  const reset = () => {
    const w: number[][] = Array.from({ length: MH }, () => Array(MW).fill(0));
    const base = 26;
    for (let x = 0; x < MW; x++) {
      const hgt = Math.round(base - 4 * Math.sin(x / 9) - 2 * Math.sin(x / 3.7 + 1));
      for (let y = hgt; y < MH; y++) w[y][x] = y === hgt ? 1 : y < hgt + 3 ? 2 : Math.random() < 0.03 && y > hgt + 6 ? 6 : 3;
      if (x > 4 && x < MW - 4 && Math.random() < 0.09 && w[hgt][x - 2] !== 4) {
        for (let k = 1; k <= 4; k++) w[hgt - k][x] = 4;
        for (let dy = -6; dy <= -4; dy++) for (let dx = -2; dx <= 2; dx++) if (!w[hgt + dy][x + dx]) w[hgt + dy][x + dx] = 5;
      }
    }
    st.current = { w, p: { x: 20 * TS, y: 10 * TS, vx: 0, vy: 0 }, bot: { x: 23 * TS, y: 10 * TS, vy: 0, task: 0, target: null, cool: 2 }, cam: [0, 0], t: 0 };
    setSay(`${pal.current.name}: I'll gather wood and stone for you!`);
  };
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const solid = (s: NonNullable<typeof st.current>, px: number, py: number) => {
    const x = Math.floor(px / TS);
    const y = Math.floor(py / TS);
    if (x < 0 || x >= MW || y >= MH) return true;
    if (y < 0) return false;
    const b = s.w[y][x];
    return b > 0 && b !== 5;
  };
  const physics = (s: NonNullable<typeof st.current>, o: { x: number; y: number; vy: number }, vx: number, dt: number, wantJump: boolean) => {
    const W2 = 9;
    const H = 26;
    o.vy += 1500 * dt;
    let nx = o.x + vx * dt;
    if (!solid(s, nx - W2, o.y - 2) && !solid(s, nx + W2, o.y - 2) && !solid(s, nx - W2, o.y - H) && !solid(s, nx + W2, o.y - H)) o.x = nx;
    else if (wantJump !== false && vx && !solid(s, nx, o.y - TS - 2) && !solid(s, nx, o.y - H - TS) && onGround(s, o)) o.vy = -430;
    const ny = o.y + o.vy * dt;
    if (o.vy > 0) {
      if (solid(s, o.x - W2, ny) || solid(s, o.x + W2, ny)) {
        o.y = Math.floor(ny / TS) * TS;
        o.vy = 0;
      } else o.y = ny;
    } else {
      if (solid(s, o.x - W2, ny - H) || solid(s, o.x + W2, ny - H)) o.vy = 0;
      else o.y = ny;
    }
    nx = o.x;
    if (wantJump && onGround(s, o)) o.vy = -460;
  };
  const onGround = (s: NonNullable<typeof st.current>, o: { x: number; y: number }) => solid(s, o.x - 8, o.y + 1) || solid(s, o.x + 8, o.y + 1);
  const frame = (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => {
    const s = st.current;
    if (!s) return;
    s.t += dt;
    const k = keys.current;
    const ix = inp.current.x || (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    physics(s, s.p as { x: number; y: number; vy: number }, ix * 190, dt, inp.current.jump || k.has(" ") || k.has("w") || k.has("arrowup"));
    // AI companion: gather resources, follow the player
    const b = s.bot;
    b.cool -= dt;
    if (!b.target && b.cool <= 0) {
      const bx = Math.floor(b.x / TS);
      let best: [number, number] | null = null;
      for (let dx = -10; dx <= 10; dx++)
        for (let y = 0; y < MH; y++) {
          const x = bx + dx;
          const v = s.w[y]?.[x];
          if ((v === 4 || v === 3 || v === 6) && (!s.w[y - 1]?.[x] || s.w[y - 1][x] === 5)) {
            if (!best || Math.abs(dx) < Math.abs(best[0] - bx)) best = [x, y];
            break;
          }
        }
      b.target = best;
      b.cool = rand(2, 4);
    }
    const followX = s.p.x - 50;
    let goalX = b.target ? b.target[0] * TS + TS / 2 : followX;
    if (Math.abs(s.p.x - b.x) > 420) {
      b.target = null;
      goalX = followX;
    }
    const bvx = Math.abs(goalX - b.x) > 20 ? Math.sign(goalX - b.x) * 150 : 0;
    physics(s, b, bvx, dt, false);
    if (b.target && Math.abs(goalX - b.x) < 34) {
      const [tx, ty] = b.target;
      const v = s.w[ty]?.[tx];
      if (v) {
        s.w[ty][tx] = 0;
        setInv((iv) => ({ ...iv, [v]: (iv[v] ?? 0) + 1 }));
        beep(330, 0.04);
        gathered.current++;
        if (gathered.current % 4 === 0) gameApi.log(`${pal.current.name} (AI companion) has gathered ${gathered.current} blocks for ${userName || "the user"}`);
        if (Math.random() < 0.25) {
          const nm = BLOCKS.find((x) => x.id === v)?.name ?? "blocks";
          setSay(`${pal.current.name}: Got some ${nm.toLowerCase()} for you!`);
          if (Math.random() < 0.3) void aiLine("jarvis", `You are mining ${nm} in a Minecraft-style game with ${userName}.`).then((l) => l && setSay(`${pal.current.name}: ${l}`));
        }
      }
      b.target = null;
    }
    s.cam = [Math.max(0, Math.min(MW * TS - w, s.p.x - w / 2)), Math.max(0, Math.min(MH * TS - h, s.p.y - h * 0.55))];
    const [cx, cy] = s.cam;
    const day = 0.5 + 0.5 * Math.sin(s.t / 40);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, day > 0.4 ? "#60a5fa" : "#1e1b4b");
    sky.addColorStop(1, day > 0.4 ? "#c4b5fd" : "#0b0614");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const x0 = Math.floor(cx / TS);
    const y0 = Math.floor(cy / TS);
    for (let y = y0; y < Math.min(MH, y0 + h / TS + 2); y++)
      for (let x = x0; x < Math.min(MW, x0 + w / TS + 2); x++) {
        const v = s.w[y]?.[x];
        if (!v) continue;
        const bl = BLOCKS[v - 1];
        const px = x * TS - cx;
        const py = y * TS - cy;
        c.fillStyle = bl.c;
        c.globalAlpha = v === 7 ? 0.5 : 1;
        c.fillRect(px, py, TS, TS);
        if (v === 1) {
          c.fillStyle = bl.top as string;
          c.fillRect(px, py, TS, 6);
        }
        if (v === 6 || v === 8) {
          c.fillStyle = "#fff";
          c.fillRect(px + 8, py + 8, 4, 4);
          c.fillRect(px + 16, py + 15, 4, 4);
        }
        c.globalAlpha = 1;
        c.strokeStyle = "rgba(0,0,0,0.18)";
        c.strokeRect(px, py, TS, TS);
      }
    const drawGuy = (x: number, y: number, col: string, name: string) => {
      c.fillStyle = col;
      c.fillRect(x - cx - 8, y - cy - 26, 16, 18);
      c.fillStyle = "#fde68a";
      c.fillRect(x - cx - 7, y - cy - 38, 14, 12);
      c.fillStyle = "#1e3a8a";
      c.fillRect(x - cx - 8, y - cy - 8, 7, 8);
      c.fillRect(x - cx + 1, y - cy - 8, 7, 8);
      label(c, name, x - cx, y - cy - 40, col === "#fff" ? "#fff" : col, 10);
    };
    drawGuy(b.x, b.y, pal.current.color, pal.current.name);
    drawGuy(s.p.x, s.p.y, "#fff", userName || "You");
  };
  const act = (sx: number, sy: number) => {
    const s = st.current;
    if (!s) return;
    const x = Math.floor((sx + s.cam[0]) / TS);
    const y = Math.floor((sy + s.cam[1]) / TS);
    if (Math.hypot(x * TS + TS / 2 - s.p.x, y * TS + TS / 2 - (s.p.y - 20)) > TS * 5) return;
    if (y < 0 || y >= MH || x < 0 || x >= MW) return;
    if (mode === "break" && s.w[y][x]) {
      const v = s.w[y][x];
      s.w[y][x] = 0;
      setInv((iv) => ({ ...iv, [v]: (iv[v] ?? 0) + 1 }));
      beep(260, 0.05);
    } else if (mode === "place" && !s.w[y][x] && (invRef.current[sel] ?? 0) > 0) {
      const px = Math.floor(s.p.x / TS);
      const py = Math.floor((s.p.y - 1) / TS);
      if (x === px && (y === py || y === py - 1)) return;
      s.w[y][x] = sel;
      setInv((iv) => ({ ...iv, [sel]: iv[sel] - 1 }));
      beep(520, 0.05);
      placed.current++;
      if (placed.current % 10 === 0) gameApi.log(`${userName || "The user"} has placed ${placed.current} blocks building something`);
    }
  };
  return (
    <GameShell title="Minecraft 2D" onExit={onExit} onRestart={reset} right={<div className="flex gap-1"><Chip active={mode === "break"} onClick={() => setMode("break")}>Break</Chip><Chip active={mode === "place"} onClick={() => setMode("place")}>Place</Chip></div>}>
      <Stage onFrame={frame} onPointer={(t, x, y) => t === "down" && act(x, y)} />
      {say && <div className="pointer-events-none absolute left-1/2 top-3 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-black/50 px-3 py-1 text-xs text-white backdrop-blur">{say}</div>}
      <div className="absolute bottom-24 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-2xl bg-black/45 p-1.5 backdrop-blur sm:bottom-4">
        {BLOCKS.map((bl) => (
          <button key={bl.id} onClick={() => { setSel(bl.id); setMode("place"); }} className={`relative h-10 w-10 rounded-lg border-2 ${sel === bl.id && mode === "place" ? "border-white" : "border-transparent"}`} style={{ background: bl.c }} title={bl.name}>
            <span className="absolute -bottom-1 -right-1 rounded bg-black/80 px-1 text-[9px] font-bold text-white">{inv[bl.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="absolute bottom-4 left-4 z-10">
        <Joystick onMove={(x) => (inp.current.x = Math.abs(x) > 0.25 ? Math.sign(x) : 0)} size={100} />
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex gap-2">
        <HoldBtn label={<Hammer className="h-5 w-5" />} onHold={(d) => d && setMode((m) => (m === "break" ? "place" : "break"))} />
        <HoldBtn big label="Jump" onHold={(d) => (inp.current.jump = d)} />
      </div>
    </GameShell>
  );
}

/* ======================= CAKE CREATE ======================= */
type Topping = { k: string; x: number; y: number; c: string };
const TOPPINGS = [
  { k: "cherry", label: "Cherry" },
  { k: "strawberry", label: "Strawberry" },
  { k: "candle", label: "Candle" },
  { k: "sprinkles", label: "Sprinkles" },
  { k: "star", label: "Star" },
  { k: "choco", label: "Chocolate" },
  { k: "pipe", label: "Piping pen" },
];
const COLORS = ["#fbcfe8", "#f472b6", "#c084fc", "#a5b4fc", "#67e8f9", "#86efac", "#fde68a", "#fef3c7", "#78350f", "#ffffff"];
export function Cake({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const reportedCake = useRef("");
  const [shape, setShape] = useState<"round" | "square" | "heart">("round");
  const [layers, setLayers] = useState(2);
  const [base, setBase] = useState("#fef3c7");
  const [frost, setFrost] = useState("#f472b6");
  const [drip, setDrip] = useState(true);
  const [tool, setTool] = useState("cherry");
  const [ink, setInk] = useState("#ffffff");
  const [text, setText] = useState("");
  const [tops, setTops] = useState<Topping[]>([]);
  const [strokes, setStrokes] = useState<Array<{ c: string; pts: Array<[number, number]> }>>([]);
  const [judges, setJudges] = useState<string[]>(["solora", "jarvis", "elina"]);
  const [ratings, setRatings] = useState<Record<string, { score: number; feedback: string; tip: string } | "loading">>({});
  const drawing = useRef(false);
  useEffect(() => {
    const vals = judges.map((j) => ratings[j]);
    if (!judges.length || vals.some((v) => !v || v === "loading")) return;
    const key = JSON.stringify(vals);
    if (reportedCake.current === key) return;
    reportedCake.current = key;
    const done = judges.map((j) => ({ id: j, r: ratings[j] as { score: number; feedback: string; tip: string } }));
    const avg = done.reduce((a, x) => a + x.r.score, 0) / done.length;
    gameApi.log(`${userName || "The user"} decorated a cake: ${describe()}`);
    done.forEach((x) => gameApi.log(`${aiPlayer(x.id).name} rated it ${x.r.score}/10 — "${x.r.feedback.slice(0, 120)}"`));
    gameApi.finish({
      headline: `${userName || "Your"} cake scored ${avg.toFixed(1)}/10`,
      rows: [{ name: userName || "You", isUser: true, color: "#fff", value: `baker · avg ${avg.toFixed(1)}/10` }, ...done.sort((a, b) => b.r.score - a.r.score).map((x) => ({ name: aiPlayer(x.id).name, id: x.id, color: aiPlayer(x.id).color, value: `judge · ${x.r.score}/10` }))],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ratings]);
  const geo = (w: number, h: number) => {
    const cw = Math.min(w * 0.7, 420);
    const lh = Math.min(h * 0.16, 70);
    return { cx: w / 2, cw, lh, top: h * 0.78 - layers * lh };
  };
  const frame = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const bg = c.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h / 2, Math.max(w, h));
    bg.addColorStop(0, "#2a1550");
    bg.addColorStop(1, "#0b0614");
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const { cx, cw, lh, top } = geo(w, h);
    c.fillStyle = "#e2e8f0";
    c.beginPath();
    c.ellipse(cx, h * 0.8, cw * 0.62, 22, 0, 0, 7);
    c.fill();
    for (let i = 0; i < layers; i++) {
      const lw = cw * (1 - i * 0.16);
      const y = h * 0.78 - (i + 1) * lh;
      const x = cx - lw / 2;
      c.fillStyle = base;
      if (shape === "square") c.fillRect(x, y, lw, lh);
      else {
        c.beginPath();
        c.ellipse(cx, y + lh, lw / 2, 14, 0, 0, Math.PI);
        c.lineTo(x, y);
        c.ellipse(cx, y, lw / 2, 14, 0, Math.PI, 0, true);
        c.closePath();
        c.fill();
      }
      c.fillStyle = frost;
      if (shape === "square") c.fillRect(x - 3, y - 8, lw + 6, 12);
      else {
        c.beginPath();
        c.ellipse(cx, y, lw / 2 + 2, 15, 0, 0, 7);
        c.fill();
      }
      if (drip)
        for (let d = 0; d < 9; d++) {
          const dx = x + (lw * (d + 0.5)) / 9;
          const dl = 10 + ((d * 37) % 17);
          c.beginPath();
          c.roundRect(dx - 5, y, 10, dl, 5);
          c.fill();
        }
    }
    if (shape === "heart") {
      c.fillStyle = frost;
      c.beginPath();
      const hy = top - 30;
      c.moveTo(cx, hy + 24);
      c.bezierCurveTo(cx - 40, hy - 4, cx - 20, hy - 30, cx, hy - 10);
      c.bezierCurveTo(cx + 20, hy - 30, cx + 40, hy - 4, cx, hy + 24);
      c.fill();
    }
    for (const s of strokes) {
      c.strokeStyle = s.c;
      c.lineWidth = 6;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      s.pts.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)));
      c.stroke();
    }
    for (const t of tops) {
      const x = t.x * w;
      const y = t.y * h;
      if (t.k === "cherry") {
        c.fillStyle = "#dc2626";
        c.beginPath();
        c.arc(x, y, 9, 0, 7);
        c.fill();
        c.strokeStyle = "#166534";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y - 8);
        c.quadraticCurveTo(x + 6, y - 18, x + 10, y - 20);
        c.stroke();
      } else if (t.k === "strawberry") {
        c.fillStyle = "#ef4444";
        c.beginPath();
        c.moveTo(x, y + 12);
        c.quadraticCurveTo(x - 13, y - 2, x - 6, y - 8);
        c.lineTo(x + 6, y - 8);
        c.quadraticCurveTo(x + 13, y - 2, x, y + 12);
        c.fill();
        c.fillStyle = "#22c55e";
        c.fillRect(x - 6, y - 11, 12, 4);
      } else if (t.k === "candle") {
        c.fillStyle = t.c;
        c.fillRect(x - 4, y - 30, 8, 30);
        c.fillStyle = "#fde047";
        c.shadowColor = "#facc15";
        c.shadowBlur = 14;
        c.beginPath();
        c.ellipse(x, y - 37, 4, 7 + Math.sin(performance.now() / 120) * 1.5, 0, 0, 7);
        c.fill();
        c.shadowBlur = 0;
      } else if (t.k === "sprinkles") {
        for (let i = 0; i < 8; i++) {
          c.fillStyle = COLORS[(i * 3) % COLORS.length];
          c.save();
          c.translate(x + Math.sin(i * 7.1) * 14, y + Math.cos(i * 3.3) * 9);
          c.rotate(i);
          c.fillRect(-4, -1.5, 8, 3);
          c.restore();
        }
      } else if (t.k === "star") {
        c.fillStyle = "#facc15";
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 5 : 12;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        c.fill();
      } else if (t.k === "choco") {
        c.fillStyle = "#451a03";
        c.beginPath();
        c.roundRect(x - 10, y - 7, 20, 14, 3);
        c.fill();
      }
    }
    if (text) {
      c.fillStyle = "#fff";
      c.font = "700 italic 22px Georgia, serif";
      c.textAlign = "center";
      c.fillText(text, cx, h * 0.78 - lh * 0.45);
    }
  };
  const describe = () =>
    `A ${layers}-layer ${shape} cake with ${base} sponge, ${frost} frosting${drip ? " and drips" : ""}. Toppings: ${
      Object.entries(tops.reduce<Record<string, number>>((a, t) => ({ ...a, [t.k]: (a[t.k] ?? 0) + 1 }), {}))
        .map(([k, n]) => `${n} ${k}`)
        .join(", ") || "none"
    }. ${strokes.length} piped decorations.${text ? ` Message: "${text}".` : ""}`;
  const rate = async () => {
    const d = describe();
    for (const j of judges) {
      setRatings((r) => ({ ...r, [j]: "loading" }));
      fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "rate-cake", modelId: j, cake: d }) })
        .then((x) => x.json())
        .then((res: { score: number; feedback: string; tip: string }) => setRatings((r) => ({ ...r, [j]: res })))
        .catch(() => setRatings((r) => ({ ...r, [j]: { score: 7, feedback: "Looks yummy!", tip: "" } })));
    }
  };
  return (
    <GameShell title="Cake Create" onExit={onExit} onRestart={() => { setTops([]); setStrokes([]); setRatings({}); }}>
      <div className="flex h-full flex-col lg:flex-row">
        <div className="relative min-h-[46%] flex-1">
          <Stage
            onFrame={frame}
            onPointer={(t, x, y, cw, ch) => {
              if (tool === "pipe") {
                if (t === "down") {
                  drawing.current = true;
                  setStrokes((s) => [...s, { c: ink, pts: [[x / cw, y / ch]] }]);
                } else if (t === "move" && drawing.current) setStrokes((s) => s.map((st, i) => (i === s.length - 1 ? { ...st, pts: [...st.pts, [x / cw, y / ch]] } : st)));
                else if (t === "up") drawing.current = false;
              } else if (t === "down") {
                setTops((tp) => [...tp, { k: tool, x: x / cw, y: y / ch, c: ink }]);
                beep(600, 0.04);
              }
            }}
          />
          <button className="og-btn og-ico absolute left-3 top-3 h-9 w-9 bg-black/40" onClick={() => (tool === "pipe" ? setStrokes((s) => s.slice(0, -1)) : setTops((t) => t.slice(0, -1)))} aria-label="Undo">
            <Undo2 className="h-4 w-4 text-white" />
          </button>
        </div>
        <div className="max-h-[54%] overflow-y-auto border-t border-[var(--border)] p-3 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
          <div className="grid gap-2.5 text-xs">
            <div className="flex flex-wrap gap-1">
              {(["round", "square", "heart"] as const).map((x) => (
                <Chip key={x} active={shape === x} onClick={() => setShape(x)}>
                  {x}
                </Chip>
              ))}
              {[1, 2, 3].map((n) => (
                <Chip key={n} active={layers === n} onClick={() => setLayers(n)}>
                  {n} layer{n > 1 ? "s" : ""}
                </Chip>
              ))}
              <Chip active={drip} onClick={() => setDrip(!drip)}>
                drips
              </Chip>
            </div>
            {[
              ["Sponge", base, setBase],
              ["Frosting", frost, setFrost],
              ["Decor colour", ink, setInk],
            ].map(([n, v, set]) => (
              <div key={n as string} className="flex items-center gap-2">
                <span className="w-20 text-[var(--muted)]">{n as string}</span>
                <div className="flex flex-wrap gap-1">
                  {COLORS.map((col) => (
                    <button key={col} onClick={() => (set as (c: string) => void)(col)} className={`h-5 w-5 rounded-full border ${v === col ? "ring-2 ring-[var(--a1)]" : "border-black/20"}`} style={{ background: col }} />
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-1">
              {TOPPINGS.map((t) => (
                <Chip key={t.k} active={tool === t.k} onClick={() => setTool(t.k)}>
                  {t.label}
                </Chip>
              ))}
            </div>
            <input className="og-input h-9 px-3 text-sm" maxLength={24} placeholder="Message on cake" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex items-center gap-1">
              <span className="text-[var(--muted)]">Judges:</span>
              {["solora", "jarvis", "elina", "sonnet", "nexssa", "master"].map((id) => (
                <button key={id} onClick={() => setJudges((j) => (j.includes(id) ? j.filter((x) => x !== id) : [...j, id].slice(-3)))} className={`rounded-full ${judges.includes(id) ? "ring-2 ring-[var(--a1)]" : "opacity-40"}`}>
                  <ModelAvatar id={id} size={24} />
                </button>
              ))}
            </div>
            <button className="og-primary h-10 text-sm" onClick={rate} disabled={!judges.length}>
              <Star className="h-4 w-4" /> Ask the AIs to rate my cake
            </button>
            {Object.entries(ratings).map(([id, r]) => (
              <div key={id} className="og-card flex gap-2 p-2.5">
                <ModelAvatar id={id} size={28} />
                {r === "loading" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <div>
                    <div className="font-bold">
                      {aiPlayer(id).name} · <span className="og-text-grad">{r.score}/10</span>
                    </div>
                    <p className="text-[var(--muted)]">{r.feedback}</p>
                    {r.tip && <p className="mt-1 text-[var(--a3)]">Tip: {r.tip}</p>}
                  </div>
                )}
              </div>
            ))}
            <p className="text-[10px] text-[var(--faint)]">Baker: {userName || "You"}</p>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
