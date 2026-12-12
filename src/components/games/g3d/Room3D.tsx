"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Loader2, Star } from "lucide-react";
import { getModel } from "@/lib/models";
import { useGame, Banner, Chip, GameShell, HoldBtn, Joystick, Results, colorOf, type GameProps, type ResultRow } from "../kit";
import { TRIVIA_BANK, bfs, maze, pick, rand, shuffle, type Question } from "../logic";
import { attachLook, botMesh, canvasTexture, collide, mountWorld, neon, textSprite, type Box2 } from "./core";

type Mode = "quiz" | "finder" | "brain" | "hiddenspy" | "cake" | "tower";
const TITLES: Record<Mode, string> = { quiz: "Quiz Room 3D", finder: "Finder 3D", brain: "Brain Boost 3D", hiddenspy: "Hidden Spy 3D", cake: "Cake 3D", tower: "Tower Defense 3D" };

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (c.measureText(test).width > maxW && line) {
      c.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  c.fillText(line, x, y);
}

export default function Room3D({ userName, onExit, mode: modeIn, mates = ["nextra", "elina", "bermuda"] }: GameProps & { mode: string }) {
  const gameApi = useGame();
  const mode = (["quiz", "finder", "brain", "hiddenspy", "cake", "tower"].includes(modeIn) ? modeIn : "quiz") as Mode;
  const mount = useRef<HTMLDivElement>(null);
  const inp = useRef({ mx: 0, my: 0, yaw: 0, pitch: 0 });
  const [hud, setHud] = useState("");
  const [banner, setBanner] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);
  const [cakeUi, setCakeUi] = useState({ layers: 2, color: "#f472b6", tool: "cherry" });
  const [rating, setRating] = useState<{ name: string; score: number; feedback: string } | "loading" | null>(null);
  const cakeRef = useRef(cakeUi);
  cakeRef.current = cakeUi;
  const cakeApi = useRef<{ describe: () => string } | null>(null);
  const me = userName || "You";
  const rivals = [mates[0] ?? "nextra", "jarvis", mates[1] ?? "solora"];

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const W = mountWorld(el, { bg: mode === "hiddenspy" ? 0x05030a : 0x07040f, fog: mode === "hiddenspy" ? [4, 26] : undefined, grid: mode !== "hiddenspy" });
    const { scene, camera, renderer } = W;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = (e: PointerEvent, objs: THREE.Object3D[]) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(objs, true)[0];
    };
    const cleanups: Array<() => void> = [];
    const onDown = (fn: (e: PointerEvent) => void) => {
      renderer.domElement.addEventListener("pointerdown", fn);
      cleanups.push(() => renderer.domElement.removeEventListener("pointerdown", fn));
    };
    let over = false;
    const finish = (list: ResultRow[], title: string) => {
      if (over) return;
      over = true;
      setBanner(title);
      setTimeout(() => {
        setBanner("");
        setRows(list);
      }, 1300);
    };
    const bots = rivals.map((id, i) => {
      const g = botMesh(colorOf(id), getModel(id)?.name ?? id);
      g.userData.id = id;
      g.userData.i = i;
      return g;
    });

    /* ======================= QUIZ ROOM ======================= */
    if (mode === "quiz") {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      board.position.set(0, 4.4, -6);
      scene.add(board);
      const pillars = [0, 1, 2, 3].map((k) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 0.6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
        p.position.set(-3.6 + k * 2.4, 1.1, -3);
        p.userData.k = k;
        scene.add(p);
        return p;
      });
      bots.forEach((b, i) => {
        b.position.set(-4 + i * 4, 0, 2.5);
        b.rotation.y = Math.PI;
        scene.add(b);
      });
      camera.position.set(0, 3.2, 8);
      camera.lookAt(0, 2.4, -3);
      const sc = [0, 0, 0, 0];
      let qs: Question[] = shuffle(TRIVIA_BANK).slice(0, 8);
      let qi = 0;
      let locked = false;
      let answers: Array<number | null> = [null, null, null, null];
      const paint = (reveal: boolean) => {
        const q = qs[qi];
        if (!q) return;
        (board.material as THREE.MeshBasicMaterial).map?.dispose();
        (board.material as THREE.MeshBasicMaterial).map = canvasTexture(1024, 368, (c, w, h) => {
          const g = c.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, "#2e1065");
          g.addColorStop(1, "#0b0614");
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          c.fillStyle = "#c4b5fd";
          c.font = "700 30px Inter, sans-serif";
          c.fillText(`QUESTION ${qi + 1}/${qs.length}`, 40, 56);
          c.fillStyle = "#fff";
          c.font = "800 46px Inter, sans-serif";
          wrap(c, q.q, 40, 130, w - 80, 56);
        });
        (board.material as THREE.MeshBasicMaterial).needsUpdate = true;
        pillars.forEach((p, k) => {
          const m = p.material as THREE.MeshStandardMaterial;
          m.map?.dispose();
          const right = reveal && k === q.c;
          m.map = canvasTexture(512, 400, (c, w, h) => {
            c.fillStyle = right ? "#065f46" : ["#7c3aed", "#db2777", "#0891b2", "#4f46e5"][k];
            c.fillRect(0, 0, w, h);
            c.fillStyle = "#fff";
            c.font = "900 90px Inter, sans-serif";
            c.fillText("ABCD"[k], 30, 100);
            c.font = "700 44px Inter, sans-serif";
            wrap(c, q.a[k], 30, 190, w - 60, 52);
            const who = answers.map((a, i) => (a === k ? i : -1)).filter((i) => i >= 0);
            c.font = "700 30px Inter, sans-serif";
            if (reveal) c.fillText(who.map((i) => (i === 0 ? me : getModel(rivals[i - 1])?.name)).join(", "), 30, h - 30);
          });
          m.needsUpdate = true;
        });
      };
      const ask = () => {
        if (qi >= qs.length) {
          const list = [me, ...rivals.map((id) => getModel(id)?.name ?? id)].map((n, i) => ({ name: n, isUser: i === 0, color: i === 0 ? "#fff" : colorOf(rivals[i - 1]), value: `${sc[i]} pts` }));
          finish(list.sort((a, b) => parseInt(b.value) - parseInt(a.value)), "QUIZ OVER");
          return;
        }
        locked = false;
        answers = [null, null, null, null];
        paint(false);
        const q = qs[qi];
        rivals.forEach((_, i) => setTimeout(() => (answers[i + 1] = Math.random() < [0.75, 0.85, 0.65][i] ? q.c : pick([0, 1, 2, 3].filter((x) => x !== q.c))), rand(2000, 7000)));
        setTimeout(() => !locked && reveal(), 11000);
      };
      const reveal = () => {
        if (locked) return;
        locked = true;
        const q = qs[qi];
        answers.forEach((a, i) => a === q.c && (sc[i] += 10));
        gameApi.log(`Q${qi + 1} (answer: ${q.a[q.c]}) — ${answers.map((a, i) => `${i === 0 ? me : getModel(rivals[i - 1])?.name} ${a === q.c ? "right" : "wrong"}`).join(", ")}`);
        paint(true);
        setHud(`${me} ${sc[0]} · ${rivals.map((id, i) => `${getModel(id)?.name} ${sc[i + 1]}`).join(" · ")}`);
        setTimeout(() => {
          qi++;
          ask();
        }, 2600);
      };
      onDown((e) => {
        if (locked || answers[0] !== null) return;
        const h = hit(e, pillars);
        if (!h) return;
        answers[0] = h.object.userData.k as number;
        setTimeout(reveal, 1200);
      });
      fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "trivia", count: 8 }) })
        .then((r) => r.json())
        .then((j: { questions?: Question[] }) => {
          if (j.questions && j.questions.length >= 4 && qi === 0 && !locked) qs = j.questions;
        })
        .catch(() => {})
        .finally(() => ask());
      setHud("Tap a pillar to answer · 3 AI rivals are answering too");
      W.loop((dt, tt) => {
        pillars.forEach((p, k) => (p.position.y = 1.1 + Math.sin(tt * 2 + k) * 0.06));
        bots.forEach((b, i) => (b.position.y = Math.abs(Math.sin(tt * 3 + i)) * (answers[i + 1] !== null ? 0.25 : 0.05)));
        void dt;
      });
    }

    /* ======================= FINDER ======================= */
    if (mode === "finder") {
      const SHAPES: Array<[string, () => THREE.BufferGeometry]> = [
        ["cube", () => new THREE.BoxGeometry(0.8, 0.8, 0.8)],
        ["sphere", () => new THREE.SphereGeometry(0.5, 20, 16)],
        ["cone", () => new THREE.ConeGeometry(0.45, 1, 18)],
        ["donut", () => new THREE.TorusGeometry(0.4, 0.15, 12, 24)],
        ["pyramid", () => new THREE.ConeGeometry(0.55, 0.9, 4)],
        ["cylinder", () => new THREE.CylinderGeometry(0.35, 0.35, 0.9, 18)],
        ["crystal", () => new THREE.OctahedronGeometry(0.55)],
      ];
      const COLS: Array<[string, number]> = [["red", 0xef4444], ["blue", 0x3b82f6], ["green", 0x22c55e], ["yellow", 0xfacc15], ["purple", 0xa855f7], ["pink", 0xf472b6], ["cyan", 0x22d3ee], ["white", 0xf8fafc]];
      const objs: THREE.Mesh[] = [];
      const used = new Set<string>();
      while (objs.length < 26) {
        const [sn, sg] = pick(SHAPES);
        const [cn, cv] = pick(COLS);
        const big = Math.random() < 0.5;
        const k = `${big ? "big" : "small"} ${cn} ${sn}`;
        if (used.has(k)) continue;
        used.add(k);
        const m = new THREE.Mesh(sg(), neon(cv, 0.35));
        m.scale.setScalar(big ? 1.3 : 0.75);
        m.position.set(rand(-9, 9), rand(0.6, 3.5), rand(-9, 2));
        m.userData.name = k;
        scene.add(m);
        objs.push(m);
      }
      const hunter = bots[0];
      hunter.position.set(0, 0, 5);
      scene.add(hunter);
      camera.position.set(0, 6, 12);
      camera.lookAt(0, 1.5, -3);
      const sc = [0, 0];
      let rnd = 0;
      let target: THREE.Mesh | null = null;
      let aiT = 0;
      const next = () => {
        if (rnd >= 6) {
          finish(
            [
              { name: me, isUser: true, color: "#fff", value: `${sc[0]} found` },
              { name: getModel(rivals[0])?.name ?? "AI", color: colorOf(rivals[0]), value: `${sc[1]} found` },
            ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
            "ALL FOUND",
          );
          return;
        }
        target = pick(objs.filter((o) => o.visible));
        aiT = rand(8, 13);
        const n = target.userData.name as string;
        const area = target.position.x < -3 ? "on the left" : target.position.x > 3 ? "on the right" : "in the middle";
        const height = target.position.y > 2.2 ? "floating high" : "down low";
        setHud(`Clue ${rnd + 1}/6 from ${getModel(rivals[0])?.name}: find the ${n} ${height} ${area}! · ${me} ${sc[0]} – ${sc[1]}`);
      };
      next();
      onDown((e) => {
        if (!target || over) return;
        const h = hit(e, objs.filter((o) => o.visible));
        if (h?.object === target) {
          sc[0]++;
          target.visible = false;
          setBanner("FOUND!");
          gameApi.log(`${me} found the ${target.userData.name}`);
          setTimeout(() => setBanner(""), 700);
          rnd++;
          next();
        }
      });
      W.loop((dt, tt) => {
        objs.forEach((o, i) => {
          o.rotation.y += dt * 0.6;
          o.position.y += Math.sin(tt * 1.5 + i) * 0.002;
        });
        if (target && !over) {
          aiT -= dt;
          const goal = target.position.clone().setY(0).add(new THREE.Vector3(0, 0, 1));
          const d = goal.distanceTo(hunter.position);
          if (aiT < 4 && d > 0.3) hunter.position.add(goal.sub(hunter.position).normalize().multiplyScalar(Math.min(d, dt * 4)));
          hunter.lookAt(target.position.x, 0, target.position.z);
          if (aiT <= 0) {
            sc[1]++;
            target.visible = false;
            setBanner(`${getModel(rivals[0])?.name} found it!`);
            gameApi.log(`${getModel(rivals[0])?.name} found the ${target.userData.name} first`);
            setTimeout(() => setBanner(""), 900);
            rnd++;
            next();
          }
        }
      });
    }

    /* ======================= BRAIN BOOST (memory cubes) ======================= */
    if (mode === "brain") {
      const COLS = [0xa855f7, 0xec4899, 0x22d3ee, 0x34d399, 0xfacc15, 0x60a5fa, 0xf472b6, 0x818cf8, 0x2dd4bf];
      const cubes = COLS.map((c, i) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), neon(c, 0.08));
        m.position.set(((i % 3) - 1) * 2, 1 + Math.floor(i / 3) * 2, -2);
        m.userData.i = i;
        scene.add(m);
        return m;
      });
      const rival = bots[1];
      rival.position.set(4.5, 0, 0);
      rival.rotation.y = -0.6;
      scene.add(rival);
      camera.position.set(0, 3, 9);
      camera.lookAt(0, 3, -2);
      const flash = (i: number, ms = 380) => {
        const m = cubes[i].material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = 1.6;
        cubes[i].scale.setScalar(1.15);
        setTimeout(() => {
          m.emissiveIntensity = 0.08;
          cubes[i].scale.setScalar(1);
        }, ms);
      };
      const seq: number[] = [];
      let input: number[] = [];
      let phase: "show" | "you" | "ai" = "show";
      let best = [0, 0];
      const rivalName = getModel(rivals[1])?.name ?? "AI";
      const show = () => {
        phase = "show";
        seq.push(Math.floor(Math.random() * 9));
        setHud(`Watch the sequence (${seq.length}) · best: ${me} ${best[0]} – ${best[1]} ${rivalName}`);
        seq.forEach((s, k) => setTimeout(() => flash(s), 600 + k * 650));
        setTimeout(() => {
          phase = "you";
          input = [];
          setHud(`Your turn — repeat ${seq.length} cubes`);
        }, 700 + seq.length * 650);
      };
      const aiTurn = () => {
        phase = "ai";
        setHud(`${rivalName} is repeating the sequence…`);
        const fail = Math.random() < Math.min(0.85, 0.05 + seq.length * 0.07);
        const at = fail ? Math.floor(Math.random() * seq.length) : -1;
        seq.forEach((s, k) =>
          setTimeout(() => {
            if (k > at && at >= 0) return;
            flash(k === at ? (s + 1) % 9 : s, 300);
          }, 500 + k * 500),
        );
        setTimeout(() => {
          if (!fail) best[1] = seq.length;
          if (fail && best[0] < seq.length) {
            finish(
              [
                { name: me, isUser: true, color: "#fff", value: `${best[0]} steps` },
                { name: rivalName, color: colorOf(rivals[1]), value: `${best[1]} steps` },
              ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
              `${rivalName} slipped!`,
            );
            return;
          }
          show();
        }, 700 + seq.length * 500);
      };
      onDown((e) => {
        if (phase !== "you" || over) return;
        const h = hit(e, cubes);
        if (!h) return;
        const i = h.object.userData.i as number;
        flash(i, 220);
        input.push(i);
        if (seq[input.length - 1] !== i) {
          setBanner("WRONG!");
          finish(
            [
              { name: me, isUser: true, color: "#fff", value: `${best[0]} steps` },
              { name: rivalName, color: colorOf(rivals[1]), value: `${best[1]} steps` },
            ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
            "GAME OVER",
          );
          return;
        }
        if (input.length === seq.length) {
          best[0] = seq.length;
          setTimeout(aiTurn, 600);
        }
      });
      setTimeout(show, 600);
      W.loop((dt, tt) => {
        cubes.forEach((c, i) => (c.rotation.y = Math.sin(tt + i) * 0.25));
        void dt;
      });
    }

    /* ======================= HIDDEN SPY (maze) ======================= */
    if (mode === "hiddenspy") {
      const g = maze(8, 8);
      const CS = 2.4;
      const off = (g.length * CS) / 2;
      const boxes: Box2[] = [];
      const wallMat = neon(0x1e1238, 0.2);
      const edge = new THREE.LineBasicMaterial({ color: 0x7c3aed });
      g.forEach((row, r) =>
        row.forEach((v, c) => {
          if (!v) return;
          const m = new THREE.Mesh(new THREE.BoxGeometry(CS, 3, CS), wallMat);
          m.position.set(c * CS - off + CS / 2, 1.5, r * CS - off + CS / 2);
          scene.add(m);
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edge);
          e.position.copy(m.position);
          scene.add(e);
          boxes.push({ x: m.position.x, z: m.position.z, hw: CS / 2, hd: CS / 2 });
        }),
      );
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(g.length * CS, g.length * CS), new THREE.MeshStandardMaterial({ color: 0x0b0716 }));
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      const free: Array<[number, number]> = [];
      g.forEach((row, r) => row.forEach((v, c) => !v && free.push([r, c])));
      const w2 = ([r, c]: [number, number]) => new THREE.Vector3(c * CS - off + CS / 2, 0, r * CS - off + CS / 2);
      const spies = shuffle(free.filter(([r, c]) => r + c > 6)).slice(0, 7).map((cell) => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), neon(0xfacc15, 1.4));
        m.position.copy(w2(cell)).setY(1.2);
        const light = new THREE.PointLight(0xfacc15, 4, 5);
        m.add(light);
        scene.add(m);
        return { m, cell, taken: -1 };
      });
      const p = w2([1, 1]);
      const hunter = bots[0];
      hunter.position.copy(w2(free[free.length - 1]));
      scene.add(hunter);
      let path: Array<[number, number]> = [];
      let repath = 0;
      const sc = [0, 0];
      scene.add(camera);
      cleanups.push(attachLook(renderer.domElement, (dx, dy) => {
        inp.current.yaw -= dx;
        inp.current.pitch = Math.max(-1, Math.min(1, inp.current.pitch - dy));
      }));
      const keys = new Set<string>();
      const kd = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
      const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
      window.addEventListener("keydown", kd);
      window.addEventListener("keyup", ku);
      cleanups.push(() => window.removeEventListener("keydown", kd), () => window.removeEventListener("keyup", ku));
      const cellAt = (v: THREE.Vector3): [number, number] => [Math.floor((v.z + off) / CS), Math.floor((v.x + off) / CS)];
      W.loop((dt, tt) => {
        const ip = inp.current;
        const fx = -Math.sin(ip.yaw);
        const fz = -Math.cos(ip.yaw);
        const mx = ip.mx + ((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0));
        const mz = -ip.my + ((keys.has("w") ? 1 : 0) - (keys.has("s") ? 1 : 0));
        p.x += (fx * mz - fz * mx) * 4.2 * dt;
        p.z += (fz * mz + fx * mx) * 4.2 * dt;
        collide(p, 0.45, boxes, off);
        camera.position.set(p.x, 1.6, p.z);
        camera.rotation.set(ip.pitch, ip.yaw, 0, "YXZ");
        repath -= dt;
        const left = spies.filter((s) => s.taken < 0);
        if (left.length && !over) {
          if (repath <= 0 || !path.length) {
            const tgt = left.sort((a, b) => a.m.position.distanceTo(hunter.position) - b.m.position.distanceTo(hunter.position))[0];
            path = bfs(g, cellAt(hunter.position), tgt.cell).slice(1);
            repath = 1.5;
          }
          const nx = path[0];
          if (nx) {
            const goal = w2(nx);
            const d = goal.distanceTo(hunter.position.clone().setY(0));
            hunter.position.add(goal.clone().sub(hunter.position).setY(0).normalize().multiplyScalar(Math.min(d, dt * 2.4)));
            hunter.lookAt(goal.x, 0, goal.z);
            if (d < 0.2) path.shift();
          }
        }
        for (const s of spies) {
          if (s.taken >= 0) continue;
          s.m.rotation.y += dt * 2;
          s.m.position.y = 1.2 + Math.sin(tt * 3) * 0.15;
          if (s.m.position.distanceTo(new THREE.Vector3(p.x, 1.2, p.z)) < 1) {
            s.taken = 0;
            sc[0]++;
            s.m.visible = false;
            setBanner("SPY FOUND!");
            gameApi.log(`${me} grabbed a hidden spy in the maze (${sc[0]}–${sc[1]})`);
            setTimeout(() => setBanner(""), 700);
          } else if (s.m.position.distanceTo(hunter.position.clone().setY(1.2)) < 1) {
            s.taken = 1;
            sc[1]++;
            gameApi.log(`${getModel(rivals[0])?.name} grabbed a hidden spy in the maze (${sc[0]}–${sc[1]})`);
            s.m.visible = false;
            path = [];
          }
        }
        setHud(`Spies: ${me} ${sc[0]} – ${sc[1]} ${getModel(rivals[0])?.name} · ${spies.filter((s) => s.taken < 0).length} left · drag to look`);
        if (!over && spies.every((s) => s.taken >= 0))
          finish(
            [
              { name: me, isUser: true, color: "#fff", value: `${sc[0]} spies` },
              { name: getModel(rivals[0])?.name ?? "AI", color: colorOf(rivals[0]), value: `${sc[1]} spies` },
            ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
            sc[0] > sc[1] ? "MASTER SPY!" : "OUTSMARTED",
          );
      });
    }

    /* ======================= CAKE 3D ======================= */
    if (mode === "cake") {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.2, 48), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.3 }));
      scene.add(plate);
      const cake = new THREE.Group();
      scene.add(cake);
      const tops: THREE.Object3D[] = [];
      let layerMeshes: THREE.Mesh[] = [];
      let lastKey = "";
      const counts: Record<string, number> = {};
      const rebuild = () => {
        const { layers, color } = cakeRef.current;
        const k = `${layers}${color}`;
        if (k === lastKey) return;
        lastKey = k;
        layerMeshes.forEach((m) => cake.remove(m));
        layerMeshes = [];
        let y = 0.1;
        for (let i = 0; i < layers; i++) {
          const r = 2.6 - i * 0.6;
          const sponge = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.9, 48), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }));
          sponge.position.y = y + 0.45;
          cake.add(sponge);
          const frost = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.22, 48), new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.12 }));
          frost.position.y = y + 0.95;
          cake.add(frost);
          layerMeshes.push(sponge, frost);
          y += 1.05;
        }
      };
      rebuild();
      camera.position.set(0, 6, 8);
      camera.lookAt(0, 1.4, 0);
      let yaw = 0;
      let drag: { x: number; moved: number } | null = null;
      renderer.domElement.addEventListener("pointermove", (e) => {
        if (!drag) return;
        yaw += (e.clientX - drag.x) * 0.01;
        drag.moved += Math.abs(e.clientX - drag.x);
        drag.x = e.clientX;
      });
      const up = (e: PointerEvent) => {
        if (drag && drag.moved < 6) {
          const h = hit(e, layerMeshes);
          if (h && h.face && h.face.normal.y > 0.5) {
            const tool = cakeRef.current.tool;
            let o: THREE.Object3D;
            if (tool === "cherry") o = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), neon(0xdc2626, 0.3));
            else if (tool === "candle") {
              o = new THREE.Group();
              const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), neon(0x93c5fd, 0.3));
              c.position.y = 0.3;
              o.add(c);
              const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 10), neon(0xfacc15, 2));
              f.position.y = 0.7;
              o.add(f);
            } else if (tool === "strawberry") o = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 10), neon(0xef4444, 0.2));
            else if (tool === "choco") o = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
            else o = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), neon(0xfacc15, 1));
            const local = cake.worldToLocal(h.point.clone());
            o.position.copy(local);
            cake.add(o);
            tops.push(o);
            counts[tool] = (counts[tool] ?? 0) + 1;
          }
        }
        drag = null;
      };
      renderer.domElement.addEventListener("pointerup", up);
      onDown((e) => (drag = { x: e.clientX, moved: 0 }));
      cleanups.push(() => renderer.domElement.removeEventListener("pointerup", up));
      cakeApi.current = {
        describe: () => `A ${cakeRef.current.layers}-layer round 3D cake with ${cakeRef.current.color} frosting. Toppings: ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}.`,
      };
      setHud("Tap the top of a layer to place toppings · drag to spin");
      W.loop((dt) => {
        rebuild();
        cake.rotation.y = yaw;
        plate.rotation.y = yaw;
        void dt;
      });
    }

    /* ======================= TOWER DEFENSE ======================= */
    if (mode === "tower") {
      const PATH: Array<[number, number]> = [[-12, -8], [-4, -8], [-4, 4], [6, 4], [6, -6], [12, -6]];
      const pathPts = PATH.map(([x, z]) => new THREE.Vector3(x, 0.1, z));
      for (let i = 0; i < pathPts.length - 1; i++) {
        const a = pathPts[i];
        const b = pathPts[i + 1];
        const len = a.distanceTo(b);
        const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(b.x - a.x) + 2, 0.12, Math.abs(b.z - a.z) + 2), neon(0x3b0764, 0.4));
        m.position.set((a.x + b.x) / 2, 0.06, (a.z + b.z) / 2);
        scene.add(m);
        void len;
      }
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), new THREE.MeshStandardMaterial({ color: 0x0b1020 }));
      ground.rotation.x = -Math.PI / 2;
      scene.add(ground);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(1), neon(0x22d3ee, 1));
      core.position.set(13, 1.2, -6);
      scene.add(core);
      camera.position.set(0, 20, 14);
      camera.lookAt(0, 0, -1);
      interface En {
        m: THREE.Group;
        hp: number;
        max: number;
        seg: number;
        t: number;
        speed: number;
      }
      interface Tw {
        m: THREE.Group;
        cd: number;
        by: string;
      }
      const ens: En[] = [];
      const tws: Tw[] = [];
      let gold = 120;
      let lives = 15;
      let wave = 0;
      let spawnLeft = 0;
      let spawnT = 0;
      let waveT = 3;
      let kills = 0;
      let mateT = 12;
      const lasers: Array<{ l: THREE.Line; life: number }> = [];
      const onPath = (x: number, z: number) => PATH.some(([ax, az], i) => {
        if (i === PATH.length - 1) return false;
        const [bx, bz] = PATH[i + 1];
        return x > Math.min(ax, bx) - 1.6 && x < Math.max(ax, bx) + 1.6 && z > Math.min(az, bz) - 1.6 && z < Math.max(az, bz) + 1.6;
      });
      const build = (x: number, z: number, by: string, col: string) => {
        if (onPath(x, z) || tws.some((t) => t.m.position.distanceTo(new THREE.Vector3(x, 0, z)) < 1.8)) return false;
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1, 12), neon(col, 0.3));
        base.position.y = 0.5;
        g.add(base);
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), neon(col, 1));
        top.position.y = 1.3;
        g.add(top);
        g.position.set(x, 0, z);
        scene.add(g);
        tws.push({ m: g, cd: 0, by });
        return true;
      };
      onDown((e) => {
        if (over) return;
        const h = hit(e, [ground]);
        if (!h) return;
        if (gold >= 50 && build(h.point.x, h.point.z, "you", "#ffffff")) gold -= 50;
      });
      W.loop((dt, tt) => {
        if (over) return;
        core.rotation.y += dt;
        if (spawnLeft <= 0 && !ens.length) {
          waveT -= dt;
          if (waveT <= 0) {
            wave++;
            if (wave > 10) {
              finish([{ name: me, isUser: true, color: "#fff", value: `${kills} kills` }, { name: `Lives left: ${lives}`, value: "", color: "#22d3ee" }], "BASE DEFENDED!");
              return;
            }
            spawnLeft = 5 + wave * 2;
            waveT = 4;
            setBanner(`WAVE ${wave}`);
            gameApi.log(`Tower defense wave ${wave} began — ${lives} lives left, ${kills} kills so far`);
            setTimeout(() => setBanner(""), 1000);
          }
        }
        spawnT -= dt;
        if (spawnLeft > 0 && spawnT <= 0) {
          spawnT = Math.max(0.35, 1 - wave * 0.05);
          spawnLeft--;
          const id = pick(["jarvis", "sonnet", "liss", "sparco"]);
          const m = botMesh(colorOf(id), "", { scale: 0.55, tag: false });
          m.position.copy(pathPts[0]);
          scene.add(m);
          const hp = 30 + wave * 14;
          ens.push({ m, hp, max: hp, seg: 0, t: 0, speed: 2.2 + wave * 0.12 });
        }
        mateT -= dt;
        if (mateT <= 0) {
          mateT = 14;
          for (let k = 0; k < 20; k++) if (build(rand(-12, 12), rand(-9, 8), rivals[0], colorOf(rivals[0]))) break;
        }
        for (const e of ens) {
          const a = pathPts[e.seg];
          const b = pathPts[e.seg + 1];
          if (!b) continue;
          e.t += (e.speed * dt) / a.distanceTo(b);
          if (e.t >= 1) {
            e.seg++;
            e.t = 0;
          }
          const a2 = pathPts[e.seg];
          const b2 = pathPts[e.seg + 1];
          if (!b2) {
            e.hp = 0;
            lives--;
            continue;
          }
          e.m.position.lerpVectors(a2, b2, e.t);
          e.m.lookAt(b2.x, 0, b2.z);
        }
        for (const t of tws) {
          t.cd -= dt;
          const tgt = ens.filter((e) => e.hp > 0 && e.m.position.distanceTo(t.m.position) < 5.5).sort((p, q) => q.seg + q.t - (p.seg + p.t))[0];
          if (tgt && t.cd <= 0) {
            t.cd = 0.5;
            tgt.hp -= 16;
            const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([t.m.position.clone().setY(1.3), tgt.m.position.clone().setY(0.7)]), new THREE.LineBasicMaterial({ color: t.by === "you" ? 0x67e8f9 : 0xf472b6 }));
            scene.add(l);
            lasers.push({ l, life: 0.1 });
          }
        }
        for (const e of ens.filter((x) => x.hp <= 0)) {
          scene.remove(e.m);
          if (e.seg < pathPts.length - 1) {
            kills++;
            gold += 12;
          }
        }
        ens.splice(0, ens.length, ...ens.filter((x) => x.hp > 0));
        for (const l of lasers) l.life -= dt;
        for (const l of lasers.filter((x) => x.life <= 0)) scene.remove(l.l);
        lasers.splice(0, lasers.length, ...lasers.filter((x) => x.life > 0));
        if (lives <= 0) finish([{ name: me, isUser: true, color: "#fff", value: `${kills} kills` }, { name: `Reached wave ${wave}`, value: "", color: "#f472b6" }], "BASE FELL");
        setHud(`Wave ${wave}/10 · Lives ${lives} · Gold ${gold} (tower = 50, tap ground) · ${getModel(rivals[0])?.name} builds towers too`);
        void tt;
      });
    }

    return () => {
      cleanups.forEach((f) => f());
      W.dispose();
      cakeApi.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setRating(null);
    setRound((r) => r + 1);
  };
  const rate = async () => {
    const judge = pick(["solora", "jarvis", "elina", "nexssa"]);
    setRating("loading");
    try {
      const r = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "rate-cake", modelId: judge, cake: cakeApi.current?.describe() ?? "a cake" }) });
      const j = (await r.json()) as { score: number; feedback: string };
      setRating({ name: getModel(judge)?.name ?? "AI", score: j.score, feedback: j.feedback });
      gameApi.log(`${me} built a 3D cake: ${cakeApi.current?.describe() ?? "a cake"}`);
      gameApi.log(`${getModel(judge)?.name} rated it ${j.score}/10 — "${String(j.feedback).slice(0, 120)}"`);
      gameApi.finish({ headline: `${getModel(judge)?.name} rated the cake ${j.score}/10`, rows: [{ name: me, isUser: true, color: "#fff", value: "baker" }, { name: getModel(judge)?.name ?? "AI", id: judge, color: colorOf(judge), value: `judge · ${j.score}/10` }] });
    } catch {
      setRating({ name: "AI", score: 8, feedback: "Looks delicious!" });
    }
  };
  return (
    <GameShell title={TITLES[mode]} onExit={onExit} onRestart={again}>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 max-w-[94%] -translate-x-1/2 rounded-2xl bg-black/50 px-3 py-1.5 text-center text-xs font-semibold text-white backdrop-blur">{hud}</div>
      <Banner text={banner} />
      {mode === "hiddenspy" && (
        <div className="absolute bottom-4 left-4 z-10">
          <Joystick
            onMove={(x, y) => {
              inp.current.mx = x;
              inp.current.my = y;
            }}
          />
        </div>
      )}
      {mode === "cake" && (
        <div className="absolute bottom-3 left-1/2 z-10 grid w-[min(94vw,560px)] -translate-x-1/2 gap-2 rounded-2xl bg-black/50 p-3 backdrop-blur">
          <div className="flex flex-wrap gap-1">
            {[1, 2, 3].map((n) => (
              <Chip key={n} active={cakeUi.layers === n} onClick={() => setCakeUi((c) => ({ ...c, layers: n }))}>
                {n} layer{n > 1 ? "s" : ""}
              </Chip>
            ))}
            {["#f472b6", "#c084fc", "#67e8f9", "#86efac", "#fde68a", "#ffffff", "#78350f"].map((c) => (
              <button key={c} onClick={() => setCakeUi((x) => ({ ...x, color: c }))} className={`h-6 w-6 rounded-full border ${cakeUi.color === c ? "ring-2 ring-white" : "border-black/30"}`} style={{ background: c }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {["cherry", "strawberry", "candle", "choco", "star"].map((t) => (
              <Chip key={t} active={cakeUi.tool === t} onClick={() => setCakeUi((c) => ({ ...c, tool: t }))}>
                {t}
              </Chip>
            ))}
            <button className="og-primary ml-auto h-8 px-3 text-xs" onClick={rate}>
              <Star className="h-3.5 w-3.5" /> Rate my cake
            </button>
          </div>
          {rating && (
            <div className="text-xs text-white">
              {rating === "loading" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <b>
                    {rating.name}: {rating.score}/10
                  </b>{" "}
                  — {rating.feedback}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {mode === "hiddenspy" && <HoldBtn label="Look: drag" onHold={() => undefined} className="pointer-events-none absolute bottom-6 right-4 z-10 opacity-60" />}
      <Results open={!!rows} title={TITLES[mode]} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
