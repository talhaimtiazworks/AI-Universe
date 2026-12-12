"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Crown, Users, X } from "lucide-react";
import { getModel } from "@/lib/models";
import { ModelAvatar } from "../../Avatars";
import { Banner, GameShell, HoldBtn, Joystick, Results, colorOf, useGame, type GameProps, type ResultRow } from "../kit";
import { rand } from "../logic";
import { attachLook, botMesh, collide, fadeTracers, mountWorld, neon, setHp, tracer, type Box2 } from "./core";

type Mode = "freefire" | "shooting" | "lasertag" | "zombie" | "boss";
const MODES: Mode[] = ["freefire", "shooting", "lasertag", "zombie", "boss"];
const B = 40;
const CELL = 2;
const N = (B * 2) / CELL;
const TITLES: Record<Mode, string> = { freefire: "Free Fire 3D", shooting: "Shooting Arena 3D", lasertag: "Laser Tag 3D", zombie: "Zombie Survival 3D", boss: "Boss Battle 3D" };
const DEFAULT_SQUAD = ["nextra", "jarvis", "sonnet", "solora", "sparco", "elina"];
const RINGS = [6, 10, 14, 18];
const RADII = [3.2, 5.4, 7.6, 9.8];

type Kind = "user" | "ai" | "bot" | "zombie" | "boss";
interface Ent {
  id: string;
  name: string;
  team: 0 | 1;
  kind: Kind;
  g: THREE.Group | null;
  pos: THREE.Vector3;
  hp: number;
  max: number;
  cd: number;
  alive: boolean;
  respawn: number;
  kills: number;
  strafe: number;
  follow: boolean;
  seenT: number;
  seen: boolean;
  target: Ent | null;
  isUser?: boolean;
}
interface SquadRow {
  id: string;
  name: string;
  follow: boolean;
  alive: boolean;
  kills: number;
}
interface Hud {
  hp: number;
  squadAlive: number;
  squadTotal: number;
  enemies: number;
  kills: number;
  score: string;
  info: string;
  feed: string[];
  boss: number;
}

/** formation slot around the leader (behind & to the sides) */
function slotOffset(k: number, yaw: number): [number, number] {
  let ring = 0;
  let idx = k;
  while (ring < RINGS.length - 1 && idx >= RINGS[ring]) {
    idx -= RINGS[ring];
    ring++;
  }
  const cap = RINGS[ring];
  const lap = Math.floor(idx / cap);
  const i = idx % cap;
  const a = yaw + (cap > 1 ? (i / (cap - 1) - 0.5) * Math.PI * 1.5 : 0);
  const r = RADII[ring] + lap * 2.2;
  return [Math.sin(a) * r, Math.cos(a) * r];
}

export default function Shooter3D({ userName, onExit, mode: modeIn, mates }: GameProps & { mode: string }) {
  const mode = (MODES.includes(modeIn as Mode) ? modeIn : "freefire") as Mode;
  const gameApi = useGame();
  const mount = useRef<HTMLDivElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const inp = useRef({ mx: 0, my: 0, fire: false, jump: false, yaw: 0, pitch: 0, mouse: false });
  const ents = useRef<Ent[]>([]);
  const feed = useRef<string[]>([]);
  const squadIds = useRef((mates && mates.length ? mates : DEFAULT_SQUAD).filter((id) => getModel(id)).slice(0, 39));
  const [hud, setHud] = useState<Hud>({ hp: 100, squadAlive: 0, squadTotal: 0, enemies: 0, kills: 0, score: "", info: "", feed: [], boss: -1 });
  const [banner, setBanner] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);
  const [squad, setSquad] = useState<SquadRow[]>([]);
  const [panel, setPanel] = useState(false);
  const leaderName = userName || "You";

  const pushFeed = (s: string) => {
    feed.current.unshift(s);
    feed.current.length = Math.min(feed.current.length, 4);
  };
  const refreshSquad = () => setSquad(ents.current.filter((e) => e.kind === "ai").map((e) => ({ id: e.id, name: e.name, follow: e.follow, alive: e.alive, kills: e.kills })));
  const setFollow = (id: string, follow: boolean) => {
    const list = ents.current.filter((e) => e.kind === "ai" && (id === "all" || e.id === id));
    list.forEach((e) => {
      e.follow = follow;
      e.seenT = 0;
    });
    if (id === "all") {
      pushFeed(follow ? "Squad: following you, leader!" : "Squad: unfollowing — free hunt!");
      gameApi.log(`${leaderName} (the leader) ordered the whole squad to ${follow ? "FOLLOW them" : "UNFOLLOW and hunt freely"}`);
    } else if (list[0]) {
      pushFeed(`${list[0].name}: ${follow ? "Following you, leader!" : "Unfollowing — I'll hunt on my own!"}`);
    }
    refreshSquad();
  };
  const followRef = useRef(setFollow);
  followRef.current = setFollow;

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const W = mountWorld(el, { fog: [18, 95], bg: mode === "zombie" ? 0x040a05 : 0x07040f, gridColor: mode === "lasertag" ? 0xe021ff : mode === "zombie" ? 0x65a30d : mode === "boss" ? 0xef4444 : 0xa855f7 });
    const { scene, camera } = W;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(B * 2, B * 2), new THREE.MeshStandardMaterial({ color: mode === "zombie" ? 0x0b130b : 0x0d0820, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    /* ---------------- arena ---------------- */
    const boxes: Box2[] = [];
    const solids: THREE.Mesh[] = [];
    const wallMat = neon(mode === "lasertag" ? 0x2a0a3a : 0x1e1238, 0.15);
    const edgeMat = new THREE.LineBasicMaterial({ color: mode === "lasertag" ? 0x00e5ff : 0x22d3ee });
    const addBox = (x: number, z: number, w: number, d: number, h: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      scene.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat);
      e.position.copy(m.position);
      scene.add(e);
      solids.push(m);
      boxes.push({ x, z, hw: w / 2, hd: d / 2 });
    };
    addBox(0, -B, B * 2, 1, 4);
    addBox(0, B, B * 2, 1, 4);
    addBox(-B, 0, 1, B * 2, 4);
    addBox(B, 0, 1, B * 2, 4);
    for (let i = 0; i < 24; i++) {
      const x = rand(-B + 6, B - 6);
      const z = rand(-B + 10, B - 10);
      if (Math.abs(z - 30) < 8 && Math.abs(x) < 12) continue;
      addBox(x, z, rand(2, 6), rand(2, 6), rand(1.6, 4));
    }

    /* ---------------- flow-field navigation (fast for big squads) ---------------- */
    const NC = N * N;
    const blocked = new Uint8Array(NC);
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        const x = -B + c * CELL + CELL / 2;
        const z = -B + r * CELL + CELL / 2;
        blocked[r * N + c] = boxes.some((b) => Math.abs(x - b.x) < b.hw + 0.7 && Math.abs(z - b.z) < b.hd + 0.7) ? 1 : 0;
      }
    const cellOf = (p: THREE.Vector3) => Math.max(0, Math.min(N - 1, Math.floor((p.z + B) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor((p.x + B) / CELL)));
    const centerOf = (k: number) => new THREE.Vector3(-B + (k % N) * CELL + CELL / 2, 0, -B + Math.floor(k / N) * CELL + CELL / 2);
    const toSquad = new Int16Array(NC);
    const toEnemy = new Int16Array(NC);
    const queue = new Int32Array(NC);
    const field = (out: Int16Array, sources: Ent[]) => {
      out.fill(-1);
      let head = 0;
      let tail = 0;
      for (const s of sources) {
        const k = cellOf(s.pos);
        if (out[k] === -1) {
          out[k] = 0;
          queue[tail++] = k;
        }
      }
      while (head < tail) {
        const k = queue[head++];
        const r = Math.floor(k / N);
        const c = k % N;
        const d = out[k] + 1;
        const nb = [r > 0 ? k - N : -1, r < N - 1 ? k + N : -1, c > 0 ? k - 1 : -1, c < N - 1 ? k + 1 : -1];
        for (const n of nb) {
          if (n >= 0 && out[n] === -1 && !blocked[n]) {
            out[n] = d;
            queue[tail++] = n;
          }
        }
      }
    };
    const descend = (e: Ent, f: Int16Array, fallback: THREE.Vector3) => {
      const k = cellOf(e.pos);
      const r = Math.floor(k / N);
      const c = k % N;
      let best = f[k];
      let bk = -1;
      for (const n of [r > 0 ? k - N : -1, r < N - 1 ? k + N : -1, c > 0 ? k - 1 : -1, c < N - 1 ? k + 1 : -1]) {
        if (n < 0) continue;
        const v = f[n];
        if (v >= 0 && (best < 0 || v < best)) {
          best = v;
          bk = n;
        }
      }
      return bk < 0 ? fallback.clone() : centerOf(bk);
    };

    /* ---------------- entities ---------------- */
    const list: Ent[] = [];
    ents.current = list;
    feed.current = [];
    const mk = (o: { id: string; name: string; team: 0 | 1; kind: Kind; g: THREE.Group | null; pos: THREE.Vector3; hp: number; isUser?: boolean }): Ent => ({
      ...o,
      max: o.hp,
      cd: rand(0.4, 1.2),
      alive: true,
      respawn: 0,
      kills: 0,
      strafe: rand(0, 6),
      follow: true,
      seenT: rand(0, 0.25),
      seen: false,
      target: null,
    });
    const user = mk({ id: "user", name: leaderName, team: 0, kind: "user", g: null, pos: new THREE.Vector3(0, 0, 30), hp: 100, isUser: true });
    list.push(user);
    squadIds.current.forEach((id, i) => {
      const name = getModel(id)?.name ?? id;
      const g = botMesh(colorOf(id), name, { scale: 0.92 });
      const [ox, oz] = slotOffset(i, 0);
      g.position.set(ox, 0, 30 + oz);
      collide(g.position, 0.6, boxes, B - 1);
      scene.add(g);
      list.push(mk({ id, name, team: 0, kind: "ai", g, pos: g.position, hp: 110 }));
    });
    let botSeq = 0;
    let wave = 0;
    const edgeSpawn = () =>
      mode === "zombie"
        ? (() => {
            const side = Math.floor(Math.random() * 4);
            return new THREE.Vector3(side < 2 ? rand(-36, 36) : side === 2 ? -36 : 36, 0, side === 0 ? -36 : side === 1 ? 36 : rand(-36, 20));
          })()
        : new THREE.Vector3(rand(-34, 34), 0, rand(-36, -22));
    const spawnBot = (kind: "bot" | "zombie" | "boss", at?: THREE.Vector3) => {
      botSeq++;
      const name = kind === "boss" ? "MEGA BOT" : kind === "zombie" ? "Zombie" : `Bot-${String(botSeq).padStart(2, "0")}`;
      const g = botMesh(kind === "boss" ? "#ef4444" : kind === "zombie" ? "#65a30d" : "#94a3b8", name, { zombie: kind === "zombie", tag: kind !== "zombie", scale: kind === "boss" ? 3 : 1 });
      const pos = at?.clone() ?? edgeSpawn();
      collide(pos, kind === "boss" ? 1.8 : 0.6, boxes, B - 1);
      g.position.copy(pos);
      scene.add(g);
      const hp = kind === "boss" ? 2600 + squadIds.current.length * 260 : kind === "zombie" ? 60 + wave * 6 : 100;
      const e = mk({ id: `${kind}${botSeq}`, name, team: 1, kind, g, pos: g.position, hp });
      list.push(e);
      return e;
    };
    const SQ = squadIds.current.length;
    let boss: Ent | null = null;
    if (mode === "freefire") for (let i = 0; i < Math.min(48, Math.max(6, Math.round(4 + SQ * 1.3))); i++) spawnBot("bot");
    if (mode === "shooting") for (let i = 0; i < Math.max(4, SQ); i++) spawnBot("bot");
    if (mode === "lasertag") for (let i = 0; i < SQ + 2; i++) spawnBot("bot");
    if (mode === "boss") {
      boss = spawnBot("boss", new THREE.Vector3(0, 0, -28));
      for (let i = 0; i < 3 + Math.floor(SQ / 2); i++) spawnBot("bot");
    }
    const targets: THREE.Mesh[] = [];
    if (mode === "shooting") {
      for (let i = 0; i < 8; i++) {
        const tg = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.16, 10, 24), neon(0xfacc15, 1));
        tg.position.set(rand(-30, 30), rand(1.5, 4), rand(-30, 20));
        scene.add(tg);
        targets.push(tg);
      }
    }
    let zone: THREE.Mesh | null = null;
    if (mode === "freefire") {
      zone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      zone.position.y = 7;
      scene.add(zone);
    }
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.7), new THREE.MeshStandardMaterial({ color: 0x312e81, metalness: 0.7, roughness: 0.25, emissive: 0x6d28d9, emissiveIntensity: 0.4 }));
    gun.position.set(0.28, -0.26, -0.55);
    camera.add(gun);
    scene.add(camera);
    refreshSquad();

    let tracers: Array<{ line: THREE.Line; life: number }> = [];
    const ray = new THREE.Raycaster();
    let t = 0;
    let vy = 0;
    let jumpY = 0;
    const score: [number, number] = [0, 0];
    let waveDelay = 2;
    let over = false;
    let hudT = 0;
    let squadT = 0;
    let fieldT = 0;
    let slamCd = 3;
    let minionT = 18;
    inp.current.yaw = 0;
    inp.current.pitch = 0;
    setBanner(mode === "zombie" ? "SURVIVE" : mode === "lasertag" ? "TAG 25 TO WIN" : mode === "shooting" ? "120 SECONDS" : mode === "boss" ? "DEFEAT THE MEGA BOT" : "SQUAD UP");
    setTimeout(() => setBanner(""), 1700);
    gameApi.log(`${leaderName} led a squad of ${SQ} AIs (${squadIds.current.slice(0, 8).map((id) => getModel(id)?.name).join(", ")}${SQ > 8 ? "…" : ""}) into ${TITLES[mode]} against enemy bots`);

    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.add(k);
      if (e.key === " ") e.preventDefault();
      if (k === "g") followRef.current("all", list.some((x) => x.kind === "ai" && !x.follow));
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    const md = () => {
      if (document.pointerLockElement === W.renderer.domElement) inp.current.mouse = true;
    };
    const mu = () => (inp.current.mouse = false);
    window.addEventListener("mousedown", md);
    window.addEventListener("mouseup", mu);
    const detachLook = attachLook(W.renderer.domElement, (dx, dy) => {
      inp.current.yaw -= dx;
      inp.current.pitch = Math.max(-1.2, Math.min(1.2, inp.current.pitch - dy));
    });

    const eye = (e: Ent) => (e.isUser ? camera.position.clone() : e.pos.clone().setY(e.kind === "boss" ? 4.5 : 1.6));
    const los = (a: THREE.Vector3, b: THREE.Vector3) => {
      const dir = b.clone().sub(a);
      const dist = dir.length();
      ray.set(a, dir.normalize());
      ray.far = dist;
      return ray.intersectObjects(solids, false).length === 0;
    };
    const verb = (v: Ent) => (mode === "lasertag" ? "tagged" : v.kind === "zombie" ? "destroyed" : "knocked out");
    const damage = (v: Ent, by: Ent | null, amt: number, cause = "the zone") => {
      if (!v.alive || over) return;
      if (by && by.team === v.team) return; // no friendly fire — ever
      if (mode === "lasertag") {
        v.alive = false;
        v.respawn = 3;
        if (by) {
          by.kills++;
          score[by.team]++;
        }
      } else {
        v.hp -= amt;
        if (v.hp > 0) return;
        v.hp = 0;
        v.alive = false;
        if (by) by.kills++;
        if (v.kind === "zombie") score[0] += 10;
        if (mode === "shooting" && by?.team === 0) score[0] += 25;
        if (mode === "shooting" && v.kind !== "user") v.respawn = 6;
        if (mode === "boss" && v.kind === "ai") v.respawn = 8;
      }
      if (v.g) v.g.rotation.x = -Math.PI / 2.2;
      const txt = by ? `${by.name} ${verb(v)} ${v.kind === "zombie" ? "a zombie" : v.name}` : `${v.name} was taken out by ${cause}`;
      pushFeed(txt);
      const important = v.kind === "boss" || v.kind === "user" || v.kind === "ai" || by?.isUser || (by?.kind === "ai" && by.kills % (mode === "lasertag" ? 6 : 3) === 0);
      if (important && !(mode === "lasertag" && v.kind === "ai")) gameApi.log(txt + (by?.kind === "ai" && by.kills >= 3 ? ` (${by.kills} so far)` : ""));
      if (v.kind === "boss") gameApi.log(`The MEGA BOT was destroyed! Final blow by ${by?.name ?? "the squad"}`);
    };
    const respawn = (e: Ent) => {
      e.alive = true;
      e.hp = e.max;
      if (e.team === 0) e.pos.set(user.pos.x + rand(-3, 3), 0, user.pos.z + rand(2, 4));
      else e.pos.copy(edgeSpawn());
      collide(e.pos, 0.6, boxes, B - 1);
      if (e.g) e.g.rotation.x = 0;
      if (e.isUser) jumpY = 0;
    };
    const finish = (win: boolean, title: string) => {
      if (over) return;
      over = true;
      setBanner(win ? "VICTORY" : "DEFEAT");
      gameApi.log(win ? `VICTORY — ${title}` : `DEFEAT — ${title}`);
      const summary = mode === "shooting" ? `${score[0]} pts` : mode === "lasertag" ? `${score[0]}–${score[1]}` : mode === "zombie" ? `wave ${wave}/8` : `${list.filter((e) => e.team === 1 && !e.alive).length} bots down`;
      setTimeout(() => {
        setBanner("");
        setRows([
          ...list
            .filter((e) => e.kind === "user" || e.kind === "ai")
            .sort((a, b) => b.kills - a.kills)
            .map((e): ResultRow => ({ name: e.isUser ? `${e.name} ♛ leader` : e.name, id: e.kind === "ai" ? e.id : undefined, color: e.isUser ? "#ffffff" : colorOf(e.id), isUser: e.isUser, value: `${e.kills} ${mode === "lasertag" ? "tags" : "KO"}` })),
          { name: title, value: summary, color: "#facc15" },
        ]);
      }, 1400);
    };

    W.loop((dt) => {
      t += dt;
      const ip = inp.current;
      /* ---------- leader (you) ---------- */
      if (user.alive && !over) {
        const fx = -Math.sin(ip.yaw);
        const fz = -Math.cos(ip.yaw);
        const kx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
        const kz = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
        const mx = ip.mx + kx;
        const mz = -ip.my + kz;
        const sp = (keys.has("shift") ? 10 : 7) * dt;
        user.pos.x += (fx * mz - fz * mx) * sp;
        user.pos.z += (fz * mz + fx * mx) * sp;
        collide(user.pos, 0.6, boxes, B - 1);
        if ((ip.jump || keys.has(" ")) && jumpY <= 0) vy = 6.5;
      }
      vy -= 18 * dt;
      jumpY = Math.max(0, jumpY + vy * dt);
      if (jumpY <= 0) vy = Math.max(0, vy);
      camera.position.set(user.pos.x, 1.6 + jumpY, user.pos.z);
      camera.rotation.set(ip.pitch, ip.yaw, 0, "YXZ");
      user.cd -= dt;
      if ((ip.fire || ip.mouse || keys.has("f")) && user.alive && user.cd <= 0 && !over) {
        user.cd = mode === "lasertag" ? 0.25 : 0.13;
        ray.setFromCamera(new THREE.Vector2(0, 0), camera);
        ray.far = 120;
        const enemyGroups = list.filter((e) => e.team === 1 && e.alive && e.g).map((e) => e.g as THREE.Group);
        const hit = ray.intersectObjects([...solids, ...enemyGroups, ...targets], true)[0];
        const from = camera.localToWorld(new THREE.Vector3(0.28, -0.22, -0.9));
        const to = hit ? hit.point : ray.ray.at(80, new THREE.Vector3());
        tracers.push(tracer(scene, from, to, mode === "lasertag" ? 0xff2bd6 : 0x67e8f9));
        gun.position.z = -0.45;
        if (hit) {
          const tg = targets.find((x) => x === hit.object);
          if (tg) {
            score[0] += 10;
            tg.position.set(rand(-30, 30), rand(1.5, 4), rand(-30, 20));
            pushFeed("Target hit +10");
          } else {
            // FIX: walk up to the enemy group; walls / scenery never resolve to an entity (no more self-hits & respawns)
            let o: THREE.Object3D | null = hit.object;
            while (o && !enemyGroups.includes(o as THREE.Group)) o = o.parent;
            const victim = o ? list.find((e) => e.team === 1 && e.g === o) : undefined;
            if (victim) damage(victim, user, 34);
          }
        }
      }
      gun.position.z += (-0.55 - gun.position.z) * Math.min(1, dt * 12);
      if (!user.alive && mode === "lasertag") {
        user.respawn -= dt;
        if (user.respawn <= 0) respawn(user);
      }

      /* ---------- waves / minions ---------- */
      if (mode === "zombie" && !over && !list.some((e) => e.kind === "zombie" && e.alive)) {
        waveDelay -= dt;
        if (waveDelay <= 0) {
          wave++;
          if (wave > 8) finish(true, "Survived all 8 waves!");
          else {
            for (const e of list) if (e.kind === "ai" && !e.alive) respawn(e);
            for (let i = 0; i < 4 + wave * 3 + Math.floor(SQ * 0.8); i++) spawnBot("zombie");
            setBanner(`WAVE ${wave}`);
            setTimeout(() => setBanner(""), 1200);
            gameApi.log(`Zombie wave ${wave} attacked the squad`);
          }
          waveDelay = 4;
        }
      }
      if (mode === "boss" && boss?.alive && !over) {
        minionT -= dt;
        if (minionT <= 0) {
          minionT = 18;
          const alive = list.filter((e) => e.kind === "bot" && e.alive).length;
          for (let i = 0; i < 2 + Math.floor(SQ / 4) && alive + i < 30; i++) spawnBot("bot", boss.pos.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-2, 3))));
          pushFeed("MEGA BOT called reinforcements!");
        }
      }

      /* ---------- zone ---------- */
      let zr = 999;
      if (zone) {
        zr = Math.max(7, 40 - t * 0.22);
        zone.scale.set(zr, 1, zr);
      }

      /* ---------- navigation fields ---------- */
      fieldT -= dt;
      if (fieldT <= 0) {
        fieldT = 0.35;
        field(toSquad, list.filter((e) => e.team === 0 && e.alive));
        field(toEnemy, list.filter((e) => e.team === 1 && e.alive));
      }

      /* ---------- AIs & bots ---------- */
      let followIdx = 0;
      for (const e of list) {
        if (e.kind === "user") continue;
        if (!e.alive) {
          if (e.respawn > 0) {
            e.respawn -= dt;
            if (e.respawn <= 0) respawn(e);
          } else if (e.kind === "zombie" && e.g && e.g.visible) {
            e.g.position.y -= dt * 0.8;
            if (e.g.position.y < -2) e.g.visible = false;
          }
          continue;
        }
        if (over) continue;
        e.cd -= dt;
        e.seenT -= dt;
        if (e.seenT <= 0 || (e.target && !e.target.alive)) {
          e.seenT = 0.25;
          let best: Ent | null = null;
          let bd = 1e9;
          for (const o of list) {
            if (o.team === e.team || !o.alive) continue;
            if (e.kind === "ai" && e.follow && o.pos.distanceTo(user.pos) > 18) continue; // followers fight near the leader
            const d = o.pos.distanceTo(e.pos) * (o.isUser && e.team === 1 ? 0.85 : 1);
            if (d < bd) {
              bd = d;
              best = o;
            }
          }
          e.target = best;
          e.seen = best ? best.pos.distanceTo(e.pos) < (e.kind === "boss" ? 40 : 28) && los(eye(e), eye(best)) : false;
        }
        const target = e.target && e.target.alive ? e.target : null;
        let goal: THREE.Vector3 | null = null;
        if (e.kind === "ai") {
          if (e.follow) {
            const [ox, oz] = slotOffset(followIdx++, ip.yaw);
            const slot = new THREE.Vector3(user.pos.x + ox, 0, user.pos.z + oz);
            if (!target || !e.seen || e.pos.distanceTo(user.pos) > 12) goal = e.pos.distanceTo(slot) > 6 ? descendToward(e, slot) : slot;
          } else if (target && (!e.seen || target.pos.distanceTo(e.pos) > 14)) goal = descend(e, toEnemy, target.pos);
        } else if (target && (e.kind === "zombie" || !e.seen || target.pos.distanceTo(e.pos) > (e.kind === "boss" ? 10 : 16))) {
          goal = descend(e, toSquad, target.pos);
        }
        if (goal) {
          const dir = goal.clone().sub(e.pos).setY(0);
          const d = dir.length();
          if (d > 0.35) {
            const sp = (e.kind === "zombie" ? 3 + wave * 0.15 : e.kind === "boss" ? 2.2 : e.kind === "ai" ? 7 : 4.6) * dt;
            e.pos.add(dir.normalize().multiplyScalar(Math.min(d, sp)));
          }
        } else if (e.seen && target) {
          e.strafe += dt;
          e.pos.add(new THREE.Vector3(Math.cos(e.strafe), 0, Math.sin(e.strafe * 0.7)).multiplyScalar(1.8 * dt));
        }
        collide(e.pos, e.kind === "boss" ? 1.8 : 0.6, boxes, B - 1);
        if (e.g) {
          const look = target ? target.pos : goal;
          if (look) e.g.lookAt(look.x, 0, look.z);
        }
        if (target && e.kind === "zombie") {
          if (target.pos.distanceTo(e.pos) < 1.5) damage(target, e, 16 * dt);
        } else if (target && e.kind === "boss") {
          if (e.cd <= 0) {
            e.cd = 1.5;
            const victims = list.filter((o) => o.team === 0 && o.alive && o.pos.distanceTo(e.pos) < 34).sort((a, b) => a.pos.distanceTo(e.pos) - b.pos.distanceTo(e.pos)).slice(0, 3);
            for (const v of victims) {
              tracers.push(tracer(scene, eye(e), eye(v).add(new THREE.Vector3(rand(-0.6, 0.6), -0.4, rand(-0.6, 0.6))), 0xef4444));
              if (Math.random() < 0.55) damage(v, e, rand(10, 16));
            }
          }
          slamCd -= dt;
          if (slamCd <= 0 && target.pos.distanceTo(e.pos) < 4.5) {
            slamCd = 3;
            pushFeed("MEGA BOT slams the ground!");
            for (const o of list) if (o.team === 0 && o.alive && o.pos.distanceTo(e.pos) < 4.8) damage(o, e, 25);
          }
        } else if (target && e.seen && e.cd <= 0) {
          e.cd = mode === "lasertag" ? rand(0.8, 1.4) : rand(0.35, 0.75);
          const dist = target.pos.distanceTo(e.pos);
          const p = Math.max(0.12, Math.min(0.62, 0.62 - dist * 0.014)) * (e.team === 0 ? 1.2 : 1);
          const hitIt = Math.random() < p;
          const aim = eye(target).add(new THREE.Vector3(hitIt ? 0 : rand(-1.2, 1.2), hitIt ? -0.3 : rand(-0.6, 0.8), hitIt ? 0 : rand(-1.2, 1.2)));
          tracers.push(tracer(scene, eye(e).add(new THREE.Vector3(0, -0.5, 0)), aim, e.team === 0 ? 0x67e8f9 : mode === "lasertag" ? 0x00e5ff : 0xfb7185));
          if (hitIt) damage(target, e, target.kind === "boss" ? rand(14, 22) : rand(7, 11));
        }
        if (e.g) setHp(e.g, e.hp / e.max, camera);
      }
      for (const tg of targets) tg.rotation.y += dt * 1.5;
      if (zone) for (const e of list) if (e.alive && Math.hypot(e.pos.x, e.pos.z) > zr) damage(e, null, 5 * dt);
      tracers = fadeTracers(scene, tracers, dt);

      /* ---------- win / lose ---------- */
      if (!over) {
        const enemies = list.filter((e) => e.team === 1 && e.alive).length;
        if (mode === "freefire") {
          if (!user.alive) finish(false, "The bot army took you down");
          else if (!enemies) finish(true, "Every bot destroyed!");
        } else if (mode === "lasertag") {
          if (score[0] >= 25) finish(true, `Your squad ${score[0]} – ${score[1]} bots`);
          else if (score[1] >= 25) finish(false, `Bots ${score[1]} – ${score[0]}`);
        } else if (mode === "zombie") {
          if (!user.alive) finish(false, "The horde got you");
        } else if (mode === "boss") {
          if (boss && !boss.alive) finish(true, "MEGA BOT destroyed!");
          else if (!user.alive) finish(false, "The MEGA BOT won this time");
        } else if (mode === "shooting") {
          if (!user.alive) {
            score[0] = Math.max(0, score[0] - 30);
            respawn(user);
            pushFeed("You respawned (−30)");
          }
          if (t > 120) finish(true, "Time up!");
        }
        hudT -= dt;
        if (hudT <= 0) {
          hudT = 0.15;
          const sq = list.filter((e) => e.kind === "ai");
          setHud({
            hp: Math.round(user.hp),
            squadAlive: sq.filter((e) => e.alive).length,
            squadTotal: sq.length,
            enemies,
            kills: user.kills,
            score: mode === "shooting" ? `${score[0]} pts` : mode === "lasertag" ? `${score[0]} – ${score[1]}` : mode === "zombie" ? `${score[0]} pts` : "",
            info: mode === "freefire" ? `Safe zone ${Math.round(zr)}m${Math.hypot(user.pos.x, user.pos.z) > zr ? " · OUTSIDE ZONE!" : ""}` : mode === "shooting" ? `${Math.max(0, Math.ceil(120 - t))}s left` : mode === "zombie" ? `Wave ${wave}/8` : mode === "boss" ? "Destroy the MEGA BOT" : "First to 25 tags",
            feed: [...feed.current],
            boss: boss ? Math.max(0, boss.hp / boss.max) : -1,
          });
        }
        squadT -= dt;
        if (squadT <= 0) {
          squadT = 0.7;
          refreshSquad();
        }
      }

      /* ---------- minimap ---------- */
      const mc = mini.current?.getContext("2d");
      if (mc && mini.current) {
        const S = mini.current.width;
        const k = S / (B * 2);
        mc.clearRect(0, 0, S, S);
        mc.fillStyle = "rgba(10,4,24,0.75)";
        mc.fillRect(0, 0, S, S);
        mc.fillStyle = "rgba(34,211,238,0.3)";
        for (const b of boxes) mc.fillRect((b.x - b.hw + B) * k, (b.z - b.hd + B) * k, b.hw * 2 * k, b.hd * 2 * k);
        if (zone) {
          mc.strokeStyle = "#38bdf8";
          mc.beginPath();
          mc.arc(B * k, B * k, zr * k, 0, 7);
          mc.stroke();
        }
        for (const e of list) {
          if (!e.alive) continue;
          mc.fillStyle = e.isUser ? "#ffffff" : e.kind === "ai" ? (e.follow ? "#22d3ee" : "#c084fc") : e.kind === "zombie" ? "#84cc16" : e.kind === "boss" ? "#ef4444" : "#f472b6";
          mc.beginPath();
          mc.arc((e.pos.x + B) * k, (e.pos.z + B) * k, e.isUser ? 3.5 : e.kind === "boss" ? 6 : 2.3, 0, 7);
          mc.fill();
        }
        mc.strokeStyle = "#fff";
        mc.beginPath();
        mc.moveTo((user.pos.x + B) * k, (user.pos.z + B) * k);
        mc.lineTo((user.pos.x + B) * k - Math.sin(ip.yaw) * 10, (user.pos.z + B) * k - Math.cos(ip.yaw) * 10);
        mc.stroke();
      }
    });

    /** followers far from their slot path around walls using the squad field in reverse */
    function descendToward(e: Ent, slot: THREE.Vector3) {
      const dir = slot.clone().sub(e.pos);
      const probe = e.pos.clone().add(dir.normalize().multiplyScalar(1.2));
      return blocked[cellOf(probe)] ? descend(e, toSquad, slot) : slot;
    }

    return () => {
      detachLook();
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("mousedown", md);
      window.removeEventListener("mouseup", mu);
      W.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setPanel(false);
    setRound((r) => r + 1);
  };
  const following = squad.filter((s) => s.follow).length;
  return (
    <GameShell title={TITLES[mode]} onExit={onExit} onRestart={again} right={<span className="hidden text-[11px] text-[var(--muted)] md:block">Leader: {leaderName} ♛ · enemies are bots</span>}>
      <div ref={mount} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-6 w-6 -translate-x-1/2 -translate-y-1/2">
        <div className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_#22d3ee]" />
        <div className="absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_#22d3ee]" />
        <div className="absolute left-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_6px_#22d3ee]" />
        <div className="absolute right-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_6px_#22d3ee]" />
      </div>
      <div className="pointer-events-none absolute left-3 top-3 z-10 grid max-w-[60vw] gap-1 text-xs font-bold text-white">
        <div className="flex items-center gap-2 rounded-full bg-black/45 px-3 py-1">
          <span className="text-emerald-300">HP {hud.hp}</span>
          <span className="h-2 w-20 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ width: `${hud.hp}%` }} />
          </span>
        </div>
        <div className="rounded-full bg-black/45 px-3 py-1">
          <span className="text-cyan-300">
            Squad {hud.squadAlive}/{hud.squadTotal}
          </span>{" "}
          · <span className="text-pink-300">{mode === "zombie" ? "Zombies" : "Bots"} {hud.enemies}</span> · KO {hud.kills}
          {hud.score && <> · {hud.score}</>}
        </div>
        <div className="rounded-full bg-black/45 px-3 py-1 text-amber-200">{hud.info}</div>
        {hud.boss >= 0 && (
          <div className="flex items-center gap-2 rounded-full bg-black/45 px-3 py-1">
            <span className="text-red-300">MEGA BOT</span>
            <span className="h-2 w-28 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full rounded-full bg-gradient-to-r from-red-500 to-amber-400" style={{ width: `${hud.boss * 100}%` }} />
            </span>
          </div>
        )}
        {hud.feed.map((f, i) => (
          <div key={i} className="w-fit max-w-full truncate rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-semibold text-white/85" style={{ opacity: 1 - i * 0.2 }}>
            {f}
          </div>
        ))}
      </div>
      <canvas ref={mini} width={120} height={120} className="pointer-events-none absolute right-3 top-3 z-10 rounded-2xl border border-white/15" />
      <button onClick={() => setPanel((o) => !o)} className="absolute right-3 top-[136px] z-20 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-bold text-white">
        <Crown className="h-3.5 w-3.5 text-amber-300" /> Squad {following}/{squad.length}
      </button>
      {panel && (
        <div className="absolute right-3 top-[172px] z-20 flex max-h-[52dvh] w-64 flex-col rounded-2xl border border-white/15 bg-[#0d0820]/95 p-2 text-white">
          <div className="mb-1.5 flex items-center gap-2 px-1">
            <Users className="h-4 w-4 text-cyan-300" />
            <span className="flex-1 text-xs font-bold">You lead {squad.length} AIs</span>
            <button onClick={() => setPanel(false)} aria-label="Close squad panel">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mb-1.5 grid grid-cols-2 gap-1">
            <button className="rounded-lg bg-cyan-500/25 py-1.5 text-[11px] font-bold" onClick={() => setFollow("all", true)}>
              All follow me
            </button>
            <button className="rounded-lg bg-fuchsia-500/25 py-1.5 text-[11px] font-bold" onClick={() => setFollow("all", false)}>
              All unfollow
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {squad.map((s) => (
              <div key={s.id} className={`flex items-center gap-2 rounded-xl bg-white/5 px-1.5 py-1 ${s.alive ? "" : "opacity-45"}`}>
                <ModelAvatar id={s.id} size={24} still />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-semibold">{s.name}</div>
                  <div className="text-[9px] text-white/60">
                    {s.alive ? "in action" : "down"} · {s.kills} KO
                  </div>
                </div>
                <button onClick={() => setFollow(s.id, !s.follow)} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.follow ? "bg-cyan-400 text-black" : "bg-fuchsia-500 text-white"}`}>
                  {s.follow ? "Following" : "Free"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <Banner text={banner} />
      <div className="absolute bottom-4 left-4 z-10">
        <Joystick
          onMove={(x, y) => {
            inp.current.mx = x;
            inp.current.my = y;
          }}
        />
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex items-end gap-2">
        <HoldBtn label="Jump" onHold={(d) => (inp.current.jump = d)} />
        <HoldBtn big label="FIRE" onHold={(d) => (inp.current.fire = d)} className="!h-20 !w-20" />
      </div>
      <p className="pointer-events-none absolute bottom-28 left-1/2 z-10 hidden -translate-x-1/2 rounded-full bg-black/40 px-3 py-1 text-[11px] text-white/80 md:block">Click to aim · WASD move · Space jump · Click / F fire · G squad follow/unfollow · Esc frees cursor</p>
      <Results open={!!rows} title={TITLES[mode]} subtitle={`Leader ${leaderName} ♛ with ${squad.length} AIs vs bots`} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
