"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { getModel } from "@/lib/models";
import { Banner, GameShell, Results, colorOf, useGame, type GameProps, type ResultRow } from "../kit";
import { clamp, rand } from "../logic";
import { canvasTexture, mountWorld, neon } from "./core";

type Mode = "bowling" | "basketball" | "archery";
const TITLES: Record<Mode, string> = { bowling: "Bowling 3D", basketball: "Basketball 3D", archery: "Archery 3D" };
interface P {
  id: string;
  name: string;
  color: string;
  isUser: boolean;
  skill: number;
}
interface View {
  turn: number;
  scores: number[];
  msg: string;
  prompt: string;
  m1: number;
  m2: number;
  phase: string;
  round: number;
  rounds: number;
  shot: number;
  shots: number;
  cross: [number, number] | null;
  wind: number;
  big: string;
}
interface Impl {
  meters: 1 | 2;
  rounds: number;
  shots: number;
  prompts: [string, string];
  osc1: (t: number) => number;
  osc2: (t: number) => number;
  reset: (shot: number) => void;
  launch: (a: number, b: number) => void;
  fly: (dt: number) => boolean;
  result: (shot: number) => { pts: number; text: string; big?: string };
  turnOver?: (shot: number) => boolean;
  aiAim: (p: P) => [number, number];
  wind?: () => number;
  cross?: (a: number, b: number) => THREE.Vector3;
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export default function Sports3D({ userName, onExit, mode: modeIn, mates }: GameProps & { mode: string }) {
  const mode = (["bowling", "basketball", "archery"].includes(modeIn) ? modeIn : "bowling") as Mode;
  const gameApi = useGame();
  const mount = useRef<HTMLDivElement>(null);
  const tap = useRef(0);
  const players = useRef<P[]>([
    { id: "user", name: userName || "You", color: "#ffffff", isUser: true, skill: 1 },
    ...(mates && mates.length ? mates : ["nextra", "jarvis", "solora"]).slice(0, 3).map((id, i) => ({ id, name: getModel(id)?.name ?? id, color: colorOf(id), isUser: false, skill: [0.62, 0.7, 0.78][i] ?? 0.7 })),
  ]);
  const [view, setView] = useState<View>({ turn: 0, scores: players.current.map(() => 0), msg: "", prompt: "", m1: 0, m2: 0, phase: "aim1", round: 1, rounds: 1, shot: 1, shots: 1, cross: null, wind: 0, big: "" });
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const W = mountWorld(el, { bg: mode === "archery" ? 0x8ec5ff : 0x0b0718, grid: false, fog: mode === "archery" ? [30, 140] : undefined });
    const { scene, camera } = W;
    const PL = players.current;
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    /* ---------------- BOWLING ---------------- */
    const bowling = (): Impl => {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 19), new THREE.MeshStandardMaterial({ color: 0xd6a56a, roughness: 0.3 }));
      lane.position.set(0, -0.05, -9.2);
      scene.add(lane);
      for (const sx of [-1, 1]) {
        const gt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 19), new THREE.MeshStandardMaterial({ color: 0x1e1b4b }));
        gt.position.set(sx * 0.65, -0.08, -9.2);
        scene.add(gt);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 19), neon(sx < 0 ? 0xa855f7 : 0x22d3ee, 1));
        rail.position.set(sx * 0.8, 0.02, -9.2);
        scene.add(rail);
      }
      const back = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4), new THREE.MeshBasicMaterial({ color: 0x120a24 }));
      back.position.set(0, 1, -18.6);
      scene.add(back);
      const pinGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.38, 14);
      const pinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xdc2626 });
      const pins: Array<{ g: THREE.Group; x: number; z: number; down: boolean; t: number; dir: number }> = [];
      for (let row = 0; row < 4; row++)
        for (let i = 0; i <= row; i++) {
          const g = new THREE.Group();
          const body = new THREE.Mesh(pinGeo, pinMat);
          body.position.y = 0.19;
          g.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), pinMat);
          head.position.y = 0.4;
          g.add(head);
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.03, 14), bandMat);
          band.position.y = 0.31;
          g.add(band);
          const x = (i - row / 2) * 0.3;
          const z = -16.5 - row * 0.26;
          g.position.set(x, 0, z);
          scene.add(g);
          pins.push({ g, x, z, down: false, t: 0, dir: 1 });
        }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.15, metalness: 0.3, emissive: 0x3b0764, emissiveIntensity: 0.4 }));
      scene.add(ball);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 10), neon(0x22d3ee, 1.2));
      arrow.rotation.x = -Math.PI / 2;
      scene.add(arrow);
      let bx = 0;
      let bz = 0;
      let x0 = 0;
      let spin = 0;
      let prog = 0;
      let gutter = false;
      let rollPins = 0;
      let firstRoll = 0;
      const knock = (p: (typeof pins)[number], dir: number) => {
        if (p.down) return;
        p.down = true;
        p.dir = dir;
        rollPins++;
        for (const q of pins) if (!q.down && q.g.visible && q.z < p.z + 0.05 && Math.hypot(q.x - p.x, q.z - p.z) < 0.36 && Math.random() < 0.62) knock(q, Math.sign(q.x - p.x) || dir);
      };
      return {
        meters: 2,
        rounds: 5,
        shots: 2,
        prompts: ["Tap to lock your aim", "Tap to set the spin & roll"],
        osc1: (t) => Math.sin(t * 2.2),
        osc2: (t) => Math.sin(t * 3.0),
        reset: (shot) => {
          if (shot === 0) {
            firstRoll = 0;
            for (const p of pins) {
              p.down = false;
              p.t = 0;
              p.g.visible = true;
              p.g.rotation.set(0, 0, 0);
              p.g.position.set(p.x, 0, p.z);
            }
          } else for (const p of pins) if (p.down) p.g.visible = false;
          bx = 0;
          bz = 0.2;
          prog = 0;
          gutter = false;
          rollPins = 0;
          ball.position.set(0, 0.11, 0.2);
          arrow.visible = true;
          camera.position.set(0, 0.85, 2.3);
          camera.lookAt(0, 0.1, -9);
        },
        launch: (a, b) => {
          x0 = a * 0.42;
          spin = b;
          prog = 0;
          arrow.visible = false;
        },
        fly: (dt) => {
          const prev = bz;
          prog = Math.min(1, prog + dt / 2.2);
          bz = 0.2 - prog * 18.6;
          if (!gutter) bx = x0 + spin * 0.38 * prog * prog;
          if (!gutter && Math.abs(bx) > 0.47) {
            gutter = true;
            bx = Math.sign(bx) * 0.65;
          }
          ball.position.set(bx, gutter ? 0.02 : 0.11, bz);
          ball.rotation.x -= dt * 18;
          if (!gutter) for (const p of pins) if (!p.down && p.g.visible && p.z <= prev + 0.06 && p.z >= bz - 0.06 && Math.abs(p.x - bx) < 0.19) knock(p, Math.sign(p.x - bx) || (Math.random() < 0.5 ? -1 : 1));
          for (const p of pins)
            if (p.down && p.t < 1) {
              p.t = Math.min(1, p.t + dt * 3);
              p.g.rotation.z = p.dir * p.t * 1.45;
              p.g.rotation.x = -p.t * 0.6;
            }
          camera.position.set(0, 0.85 + prog * 0.3, Math.max(-12, 2.3 - prog * 12));
          camera.lookAt(0, 0.1, bz - 3);
          return prog >= 1 && pins.every((p) => !p.down || p.t >= 1);
        },
        result: (shot) => {
          if (shot === 0) {
            firstRoll = rollPins;
            if (rollPins === 10) return { pts: 20, text: "STRIKE! +20", big: "STRIKE!" };
            return { pts: rollPins, text: gutter ? "Gutter ball… 0" : `${rollPins} pins` };
          }
          if (firstRoll + rollPins === 10) return { pts: rollPins + 5, text: `SPARE! ${rollPins} +5 bonus`, big: "SPARE!" };
          return { pts: rollPins, text: `${rollPins} more pins` };
        },
        turnOver: (shot) => shot === 1 && firstRoll === 10,
        aiAim: (p) => [clamp(0.12 + gauss() * (1.25 - p.skill), -1, 1), clamp(rand(-0.5, 0.5) * (1.3 - p.skill), -1, 1)],
      };
    };

    /* ---------------- BASKETBALL ---------------- */
    const basketball = (): Impl => {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0xb7793f, roughness: 0.6 }));
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      const key = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.8), new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.6 }));
      key.rotation.x = -Math.PI / 2;
      key.position.set(0, 0.005, -4.4);
      scene.add(key);
      const arc = new THREE.Mesh(new THREE.RingGeometry(6.7, 6.8, 64, 1, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      arc.rotation.x = -Math.PI / 2;
      arc.position.set(0, 0.01, -6.8);
      scene.add(arc);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
      board.position.set(0, 3.4, -7.25);
      scene.add(board);
      const sq = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 0.45, 0.06)), new THREE.LineBasicMaterial({ color: 0xdc2626 }));
      sq.position.set(0, 3.25, -7.22);
      scene.add(sq);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 10), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      pole.position.set(0, 1.7, -7.7);
      scene.add(pole);
      const hoop = new THREE.Vector3(0, 3.05, -6.8);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 8, 32), neon(0xf97316, 1.2));
      rim.rotation.x = Math.PI / 2;
      rim.position.copy(hoop);
      scene.add(rim);
      const net = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.14, 0.4, 12, 3, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.7 }));
      net.position.set(hoop.x, hoop.y - 0.2, hoop.z);
      scene.add(net);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, emissive: 0x7c2d12, emissiveIntensity: 0.2 }));
      scene.add(ball);
      const spots: Array<[number, number]> = [
        [-3.6, -3.4],
        [-2.4, -1.2],
        [0, 0.4],
        [2.4, -1.2],
        [3.6, -3.4],
      ];
      let start = new THREE.Vector3();
      let target = new THREE.Vector3();
      let prog = 0;
      let stage = 0;
      let make = false;
      let sideErr = 0;
      let depthErr = 0;
      let value = 2;
      let u = new THREE.Vector3(0, 0, -1);
      let vel = new THREE.Vector3();
      return {
        meters: 2,
        rounds: 2,
        shots: 5,
        prompts: ["Tap to lock your aim", "Tap to set the power & shoot"],
        osc1: (t) => Math.sin(t * 2.6),
        osc2: (t) => (Math.sin(t * 3.2) + 1) / 2,
        reset: (shot) => {
          const [sx, sz] = spots[shot % spots.length];
          const spot = new THREE.Vector3(sx, 0, sz);
          u = hoop.clone().setY(0).sub(spot).normalize();
          value = spot.distanceTo(hoop.clone().setY(0)) > 6.75 ? 3 : 2;
          ball.position.set(sx, 1.9, sz);
          camera.position.copy(spot.clone().sub(u.clone().multiplyScalar(2.6)).setY(2.1));
          camera.lookAt(hoop.x, 2.8, hoop.z);
          stage = 0;
          prog = 0;
          net.scale.set(1, 1, 1);
        },
        launch: (a, b) => {
          sideErr = a * 0.42;
          depthErr = (b - 0.6) * 3.2;
          make = Math.abs(sideErr) < 0.12 && Math.abs(depthErr) < 0.2;
          const perp = new THREE.Vector3(-u.z, 0, u.x);
          start = ball.position.clone();
          target = make ? hoop.clone().setY(3.15) : hoop.clone().add(perp.multiplyScalar(sideErr)).add(u.clone().multiplyScalar(depthErr)).setY(3.15);
          prog = 0;
          stage = 1;
        },
        fly: (dt) => {
          if (stage === 1) {
            prog = Math.min(1, prog + dt / 1.05);
            ball.position.lerpVectors(start, target, prog);
            ball.position.y += Math.sin(prog * Math.PI) * 1.6;
            ball.rotation.x -= dt * 8;
            if (prog >= 1) {
              stage = 2;
              prog = 0;
              vel = make ? new THREE.Vector3(0, -3.5, 0) : u.clone().multiplyScalar(depthErr > 0 ? -2.2 : 1.4).add(new THREE.Vector3(rand(-1, 1), 1.8, 0));
            }
            return false;
          }
          prog += dt;
          vel.y -= 9 * dt;
          ball.position.addScaledVector(vel, dt);
          if (make) net.scale.set(1, 1 + Math.sin(prog * 20) * 0.15 * Math.max(0, 1 - prog * 2), 1);
          if (ball.position.y < 0.12) {
            ball.position.y = 0.12;
            vel.y = Math.abs(vel.y) * 0.45;
          }
          return prog > 0.9;
        },
        result: () =>
          make
            ? { pts: value, text: value === 3 ? "THREE POINTER! +3" : "Swish! +2", big: value === 3 ? "THREE!" : "SWISH!" }
            : { pts: 0, text: Math.abs(depthErr) > Math.abs(sideErr) ? (depthErr > 0 ? "Too strong — off the board" : "Too short — off the rim") : "Wide — missed" },
        aiAim: (p) => (Math.random() < 0.3 + p.skill * 0.45 ? [rand(-0.2, 0.2), 0.6 + rand(-0.04, 0.04)] : [rand(-1, 1) * 0.7, 0.6 + (Math.random() < 0.5 ? -1 : 1) * rand(0.08, 0.2)]),
      };
    };

    /* ---------------- ARCHERY ---------------- */
    const archery = (): Impl => {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2;
      scene.add(ground);
      const tex = canvasTexture(512, 512, (c, w) => {
        const rings = ["#f8fafc", "#f8fafc", "#111827", "#111827", "#2563eb", "#2563eb", "#dc2626", "#dc2626", "#facc15", "#facc15"];
        for (let i = 0; i < 10; i++) {
          c.fillStyle = rings[i];
          c.beginPath();
          c.arc(w / 2, w / 2, (w / 2) * (1 - i / 10), 0, 7);
          c.fill();
          c.strokeStyle = i < 2 ? "#64748b" : "rgba(255,255,255,0.5)";
          c.lineWidth = 2;
          c.stroke();
        }
        c.fillStyle = "#111";
        c.beginPath();
        c.arc(w / 2, w / 2, 4, 0, 7);
        c.fill();
      });
      const target = new THREE.Mesh(new THREE.CircleGeometry(1.2, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      target.position.set(0, 1.6, -18);
      scene.add(target);
      const backing = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 0.2, 48), new THREE.MeshStandardMaterial({ color: 0x92400e }));
      backing.rotation.x = Math.PI / 2;
      backing.position.set(0, 1.6, -18.12);
      scene.add(backing);
      for (const sx of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2, 0.08), new THREE.MeshStandardMaterial({ color: 0x78350f }));
        leg.position.set(sx, 0.9, -18.3);
        leg.rotation.x = 0.18;
        scene.add(leg);
      }
      const mkArrow = (color: string) => {
        const g = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), new THREE.MeshStandardMaterial({ color: 0xe5e7eb }));
        shaft.rotation.x = Math.PI / 2;
        g.add(shaft);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
        tip.rotation.x = -Math.PI / 2;
        tip.position.z = -0.44;
        g.add(tip);
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.002, 0.12), neon(color, 0.6));
        fl.position.z = 0.36;
        g.add(fl);
        scene.add(g);
        return g;
      };
      camera.position.set(0, 1.6, 2.2);
      camera.lookAt(0, 1.6, -18);
      let stuck: THREE.Group[] = [];
      let flying: THREE.Group | null = null;
      let from = new THREE.Vector3();
      let to = new THREE.Vector3();
      let prog = 0;
      let wind = 0;
      let hitX = 0;
      let hitY = 0;
      let turnColor = "#ffffff";
      return {
        meters: 1,
        rounds: 3,
        shots: 3,
        prompts: ["Tap to release the arrow", ""],
        osc1: (t) => Math.sin(t * 1.7) * 0.62 + Math.sin(t * 3.3) * 0.22,
        osc2: (t) => Math.cos(t * 1.3) * 0.5 + Math.sin(t * 2.9) * 0.2,
        wind: () => wind,
        cross: (a, b) => new THREE.Vector3(a * 0.9, 1.6 + b * 0.9, -18),
        reset: (shot) => {
          if (shot === 0) {
            stuck.forEach((s) => scene.remove(s));
            stuck = [];
          }
          wind = rand(-1, 1);
          prog = 0;
          flying = null;
        },
        launch: (a, b) => {
          hitX = a * 0.9 + wind * 0.4 + gauss() * 0.03;
          hitY = b * 0.9 + gauss() * 0.03;
          turnColor = PL[current()].color;
          flying = mkArrow(turnColor);
          from = new THREE.Vector3(0.18, 1.45, 1.5);
          to = new THREE.Vector3(hitX, 1.6 + hitY, -17.95);
          flying.position.copy(from);
          flying.lookAt(to);
          prog = 0;
        },
        fly: (dt) => {
          if (!flying) return true;
          prog = Math.min(1, prog + dt / 0.55);
          flying.position.lerpVectors(from, to, prog);
          flying.position.y += Math.sin(prog * Math.PI) * 0.25;
          if (prog >= 1) {
            stuck.push(flying);
            flying = null;
            return true;
          }
          return false;
        },
        result: () => {
          const r = Math.hypot(hitX, hitY);
          const ring = r < 1.2 ? 10 - Math.floor(r / 0.12) : 0;
          return ring === 10 ? { pts: 10, text: "BULLSEYE! 10", big: "BULLSEYE!" } : ring ? { pts: ring, text: `${ring} points` } : { pts: 0, text: "Missed the target" };
        },
        aiAim: (p) => [(-wind * 0.4 * p.skill + gauss() * (1 - p.skill) * 1.1) / 0.9, (gauss() * (1 - p.skill) * 1.1) / 0.9],
      };
    };

    let pIdx = 0;
    const current = () => pIdx;
    const impl = mode === "bowling" ? bowling() : mode === "basketball" ? basketball() : archery();
    const scores = PL.map(() => 0);
    let shot = 0;
    let roundNo = 0;
    let phase: "aim1" | "aim2" | "fly" | "after" | "done" = "aim1";
    let phaseT = 0;
    let lastTap = tap.current;
    let m1 = 0;
    let m2 = 0;
    let msg = `${PL[0].isUser ? "Your" : `${PL[0].name}'s`} turn`;
    let big = "";
    let hudT = 0;
    impl.reset(0);
    gameApi.log(`${PL.map((p) => p.name).join(", ")} played ${TITLES[mode]}`);
    const finish = () => {
      phase = "done";
      const order = PL.map((p, i) => ({ p, s: scores[i] })).sort((a, b) => b.s - a.s);
      gameApi.log(`${order[0].p.name} won ${TITLES[mode]} with ${order[0].s} points`);
      setRows(order.map(({ p, s }) => ({ name: p.name, id: p.isUser ? undefined : p.id, isUser: p.isUser, color: p.color, value: `${s} pts` })));
    };
    const onDown = () => {
      tap.current++;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        tap.current++;
      }
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    const proj = new THREE.Vector3();
    W.loop((dt, t) => {
      if (phase === "done") return;
      phaseT += dt;
      const p = PL[pIdx];
      const tapped = tap.current !== lastTap;
      lastTap = tap.current;
      if (phase === "aim1") {
        m1 = impl.osc1(t);
        if (impl.meters === 1) m2 = impl.osc2(t);
        if (p.isUser ? tapped : phaseT > 1.3) {
          if (!p.isUser) [m1, m2] = impl.aiAim(p);
          if (p.isUser && impl.meters === 2) phase = "aim2";
          else {
            impl.launch(m1, m2);
            phase = "fly";
          }
          phaseT = 0;
        }
      } else if (phase === "aim2") {
        m2 = impl.osc2(t);
        if (tapped) {
          impl.launch(m1, m2);
          phase = "fly";
          phaseT = 0;
        }
      } else if (phase === "fly") {
        if (impl.fly(dt) || phaseT > 7) {
          const r = impl.result(shot);
          scores[pIdx] += r.pts;
          msg = `${p.isUser ? "You" : p.name}: ${r.text}`;
          big = r.big ?? "";
          if (r.big) gameApi.log(`${p.name} — ${r.text}`);
          phase = "after";
          phaseT = 0;
        }
      } else if (phase === "after" && phaseT > 1.4) {
        big = "";
        shot++;
        if (shot >= impl.shots || impl.turnOver?.(shot)) {
          shot = 0;
          pIdx++;
          if (pIdx >= PL.length) {
            pIdx = 0;
            roundNo++;
            if (roundNo >= impl.rounds) {
              finish();
              return;
            }
          }
        }
        impl.reset(shot);
        msg = `${PL[pIdx].isUser ? "Your" : `${PL[pIdx].name}'s`} turn`;
        phase = "aim1";
        phaseT = 0;
      }
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.05;
        let cross: [number, number] | null = null;
        if (impl.cross && (phase === "aim1" || phase === "aim2")) {
          proj.copy(impl.cross(m1, m2)).project(camera);
          cross = [((proj.x + 1) / 2) * 100, ((1 - proj.y) / 2) * 100];
        }
        setView({
          turn: pIdx,
          scores: [...scores],
          msg,
          prompt: PL[pIdx].isUser ? (phase === "aim1" ? impl.prompts[0] : phase === "aim2" ? impl.prompts[1] : "") : phase === "aim1" ? `${PL[pIdx].name} is lining up…` : "",
          m1,
          m2,
          phase,
          round: Math.min(impl.rounds, roundNo + 1),
          rounds: impl.rounds,
          shot: shot + 1,
          shots: impl.shots,
          cross,
          wind: impl.wind?.() ?? 0,
          big,
        });
      }
    });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      W.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setRound((r) => r + 1);
  };
  const PL = players.current;
  const userTurn = PL[view.turn]?.isUser;
  const bar = (value: number, min: number, max: number, zone: [number, number] | null, labelText: string) => (
    <div className="w-[min(80vw,340px)]">
      <div className="mb-1 text-center text-[11px] font-semibold text-white/80">{labelText}</div>
      <div className="relative h-4 overflow-hidden rounded-full bg-black/50 ring-1 ring-white/20">
        {zone && <div className="absolute inset-y-0 bg-emerald-400/50" style={{ left: `${((zone[0] - min) / (max - min)) * 100}%`, width: `${((zone[1] - zone[0]) / (max - min)) * 100}%` }} />}
        <div className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_#fff]" style={{ left: `${((clamp(value, min, max) - min) / (max - min)) * 100}%` }} />
      </div>
    </div>
  );
  return (
    <GameShell title={TITLES[mode]} onExit={onExit} onRestart={again}>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex flex-wrap justify-center gap-1.5">
        {PL.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white ${view.turn === i ? "ring-2 ring-white" : ""}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            {p.isUser ? "You" : p.name} · {view.scores[i] ?? 0}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute left-1/2 top-11 z-10 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-[11px] text-white/85">
        Round {view.round}/{view.rounds} · {mode === "bowling" ? "Roll" : mode === "basketball" ? "Shot" : "Arrow"} {view.shot}/{view.shots}
        {mode === "archery" && ` · Wind ${view.wind < 0 ? "←" : "→"} ${Math.abs(view.wind).toFixed(1)}`}
      </div>
      {view.cross && (
        <div className="pointer-events-none absolute z-10 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_10px_#000]" style={{ left: `${view.cross[0]}%`, top: `${view.cross[1]}%` }}>
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500" />
        </div>
      )}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
        {userTurn && mode !== "archery" && view.phase === "aim1" && bar(view.m1, -1, 1, mode === "basketball" ? [-0.28, 0.28] : [-0.15, 0.35], mode === "bowling" ? "Aim" : "Aim — stop in the green")}
        {userTurn && mode !== "archery" && view.phase === "aim2" && bar(view.m2, mode === "basketball" ? 0 : -1, 1, mode === "basketball" ? [0.54, 0.66] : [-0.25, 0.25], mode === "bowling" ? "Spin (hook)" : "Power — stop in the green")}
        {view.prompt && <div className="rounded-full bg-gradient-to-r from-[var(--a1)] to-[var(--a2)] px-4 py-1.5 text-sm font-bold text-white shadow-lg">{view.prompt}</div>}
        {view.msg && <div className="rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white">{view.msg}</div>}
      </div>
      <Banner text={view.big} />
      <Results open={!!rows} title={TITLES[mode]} subtitle={`${PL.length} players · highest score wins`} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
