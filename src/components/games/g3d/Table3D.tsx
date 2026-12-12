"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { getModel } from "@/lib/models";
import { useGame, Banner, GameShell, Results, colorOf, type GameProps, type ResultRow } from "../kit";
import { BUBBLE_COLORS, bubbleAiPick, bubbleCluster, bubbleClusters, bubbleNew, bubblePop, bubbleScore, carromAiShot, carromBaseline, carromMoving, carromPockets, carromPocketR, carromSetup, carromStep, clamp, pick, rand, type BGrid } from "../logic";
import { mountWorld, neon, textSprite } from "./core";

type Mode = "hockey" | "football" | "carrom" | "bubble";
const TITLES: Record<Mode, string> = { hockey: "Hockey 3D", football: "Football 3D", carrom: "Carrom 3D", bubble: "Bubble 3D" };

export default function Table3D({ userName, onExit, mode: modeIn, mates = ["nextra"] }: GameProps & { mode: string }) {
  const gameApi = useGame();
  const mode = (["hockey", "football", "carrom", "bubble"].includes(modeIn) ? modeIn : "hockey") as Mode;
  const mount = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState("");
  const [banner, setBanner] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);
  const oppId = useRef(mode === "football" ? "jarvis" : mode === "carrom" ? "clexsa" : mode === "bubble" ? "solora" : "sparco");
  const opp = { id: oppId.current, name: getModel(oppId.current)?.name ?? "AI", color: colorOf(oppId.current) };
  const me = userName || "You";

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const W = mountWorld(el, { bg: mode === "football" ? 0x06121f : 0x07040f, grid: mode !== "football" });
    const { scene, camera, renderer } = W;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickPlane = (e: PointerEvent, plane: THREE.Plane) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    const pickObj = (e: PointerEvent, objs: THREE.Object3D[]) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(objs, false)[0];
    };
    const listeners: Array<[string, (e: PointerEvent) => void]> = [];
    const on = (type: string, fn: (e: PointerEvent) => void) => {
      renderer.domElement.addEventListener(type, fn as EventListener);
      listeners.push([type, fn]);
    };
    let over = false;
    const finish = (my: number, ai: number, unit: string, title: string) => {
      if (over) return;
      over = true;
      setBanner(my >= ai ? "YOU WIN!" : `${opp.name.toUpperCase()} WINS`);
      setTimeout(() => {
        setBanner("");
        setRows(
          [
            { name: me, color: "#fff", isUser: true, value: `${my} ${unit}` },
            { name: opp.name, color: opp.color, value: `${ai} ${unit}` },
            { name: title, value: "", color: "#a855f7" },
          ].sort((a, b) => (parseInt(b.value) || -1) - (parseInt(a.value) || -1)),
        );
      }, 1300);
    };

    /* ======================= HOCKEY ======================= */
    if (mode === "hockey") {
      const TW = 10;
      const TL = 17;
      const table = new THREE.Mesh(new THREE.BoxGeometry(TW + 1, 0.6, TL + 1), new THREE.MeshStandardMaterial({ color: 0x120a24, roughness: 0.3, metalness: 0.4 }));
      table.position.y = -0.3;
      scene.add(table);
      const ice = new THREE.Mesh(new THREE.PlaneGeometry(TW, TL), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.15, metalness: 0.3, emissive: 0x1e1b4b, emissiveIntensity: 0.3 }));
      ice.rotation.x = -Math.PI / 2;
      ice.position.y = 0.01;
      scene.add(ice);
      const mid = new THREE.Mesh(new THREE.PlaneGeometry(TW, 0.08), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      mid.rotation.x = -Math.PI / 2;
      mid.position.y = 0.02;
      scene.add(mid);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, TL), neon(0xa855f7, 0.8));
        rail.position.set((s * TW) / 2, 0.25, 0);
        scene.add(rail);
        const g = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 0.2), neon(s < 0 ? 0xf472b6 : 0x22d3ee, 1.4));
        g.position.set(0, 0.15, (s * TL) / 2);
        scene.add(g);
      }
      const disc = (r: number, h: number, c: THREE.ColorRepresentation) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), neon(c, 0.7));
        scene.add(m);
        return m;
      };
      const puck = disc(0.32, 0.12, 0xfacc15);
      const mine = disc(0.55, 0.3, 0xffffff);
      const ai = disc(0.55, 0.3, opp.color);
      const tag = textSprite(opp.name, opp.color, 0.45);
      scene.add(tag);
      const P = { x: 0, z: 0, vx: 0, vz: 0 };
      const M = { x: 0, z: 6, px: 0, pz: 6, tx: 0, tz: 6 };
      const A = { x: 0, z: -6, px: 0, pz: -6 };
      const sc = [0, 0];
      let wait = 1;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      on("pointermove", (e) => {
        const p = pickPlane(e, plane);
        if (p) {
          M.tx = p.x;
          M.tz = p.z;
        }
      });
      on("pointerdown", (e) => {
        const p = pickPlane(e, plane);
        if (p) {
          M.tx = p.x;
          M.tz = p.z;
        }
      });
      camera.position.set(0, 14, 13);
      camera.lookAt(0, 0, 1.5);
      W.loop((dt) => {
        if (over) return;
        M.px = M.x;
        M.pz = M.z;
        A.px = A.x;
        A.pz = A.z;
        M.x = clamp(M.x + (M.tx - M.x) * Math.min(1, dt * 16), -TW / 2 + 0.6, TW / 2 - 0.6);
        M.z = clamp(M.z + (M.tz - M.z) * Math.min(1, dt * 16), 0.6, TL / 2 - 0.6);
        const defend = P.vz < 0 || P.z < 0;
        const tx = defend ? P.x + P.vx * 0.12 : P.x * 0.4;
        const tz = defend && P.z < 0 ? Math.max(-TL / 2 + 0.8, P.z - 0.7) : -TL / 2 + 2;
        A.x += clamp(tx - A.x, -9 * dt, 9 * dt);
        A.z += clamp(tz - A.z, -9 * dt, 9 * dt);
        A.x = clamp(A.x, -TW / 2 + 0.6, TW / 2 - 0.6);
        A.z = clamp(A.z, -TL / 2 + 0.6, -0.6);
        if (wait > 0) wait -= dt;
        else {
          P.x += P.vx * dt;
          P.z += P.vz * dt;
          P.vx *= 0.996;
          P.vz *= 0.996;
          if (Math.abs(P.x) > TW / 2 - 0.32) {
            P.vx = -P.vx;
            P.x = Math.sign(P.x) * (TW / 2 - 0.32);
          }
          const inGoal = Math.abs(P.x) < 1.7;
          if (Math.abs(P.z) > TL / 2 - 0.32 && !inGoal) {
            P.vz = -P.vz;
            P.z = Math.sign(P.z) * (TL / 2 - 0.32);
          }
          if (Math.abs(P.z) > TL / 2 + 0.3) {
            const who = P.z < 0 ? 0 : 1;
            sc[who]++;
            setBanner(who === 0 ? "GOAL!" : `${opp.name} scores`);
            gameApi.log(`${who === 0 ? me : opp.name} scored (${me} ${sc[0]} – ${sc[1]} ${opp.name})`);
            setTimeout(() => setBanner(""), 900);
            Object.assign(P, { x: 0, z: 0, vx: 0, vz: 0 });
            wait = 1.1;
            if (sc[who] >= 7) finish(sc[0], sc[1], "goals", "First to 7");
          }
          for (const [pd, isAi] of [
            [M, false],
            [A, true],
          ] as Array<[typeof M | typeof A, boolean]>) {
            const dx = P.x - pd.x;
            const dz = P.z - pd.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.87 && d > 0) {
              const nx = dx / d;
              const nz = dz / d;
              const pvx = (pd.x - pd.px) / Math.max(dt, 1e-3);
              const pvz = (pd.z - pd.pz) / Math.max(dt, 1e-3);
              const rel = (P.vx - pvx) * nx + (P.vz - pvz) * nz;
              if (rel < 0) {
                P.vx -= 2 * rel * nx;
                P.vz -= 2 * rel * nz;
              }
              if (isAi) {
                P.vx += nx * 3;
                P.vz += nz * 4;
              }
              P.x = pd.x + nx * 0.88;
              P.z = pd.z + nz * 0.88;
              const sp = Math.hypot(P.vx, P.vz);
              if (sp > 22) {
                P.vx *= 22 / sp;
                P.vz *= 22 / sp;
              }
            }
          }
        }
        puck.position.set(P.x, 0.08, P.z);
        mine.position.set(M.x, 0.15, M.z);
        ai.position.set(A.x, 0.15, A.z);
        tag.position.set(A.x, 1.1, A.z);
        setHud(`${me} ${sc[0]} – ${sc[1]} ${opp.name} · first to 7`);
      });
    }

    /* ======================= FOOTBALL ======================= */
    if (mode === "football") {
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 1 }));
      pitch.rotation.x = -Math.PI / 2;
      scene.add(pitch);
      for (let i = 0; i < 10; i++) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(60, 3), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x166534 : 0x15803d }));
        s.rotation.x = -Math.PI / 2;
        s.position.set(0, 0.005, -27 + i * 6);
        scene.add(s);
      }
      const GW = 7.3;
      const GH = 2.44;
      const post = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3 });
      for (const x of [-GW / 2, GW / 2]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, GH, 10), post);
        p.position.set(x, GH / 2, -11);
        scene.add(p);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, GW, 10), post);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, GH, -11);
      scene.add(bar);
      const net = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH, 14, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 }));
      net.position.set(0, GH / 2, -12);
      scene.add(net);
      const goalPlane = new THREE.Mesh(new THREE.PlaneGeometry(GW + 2, GH + 1), new THREE.MeshBasicMaterial({ visible: false }));
      goalPlane.position.set(0, GH / 2, -11);
      scene.add(goalPlane);
      const keeperCol = { shoot: opp.color, keep: "#ffffff" };
      const keeper = new THREE.Group();
      const kb = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 4, 10), neon(opp.color, 0.4));
      kb.position.y = 1;
      keeper.add(kb);
      const kh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), new THREE.MeshStandardMaterial({ color: 0xf1f0ff }));
      kh.position.y = 1.85;
      keeper.add(kh);
      keeper.position.set(0, 0, -10.8);
      scene.add(keeper);
      const ktag = textSprite(opp.name, opp.color, 0.4);
      ktag.position.y = 2.5;
      keeper.add(ktag);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      scene.add(ball);
      camera.position.set(0, 2.4, 1.5);
      camera.lookAt(0, 1.2, -11);
      const st = { role: "shoot" as "shoot" | "keep", round: 0, sc: [0, 0], fly: null as null | { t: number; tx: number; ty: number }, keepX: 0, keepTarget: 0, userDive: 0, busy: false };
      const resetBall = () => ball.position.set(0, 0.22, -0.5);
      resetBall();
      const resolve = () => {
        const f = st.fly;
        if (!f) return;
        const kx = st.role === "shoot" ? st.keepTarget : st.userDive;
        const inside = Math.abs(f.tx) < GW / 2 - 0.1 && f.ty < GH - 0.05 && f.ty > 0;
        const saved = inside && Math.abs(kx - f.tx) < 1.1;
        const goal = inside && !saved;
        if (st.role === "shoot" && goal) st.sc[0]++;
        if (st.role === "keep" && goal) st.sc[1]++;
        setBanner(goal ? "GOAL!" : saved ? "SAVED!" : "MISSED!");
        gameApi.log(`${st.role === "shoot" ? me : opp.name} took a penalty — ${goal ? "GOAL" : saved ? `saved by ${st.role === "shoot" ? opp.name : me}` : "missed the target"}`);
        setTimeout(() => {
          setBanner("");
          st.fly = null;
          resetBall();
          if (st.role === "keep") st.round++;
          st.role = st.role === "shoot" ? "keep" : "shoot";
          (kb.material as THREE.MeshStandardMaterial).color.set(st.role === "shoot" ? keeperCol.shoot : keeperCol.keep);
          (kb.material as THREE.MeshStandardMaterial).emissive.set(st.role === "shoot" ? keeperCol.shoot : keeperCol.keep);
          st.keepTarget = 0;
          st.userDive = 0;
          st.busy = false;
          if ((st.round >= 5 && st.sc[0] !== st.sc[1]) || st.round >= 10) return finish(st.sc[0], st.sc[1], "goals", "Penalty shootout");
          if (st.role === "keep") {
            st.busy = true;
            setTimeout(() => {
              st.fly = { t: 0, tx: rand(-GW / 2 + 0.4, GW / 2 - 0.4), ty: rand(0.3, GH - 0.3) };
              setTimeout(resolve, 900);
            }, 1500);
          }
        }, 1300);
      };
      on("pointerdown", (e) => {
        if (over) return;
        const h = pickObj(e, [goalPlane]);
        if (!h) return;
        if (st.role === "shoot" && !st.busy) {
          st.busy = true;
          st.fly = { t: 0, tx: h.point.x, ty: h.point.y };
          st.keepTarget = Math.random() < 0.45 ? h.point.x + rand(-0.6, 0.6) : rand(-GW / 2 + 0.6, GW / 2 - 0.6);
          setTimeout(resolve, 900);
        } else if (st.role === "keep") st.userDive = clamp(h.point.x, -GW / 2, GW / 2);
      });
      W.loop((dt) => {
        const target = st.role === "shoot" ? (st.fly ? st.keepTarget : Math.sin(performance.now() / 500) * 0.4) : st.userDive;
        st.keepX += (target - st.keepX) * Math.min(1, dt * (st.fly ? 6 : 3));
        keeper.position.x = st.keepX;
        keeper.rotation.z = st.fly ? clamp((target - st.keepX) * -0.4, -0.9, 0.9) : 0;
        if (st.fly) {
          st.fly.t = Math.min(1, st.fly.t + dt / 0.85);
          const p = st.fly.t;
          ball.position.set(st.fly.tx * p, 0.22 + (st.fly.ty - 0.22) * p + Math.sin(p * Math.PI) * 1.2, -0.5 + (-10.6 + 0.5) * p);
          ball.rotation.x -= dt * 20;
        }
        setHud(`${me} ${st.sc[0]} – ${st.sc[1]} ${opp.name} · round ${Math.min(5, st.round + 1)}/5 · ${st.role === "shoot" ? "Tap the goal to shoot" : `${opp.name} shoots — tap where to dive`}`);
      });
    }

    /* ======================= CARROM ======================= */
    if (mode === "carrom") {
      const S = 1000;
      const K = 10 / S;
      const board = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.5, 10.6), new THREE.MeshStandardMaterial({ color: 0x5b2d0e, roughness: 0.6 }));
      board.position.y = -0.25;
      scene.add(board);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0xf2d7a6, roughness: 0.5 }));
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.01;
      scene.add(top);
      for (const [px, pz] of carromPockets(S)) {
        const h = new THREE.Mesh(new THREE.CircleGeometry(carromPocketR(S) * K, 24), new THREE.MeshBasicMaterial({ color: 0x050505 }));
        h.rotation.x = -Math.PI / 2;
        h.position.set(px * K - 5, 0.02, pz * K - 5);
        scene.add(h);
      }
      const d = carromSetup(S);
      const meshes = d.map((b) => {
        const col = b.kind === "striker" ? 0xa855f7 : b.kind === "queen" ? 0xe11d48 : b.kind === "white" ? 0xfefce8 : 0x1c1917;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(b.r * K, b.r * K, 0.12, 28), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, emissive: b.kind === "striker" ? col : 0x000000, emissiveIntensity: 0.4 }));
        scene.add(m);
        return m;
      });
      const aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x22d3ee }));
      aimLine.visible = false;
      scene.add(aimLine);
      camera.position.set(0, 11, 8.5);
      camera.lookAt(0, 0, 0.6);
      const st = { turn: 0, sc: [0, 0], shooting: false, drag: false, got: 0, foul: false };
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const toBoard = (v: THREE.Vector3) => ({ x: (v.x + 5) / K, y: (v.z + 5) / K });
      let dragPt: { x: number; y: number } | null = null;
      const nextTurn = () => {
        const striker = d[0];
        if (striker.in) {
          striker.in = false;
          st.sc[st.turn] = Math.max(0, st.sc[st.turn] - 1);
        }
        if (!d.slice(1).some((x) => !x.in)) return finish(st.sc[0], st.sc[1], "pts", "Coin 1 · Queen 3");
        if (!(st.got > 0 && !st.foul)) st.turn = st.turn ? 0 : 1;
        st.got = 0;
        st.foul = false;
        striker.vx = 0;
        striker.vy = 0;
        striker.x = S / 2;
        striker.y = carromBaseline(S, st.turn === 0 ? "bottom" : "top");
        if (st.turn === 1)
          setTimeout(() => {
            const shot = carromAiShot(d, S, "top", 0.75);
            striker.x = shot.x;
            setTimeout(() => {
              striker.vx = shot.vx;
              striker.vy = shot.vy;
              st.shooting = true;
            }, 600);
          }, 900);
      };
      on("pointerdown", (e) => {
        if (st.turn || st.shooting || over) return;
        const p = pickPlane(e, plane);
        if (!p) return;
        const b = toBoard(p);
        if (Math.hypot(b.x - d[0].x, b.y - d[0].y) < d[0].r * 2.4) st.drag = true;
        else if (Math.abs(b.y - carromBaseline(S, "bottom")) < 70) d[0].x = clamp(b.x, S * 0.27, S * 0.73);
      });
      on("pointermove", (e) => {
        if (!st.drag) return;
        const p = pickPlane(e, plane);
        if (p) dragPt = toBoard(p);
      });
      on("pointerup", () => {
        if (st.drag && dragPt) {
          const dx = d[0].x - dragPt.x;
          const dy = d[0].y - dragPt.y;
          const pw = Math.min(1, Math.hypot(dx, dy) / 260);
          if (pw > 0.05) {
            const l = Math.hypot(dx, dy);
            d[0].vx = (dx / l) * S * 3.4 * pw;
            d[0].vy = (dy / l) * S * 3.4 * pw;
            st.shooting = true;
          }
        }
        st.drag = false;
        dragPt = null;
        aimLine.visible = false;
      });
      W.loop((dt) => {
        if (st.shooting) {
          for (const p of carromStep(d, dt, S)) {
            if (p.kind === "striker") st.foul = true;
            else {
              st.sc[st.turn] += p.kind === "queen" ? 3 : 1;
              gameApi.log(`${st.turn === 0 ? me : opp.name} pocketed ${p.kind === "queen" ? "the QUEEN" : `a ${p.kind} coin`}`);
              st.got++;
            }
          }
          if (!carromMoving(d)) {
            st.shooting = false;
            nextTurn();
          }
        }
        d.forEach((b, i) => {
          meshes[i].visible = !b.in;
          meshes[i].position.set(b.x * K - 5, 0.07, b.y * K - 5);
        });
        if (st.drag && dragPt) {
          const sx = d[0].x * K - 5;
          const sz = d[0].y * K - 5;
          const ex = (d[0].x + (d[0].x - dragPt.x) * 2.2) * K - 5;
          const ez = (d[0].y + (d[0].y - dragPt.y) * 2.2) * K - 5;
          aimLine.geometry.setFromPoints([new THREE.Vector3(sx, 0.15, sz), new THREE.Vector3(ex, 0.15, ez)]);
          aimLine.visible = true;
        }
        setHud(`${me} ${st.sc[0]} – ${st.sc[1]} ${opp.name} · ${st.turn === 0 ? "Your turn: slide striker, drag it back & release" : `${opp.name} is aiming…`}`);
      });
    }

    /* ======================= BUBBLE 3D ======================= */
    if (mode === "bubble") {
      const ROWS = 7;
      const COLS = 8;
      let g: BGrid = bubbleNew(ROWS, COLS, 5);
      const sc = [0, 0];
      let turn = 0;
      const geo = new THREE.SphereGeometry(0.45, 24, 18);
      const mats = BUBBLE_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2 }));
      let spheres: THREE.Mesh[] = [];
      const build = () => {
        spheres.forEach((s) => scene.remove(s));
        spheres = [];
        g.forEach((row, r) =>
          row.forEach((v, c) => {
            if (v < 0) return;
            const m = new THREE.Mesh(geo, mats[v]);
            m.position.set((c - (COLS - 1) / 2) * 1.0, (ROWS - 1 - r) * 1.0 + 0.6, 0);
            m.userData = { r, c };
            scene.add(m);
            spheres.push(m);
          }),
        );
      };
      build();
      camera.position.set(0, 4, 10.5);
      camera.lookAt(0, 3.4, 0);
      const pop = (cells: Array<[number, number]>, who: number) => {
        g = bubblePop(g, cells);
        sc[who] += bubbleScore(cells.length);
        if (cells.length >= 6) gameApi.log(`${who === 0 ? me : opp.name} popped ${cells.length} bubbles at once`);
        build();
        if (!bubbleClusters(g).length) return finish(sc[0], sc[1], "pts", "Bubble 3D");
        turn = who ? 0 : 1;
        if (turn === 1)
          setTimeout(() => {
            const cl = bubbleAiPick(g, "medium");
            if (cl) {
              spheres.filter((s) => cl.some(([r, c]) => s.userData.r === r && s.userData.c === c)).forEach((s) => s.scale.setScalar(1.25));
              setTimeout(() => pop(cl, 1), 600);
            }
          }, 700);
      };
      on("pointerdown", (e) => {
        if (turn !== 0 || over) return;
        const h = pickObj(e, spheres);
        if (!h) return;
        const { r, c } = h.object.userData as { r: number; c: number };
        const cl = bubbleCluster(g, r, c);
        if (cl.length >= 2) pop(cl, 0);
      });
      W.loop((dt, tt) => {
        spheres.forEach((s, i) => (s.position.z = Math.sin(tt * 2 + i * 0.3) * 0.08));
        camera.position.x = Math.sin(tt * 0.2) * 1.5;
        camera.lookAt(0, 3.4, 0);
        setHud(`${me} ${sc[0]} – ${sc[1]} ${opp.name} · ${turn === 0 ? "Your turn: tap a group of 2+" : `${opp.name} is choosing…`}`);
        void dt;
      });
    }

    return () => {
      listeners.forEach(([tp, fn]) => renderer.domElement.removeEventListener(tp, fn as EventListener));
      W.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setRound((r) => r + 1);
  };
  void pick;
  void mates;
  return (
    <GameShell title={`${TITLES[mode]} vs ${opp.name}`} onExit={onExit} onRestart={again}>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 max-w-[94%] -translate-x-1/2 truncate rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{hud}</div>
      <Banner text={banner} />
      <Results open={!!rows} title={TITLES[mode]} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
