"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Dices } from "lucide-react";
import { getModel } from "@/lib/models";
import { useGame, GameShell, Results, beep, type GameProps, type ResultRow } from "../kit";
import { LUDO_COLORS, ludoAiPick, ludoCell, ludoMovable, ludoMove, ludoNew, snakeCell, snakeStep, type LudoState } from "../logic";
import { drawLudoBoard, drawSnakesBoard } from "../g2d/Board";
import { canvasTexture, mountWorld, neon, textSprite } from "./core";

type Mode = "ludo" | "snakes";
const BOARD = 12;

function pipTexture(n: number) {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#120a24";
    const P: Record<number, Array<[number, number]>> = {
      1: [[64, 64]],
      2: [[34, 34], [94, 94]],
      3: [[30, 30], [64, 64], [98, 98]],
      4: [[34, 34], [94, 34], [34, 94], [94, 94]],
      5: [[30, 30], [98, 30], [64, 64], [30, 98], [98, 98]],
      6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]],
    };
    for (const [x, y] of P[n]) {
      c.beginPath();
      c.arc(x, y, 11, 0, 7);
      c.fill();
    }
  });
}
// BoxGeometry face order: +x, -x, +y, -y, +z, -z  → values 3,4,1,6,2,5 ; rotation that brings value v on top
const FACE_UP: Record<number, [number, number]> = { 1: [0, 0], 6: [Math.PI, 0], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2] };

export default function Board3D({ userName, onExit, mode: modeIn, mates = ["nextra", "elina", "bermuda"] }: GameProps & { mode: string }) {
  const gameApi = useGame();
  const mode = (modeIn === "snakes" ? "snakes" : "ludo") as Mode;
  const mount = useRef<HTMLDivElement>(null);
  const ai = [mates[0] ?? "nextra", "jarvis", mates[1] ?? "solora"];
  const names = [userName || "You", ...ai.map((id) => getModel(id)?.name ?? id)];
  const [turn, setTurn] = useState(0);
  const [msg, setMsg] = useState("Your turn — roll the dice!");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);
  const api = useRef<{ roll: () => void } | null>(null);
  const [canRoll, setCanRoll] = useState(true);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const W = mountWorld(el, { bg: 0x07040f, grid: true });
    const { scene, camera, renderer } = W;
    const tex = canvasTexture(1024, 1024, (c, w) => (mode === "ludo" ? drawLudoBoard(c, 0, 0, w) : drawSnakesBoard(c, 0, 0, w)));
    const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD, 0.4, BOARD), [
      neon(0x2a1550, 0.2),
      neon(0x2a1550, 0.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }),
      neon(0x2a1550, 0.2),
      neon(0x2a1550, 0.2),
      neon(0x2a1550, 0.2),
    ]);
    board.position.y = -0.2;
    scene.add(board);
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(board.geometry), new THREE.LineBasicMaterial({ color: 0xa855f7 }));
    frame.position.copy(board.position);
    scene.add(frame);
    const grid = mode === "ludo" ? 15 : 10;
    const u = BOARD / grid;
    const at = (r: number, c: number) => new THREE.Vector3((c + 0.5) * u - BOARD / 2, 0, (r + 0.5) * u - BOARD / 2);
    const pawn = (color: THREE.ColorRepresentation) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(u * 0.3, u * 0.36, u * 0.25, 20), neon(color, 0.3));
      base.position.y = u * 0.12;
      g.add(base);
      const body = new THREE.Mesh(new THREE.ConeGeometry(u * 0.24, u * 0.6, 20), neon(color, 0.3));
      body.position.y = u * 0.52;
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(u * 0.17, 16, 12), neon(color, 0.45));
      head.position.y = u * 0.9;
      g.add(head);
      scene.add(g);
      return g;
    };
    const dieMats = [3, 4, 1, 6, 2, 5].map((n) => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.3 }));
    const die = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dieMats);
    die.position.set(BOARD / 2 + 1.6, 0.5, BOARD / 2 - 1);
    scene.add(die);
    names.forEach((n, i) => {
      const tg = textSprite(n, mode === "ludo" ? LUDO_COLORS[i] : ["#ffffff", "#22d3ee", "#f472b6", "#facc15"][i], 0.45);
      const corner = [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ][mode === "ludo" ? [0, 1, 2, 3][i] : i];
      tg.position.set(corner[1] * (BOARD / 2 + 1), 0.8, corner[0] * (BOARD / 2 + 1));
      scene.add(tg);
    });
    let rolling = 0;
    let rollTarget = 1;
    let rollDone: ((v: number) => void) | null = null;
    const rollDie = (cb: (v: number) => void) => {
      rollTarget = 1 + Math.floor(Math.random() * 6);
      rolling = 0.9;
      rollDone = cb;
      beep(500, 0.05);
    };
    let tt = 0;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pickTokens: number[] = [];
    let pendingDie = 0;
    let onPick: ((i: number) => void) | null = null;

    /* ---------------- LUDO ---------------- */
    let ls: LudoState = ludoNew();
    const lp: THREE.Group[][] = [0, 1, 2, 3].map((c) => [0, 1, 2, 3].map(() => pawn(LUDO_COLORS[c])));
    const finished: number[] = [];
    const placeLudo = () => {
      ls.tokens.forEach((arr, c) =>
        arr.forEach((p, i) => {
          const [r, col] = ludoCell(c, p, i);
          const same = arr.filter((q, j) => j < i && q === p && p >= 0 && p < 56).length;
          const v = at(r, col);
          lp[c][i].userData.target = v.add(new THREE.Vector3(same * u * 0.15, 0, -same * u * 0.12));
        }),
      );
    };
    /* ---------------- SNAKES ---------------- */
    const pos = [0, 0, 0, 0];
    const sp = [0, 1, 2, 3].map((i) => pawn(["#ffffff", "#22d3ee", "#f472b6", "#facc15"][i]));
    const placeSnakes = () =>
      pos.forEach((p, i) => {
        const [r, c] = p === 0 ? [9, -1] : snakeCell(p);
        sp[i].userData.target = at(r, c).add(new THREE.Vector3(((i % 2) - 0.5) * u * 0.4, 0, (Math.floor(i / 2) - 0.5) * u * 0.4));
      });

    let cur = 0;
    const endGame = (order: number[]) => {
      setRows(order.map((k) => ({ name: names[k], color: mode === "ludo" ? LUDO_COLORS[k] : ["#ffffff", "#22d3ee", "#f472b6", "#facc15"][k], isUser: k === 0, value: mode === "ludo" ? `${ls.tokens[k].filter((p) => p === 56).length}/4 home` : `square ${pos[k]}` })));
    };
    const nextTurn = (extra: boolean) => {
      if (!extra) {
        do cur = (cur + 1) % 4;
        while (finished.includes(cur));
      }
      setTurn(cur);
      if (cur === 0) {
        setMsg(extra ? "Bonus roll!" : "Your turn — roll the dice!");
        setCanRoll(true);
      } else {
        setMsg(`${names[cur]} is rolling…`);
        setCanRoll(false);
        setTimeout(() => doRoll(), 700);
      }
    };
    const doRoll = () =>
      rollDie((d) => {
        if (mode === "ludo") {
          const opts = ludoMovable(ls, cur, d);
          if (!opts.length) {
            setMsg(`${names[cur]} rolled ${d} — no move`);
            setTimeout(() => nextTurn(d === 6), 800);
            return;
          }
          const apply = (t: number) => {
            const r = ludoMove({ ...ls, turn: cur }, cur, t, d);
            ls = r.state;
            placeLudo();
            beep(r.captured ? 200 : 600, r.captured ? 0.25 : 0.05);
            if (r.captured) {
              setMsg(`${names[cur]} captured a token!`);
              gameApi.log(`${names[cur]} captured an opponent token in Ludo 3D`);
            }
            if (ls.tokens[cur].every((p) => p === 56)) finished.push(cur);
            if (finished.includes(0) || finished.length >= 3) {
              const order = [...finished, ...[0, 1, 2, 3].filter((c) => !finished.includes(c))];
              setTimeout(() => endGame(order), 700);
              return;
            }
            setTimeout(() => nextTurn(r.extra), 700);
          };
          if (cur === 0) {
            if (opts.length === 1) apply(opts[0]);
            else {
              pickTokens = opts;
              pendingDie = d;
              onPick = apply;
              setMsg(`You rolled ${d} — tap a glowing pawn`);
            }
          } else setTimeout(() => apply(ludoAiPick({ ...ls, turn: cur }, cur, d)), 400);
        } else {
          const r = snakeStep(pos[cur], d);
          let i = 0;
          const walk = setInterval(() => {
            if (i < r.path.length) {
              pos[cur] = r.path[i++];
              placeSnakes();
              beep(500 + i * 40, 0.04);
              return;
            }
            clearInterval(walk);
            pos[cur] = r.final;
            placeSnakes();
            if (r.jump) {
              setMsg(`${names[cur]} ${r.jump === "ladder" ? "climbed a ladder!" : "slid down a snake!"}`);
              gameApi.log(`${names[cur]} ${r.jump === "ladder" ? "climbed a ladder" : "slid down a snake"} to square ${r.final}`);
            }
            if (r.final === 100) {
              const order = [0, 1, 2, 3].sort((a, b) => (b === cur ? 1 : 0) - (a === cur ? 1 : 0) || pos[b] - pos[a]);
              setTimeout(() => endGame(order), 600);
              return;
            }
            setTimeout(() => nextTurn(d === 6), 500);
          }, 200);
        }
      });
    api.current = {
      roll: () => {
        if (cur !== 0 || rolling > 0 || pickTokens.length) return;
        setCanRoll(false);
        doRoll();
      },
    };
    const down = (e: PointerEvent) => {
      if (!pickTokens.length || !onPick) return;
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const objs = pickTokens.map((i) => lp[0][i]);
      const h = ray.intersectObjects(objs, true)[0];
      if (!h) return;
      let o: THREE.Object3D | null = h.object;
      while (o && !objs.includes(o as THREE.Group)) o = o.parent;
      const idx = objs.indexOf(o as THREE.Group);
      if (idx < 0) return;
      const t = pickTokens[idx];
      pickTokens = [];
      const fn = onPick;
      onPick = null;
      fn(t);
      void pendingDie;
    };
    renderer.domElement.addEventListener("pointerdown", down);
    if (mode === "ludo") {
      sp.forEach((p) => (p.visible = false));
      placeLudo();
    } else {
      lp.flat().forEach((p) => (p.visible = false));
      placeSnakes();
    }
    camera.position.set(0, 13, 11);
    camera.lookAt(0, 0, 0.5);
    W.loop((dt) => {
      tt += dt;
      for (const g of [...lp.flat(), ...sp]) {
        const tg = g.userData.target as THREE.Vector3 | undefined;
        if (tg) {
          g.position.lerp(tg, Math.min(1, dt * 8));
          const hop = g.position.distanceTo(tg);
          g.position.y = Math.min(0.8, hop * 0.6);
        }
      }
      pickTokens.forEach((i) => (lp[0][i].position.y = 0.25 + Math.abs(Math.sin(tt * 5)) * 0.3));
      if (rolling > 0) {
        rolling -= dt;
        die.rotation.x += dt * 14;
        die.rotation.y += dt * 11;
        die.position.y = 0.5 + Math.abs(Math.sin(rolling * 9)) * 1.2;
        if (rolling <= 0) {
          const [rx, rz] = FACE_UP[rollTarget];
          die.rotation.set(rx, 0, rz);
          die.position.y = 0.5;
          const cb = rollDone;
          rollDone = null;
          cb?.(rollTarget);
        }
      }
      camera.position.x = Math.sin(tt * 0.15) * 2;
      camera.lookAt(0, 0, 0.5);
    });
    return () => {
      renderer.domElement.removeEventListener("pointerdown", down);
      W.dispose();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setTurn(0);
    setCanRoll(true);
    setMsg("Your turn — roll the dice!");
    setRound((r) => r + 1);
  };
  const colors = mode === "ludo" ? LUDO_COLORS : ["#ffffff", "#22d3ee", "#f472b6", "#facc15"];
  return (
    <GameShell title={mode === "ludo" ? "Ludo 3D" : "Snakes & Ladders 3D"} onExit={onExit} onRestart={again}>
      <div ref={mount} className="absolute inset-0" />
      <div className="absolute left-3 top-3 z-10 grid gap-1">
        {names.map((n, i) => (
          <div key={n + i} className={`flex items-center gap-2 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur ${turn === i ? "ring-2 ring-white" : ""}`}>
            <span className="h-3 w-3 rounded-full" style={{ background: colors[i] }} /> {n}
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="max-w-[62vw] rounded-full bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">{msg}</div>
        <button onClick={() => api.current?.roll()} disabled={!canRoll || turn !== 0} className="og-primary og-ico h-16 w-16 !rounded-2xl disabled:opacity-50" aria-label="Roll dice">
          <Dices className="h-8 w-8" />
        </button>
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You win!" : `${rows?.[0]?.name} wins`} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
