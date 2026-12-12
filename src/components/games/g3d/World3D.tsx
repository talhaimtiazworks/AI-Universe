"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { getModel } from "@/lib/models";
import { useGame, Banner, Chip, GameShell, HoldBtn, Joystick, Results, colorOf, type GameProps, type ResultRow } from "../kit";
import { rand } from "../logic";
import { attachLook, botMesh, mountWorld, neon, textSprite } from "./core";

type Mode = "minecraft" | "parkour" | "space" | "racing";
const TITLES: Record<Mode, string> = { minecraft: "Minecraft 3D", parkour: "Parkour Runner 3D", space: "Space Explorer 3D", racing: "Racing 3D" };
const VOX = [
  { name: "Grass", c: 0x4ade80 },
  { name: "Dirt", c: 0x92400e },
  { name: "Stone", c: 0x64748b },
  { name: "Wood", c: 0xa16207 },
  { name: "Leaves", c: 0x15803d },
  { name: "Neon", c: 0xe879f9 },
  { name: "Glass", c: 0xa5f3fc },
];

export default function World3D({ userName, onExit, mode: modeIn, mates = ["nextra", "elina", "bermuda"] }: GameProps & { mode: string }) {
  const gameApi = useGame();
  const mode = (["minecraft", "parkour", "space", "racing"].includes(modeIn) ? modeIn : "minecraft") as Mode;
  const mount = useRef<HTMLDivElement>(null);
  const inp = useRef({ mx: 0, my: 0, jump: false, fire: false, brk: false, place: false, yaw: 0, pitch: -0.2 });
  const [hud, setHud] = useState("");
  const [banner, setBanner] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [round, setRound] = useState(0);
  const [sel, setSel] = useState(3);
  const [inv, setInv] = useState<number[]>([20, 20, 20, 10, 10, 15, 15]);
  const selRef = useRef(sel);
  selRef.current = sel;
  const invRef = useRef(inv);
  invRef.current = inv;
  const buildReq = useRef<string | null>(null);
  const [buildOpen, setBuildOpen] = useState(false);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const bg = mode === "space" ? 0x02010a : mode === "minecraft" ? 0x7dd3fc : 0x07040f;
    const W = mountWorld(el, { bg, fog: mode === "space" ? [60, 260] : mode === "minecraft" ? [30, 90] : [40, 200], grid: mode === "racing" || mode === "parkour" });
    const { scene, camera } = W;
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      keys.add(e.key.toLowerCase());
      if (e.key === " ") e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    const ip = inp.current;
    let over = false;
    let t = 0;
    let hudT = 0;
    const cleanups: Array<() => void> = [];
    const done = (r: ResultRow[], title: string) => {
      if (over) return;
      over = true;
      setBanner(title);
      setTimeout(() => {
        setBanner("");
        setRows(r);
      }, 1300);
    };
    const racers = [mates[0] ?? "nextra", mates[1] ?? "jarvis", mates[2] ?? "solora"].map((id) => ({ id, name: getModel(id)?.name ?? id, color: colorOf(id) }));

    /* ======================= MINECRAFT ======================= */
    if (mode === "minecraft") {
      const S = 36;
      const vox = new Map<string, number>();
      const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
      for (let x = 0; x < S; x++)
        for (let z = 0; z < S; z++) {
          const h = Math.round(3 + 1.6 * Math.sin(x / 5) + 1.3 * Math.cos(z / 6) + Math.sin((x + z) / 3) * 0.6);
          for (let y = 0; y <= h; y++) vox.set(key(x, y, z), y === h ? 0 : y > h - 2 ? 1 : 2);
          if (Math.random() < 0.025 && x > 2 && z > 2 && x < S - 3 && z < S - 3) {
            for (let k = 1; k <= 4; k++) vox.set(key(x, h + k, z), 3);
            for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 3; dy <= 5; dy++) if (Math.abs(dx) + Math.abs(dz) + (dy - 3) < 4 && !vox.has(key(x + dx, h + dy, z + dz))) vox.set(key(x + dx, h + dy, z + dz), 4);
          }
        }
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const meshes = VOX.map((v, i) => {
        const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: v.c, roughness: 0.85, transparent: i === 6, opacity: i === 6 ? 0.55 : 1, emissive: i === 5 ? v.c : 0x000000, emissiveIntensity: i === 5 ? 0.6 : 0 }), S * S * 12);
        scene.add(m);
        return m;
      });
      let idx: string[][] = VOX.map(() => []);
      const mtx = new THREE.Matrix4();
      const rebuild = () => {
        idx = VOX.map(() => []);
        const counts = VOX.map(() => 0);
        for (const [k, tpe] of vox) {
          const [x, y, z] = k.split(",").map(Number);
          mtx.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
          meshes[tpe].setMatrixAt(counts[tpe], mtx);
          idx[tpe][counts[tpe]] = k;
          counts[tpe]++;
        }
        meshes.forEach((m, i) => {
          m.count = counts[i];
          m.instanceMatrix.needsUpdate = true;
          m.computeBoundingSphere();
        });
      };
      rebuild();
      const solid = (x: number, y: number, z: number) => vox.has(key(Math.floor(x), Math.floor(y), Math.floor(z)));
      const top = (x: number, z: number) => {
        for (let y = 20; y >= 0; y--) if (solid(x, y, z)) return y + 1;
        return 0;
      };
      const p = new THREE.Vector3(S / 2, top(S / 2, S / 2) + 0.1, S / 2);
      let vy = 0;
      const buddy = botMesh(colorOf("jarvis"), getModel("jarvis")?.name ?? "Jarvis", { scale: 0.7 });
      buddy.position.set(S / 2 + 2, top(S / 2 + 2, S / 2), S / 2);
      scene.add(buddy);
      let buddyCd = 2;
      let gathered = 0;
      let say = "Jarvis: I'll chop trees for us!";
      scene.add(camera);
      const ray = new THREE.Raycaster();
      ray.far = 7;
      const act = (place: boolean) => {
        ray.setFromCamera(new THREE.Vector2(0, 0), camera);
        const h = ray.intersectObjects(meshes, false)[0];
        if (!h || h.instanceId === undefined) return;
        const tpe = meshes.findIndex((mm) => mm === (h.object as unknown));
        const k = idx[tpe]?.[h.instanceId];
        if (!k) return;
        const [x, y, z] = k.split(",").map(Number);
        if (!place) {
          vox.delete(k);
          setInv((iv) => iv.map((v, i) => (i === tpe ? v + 1 : v)));
        } else {
          const n = h.face?.normal ?? new THREE.Vector3(0, 1, 0);
          const nx = x + Math.round(n.x);
          const ny = y + Math.round(n.y);
          const nz = z + Math.round(n.z);
          const s = selRef.current;
          if (invRef.current[s] <= 0) return;
          if (Math.floor(p.x) === nx && Math.floor(p.z) === nz && (ny === Math.floor(p.y) || ny === Math.floor(p.y + 1))) return;
          vox.set(key(nx, ny, nz), s);
          setInv((iv) => iv.map((v, i) => (i === s ? v - 1 : v)));
        }
        rebuild();
      };
      const md = (e: MouseEvent) => {
        if (document.pointerLockElement === W.renderer.domElement) act(e.button === 2);
      };
      const cm = (e: Event) => e.preventDefault();
      window.addEventListener("mousedown", md);
      W.renderer.domElement.addEventListener("contextmenu", cm);
      cleanups.push(() => window.removeEventListener("mousedown", md), () => W.renderer.domElement.removeEventListener("contextmenu", cm));
      cleanups.push(attachLook(W.renderer.domElement, (dx, dy) => {
        ip.yaw -= dx;
        ip.pitch = Math.max(-1.4, Math.min(1.4, ip.pitch - dy));
      }));
      const build = (kind: string) => {
        const fx = -Math.sin(ip.yaw);
        const fz = -Math.cos(ip.yaw);
        const alongX = Math.abs(fx) > Math.abs(fz);
        const dirX = alongX ? Math.sign(fx) : 0;
        const dirZ = alongX ? 0 : Math.sign(fz);
        const cx = Math.floor(p.x + fx * 4.5);
        const cz = Math.floor(p.z + fz * 4.5);
        const gy = Math.floor(top(cx + 0.5, cz + 0.5));
        const out: Array<[number, number, number, number]> = [];
        const add = (x: number, y: number, z: number, tpe: number) => out.push([x, y, z, tpe]);
        if (kind === "house") {
          for (let dx = -2; dx <= 2; dx++)
            for (let dz = -2; dz <= 2; dz++) {
              add(cx + dx, gy, cz + dz, 1);
              const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
              if (edge)
                for (let h = 1; h <= 3; h++) {
                  const door = h <= 2 && (alongX ? dx === -dirX * 2 && dz === 0 : dz === -dirZ * 2 && dx === 0);
                  const win = h === 2 && !door && ((Math.abs(dx) === 2 && dz === 0) || (Math.abs(dz) === 2 && dx === 0));
                  if (!door) add(cx + dx, gy + h, cz + dz, win ? 6 : 3);
                }
              add(cx + dx, gy + 4, cz + dz, edge ? 2 : 4);
            }
          for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) add(cx + dx, gy + 5, cz + dz, 4);
        } else if (kind === "tower") {
          for (let h = 0; h <= 7; h++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (h === 7 || Math.abs(dx) === 1 || Math.abs(dz) === 1) add(cx + dx, gy + h, cz + dz, h === 7 ? 5 : 2);
        } else if (kind === "wall") {
          for (let i = -3; i <= 3; i++) for (let h = 0; h <= 2; h++) add(cx + (alongX ? 0 : i), gy + h, cz + (alongX ? i : 0), 2);
        } else if (kind === "bridge") {
          const y = Math.floor(p.y) - 1;
          for (let i = 1; i <= 9; i++) for (let w = -1; w <= 1; w++) add(Math.floor(p.x) + dirX * i + (alongX ? 0 : w), y, Math.floor(p.z) + dirZ * i + (alongX ? w : 0), 3);
        } else if (kind === "pyramid") {
          for (let h = 0; h <= 3; h++) for (let dx = -3 + h; dx <= 3 - h; dx++) for (let dz = -3 + h; dz <= 3 - h; dz++) add(cx + dx, gy + h, cz + dz, h === 3 ? 5 : 2);
        }
        const px = Math.floor(p.x);
        const pz = Math.floor(p.z);
        const py = Math.floor(p.y);
        const used = VOX.map(() => 0);
        let placed = 0;
        for (const [x, y, z, tpe] of out) {
          if (x < 0 || z < 0 || x >= S || z >= S || y < 0 || y > 24) continue;
          if (x === px && z === pz && (y === py || y === py + 1)) continue;
          const k = key(x, y, z);
          if (vox.has(k)) continue;
          vox.set(k, tpe);
          used[tpe]++;
          placed++;
        }
        if (!placed) {
          say = "Jarvis: No room to build there — turn around and try again.";
          return;
        }
        rebuild();
        setInv((iv) => iv.map((v, i) => Math.max(0, v - used[i])));
        say = `Jarvis: We built a ${kind} together — ${placed} blocks!`;
        gameApi.log(`${userName || "The user"} built a ${kind} (${placed} blocks) in Minecraft 3D with Jarvis helping`);
      };
      let prevB = false;
      let prevP = false;
      W.loop((dt) => {
        t += dt;
        const fx = -Math.sin(ip.yaw);
        const fz = -Math.cos(ip.yaw);
        const mx = ip.mx + ((keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0));
        const mz = -ip.my + ((keys.has("w") ? 1 : 0) - (keys.has("s") ? 1 : 0));
        const sp = 4.5 * dt;
        const dx = (fx * mz - fz * mx) * sp;
        const dz = (fz * mz + fx * mx) * sp;
        const blocked = (x: number, z: number) => [0.1, 1.0, 1.6].some((h) => solid(x + 0.3, p.y + h, z + 0.3) || solid(x - 0.3, p.y + h, z - 0.3) || solid(x + 0.3, p.y + h, z - 0.3) || solid(x - 0.3, p.y + h, z + 0.3));
        if (!blocked(p.x + dx, p.z)) p.x = Math.max(0.4, Math.min(S - 0.4, p.x + dx));
        if (!blocked(p.x, p.z + dz)) p.z = Math.max(0.4, Math.min(S - 0.4, p.z + dz));
        vy -= 22 * dt;
        const ny = p.y + vy * dt;
        if (vy < 0 && (solid(p.x, ny, p.z) || ny < 0)) {
          p.y = Math.floor(ny) + 1;
          vy = 0;
          if (ip.jump || keys.has(" ")) vy = 7.2;
        } else if (vy > 0 && solid(p.x, ny + 1.8, p.z)) vy = 0;
        else p.y = ny;
        camera.position.set(p.x, p.y + 1.6, p.z);
        camera.rotation.set(ip.pitch, ip.yaw, 0, "YXZ");
        if (buildReq.current) {
          const kind = buildReq.current;
          buildReq.current = null;
          build(kind);
        }
        if (ip.brk && !prevB) act(false);
        if (ip.place && !prevP) act(true);
        prevB = ip.brk;
        prevP = ip.place;
        // AI buddy gathers wood and follows
        buddyCd -= dt;
        let goal = new THREE.Vector3(p.x + 2, 0, p.z + 2);
        let near: string | null = null;
        let bd = 1e9;
        for (const [k, tpe] of vox) {
          if (tpe !== 3) continue;
          const [x, , z] = k.split(",").map(Number);
          const d = Math.hypot(x - buddy.position.x, z - buddy.position.z);
          if (d < bd && d < 14) {
            bd = d;
            near = k;
          }
        }
        if (near && p.distanceTo(buddy.position) < 18) {
          const [x, , z] = near.split(",").map(Number);
          goal = new THREE.Vector3(x + 0.5, 0, z + 1.5);
          if (bd < 1.8 && buddyCd <= 0) {
            vox.delete(near);
            gathered++;
            setInv((iv) => iv.map((v, i) => (i === 3 ? v + 1 : v)));
            rebuild();
            buddyCd = 1.2;
            say = gathered % 5 === 0 ? `Jarvis: ${gathered} wood gathered for you!` : say;
            if (gathered % 5 === 0) gameApi.log(`Jarvis (AI buddy) chopped ${gathered} wood for ${userName || "the user"} in the voxel world`);
          }
        }
        const gd = Math.hypot(goal.x - buddy.position.x, goal.z - buddy.position.z);
        if (gd > 0.5) {
          buddy.position.x += ((goal.x - buddy.position.x) / gd) * Math.min(gd, 3 * dt);
          buddy.position.z += ((goal.z - buddy.position.z) / gd) * Math.min(gd, 3 * dt);
          buddy.lookAt(goal.x, buddy.position.y, goal.z);
        }
        buddy.position.y += (top(buddy.position.x, buddy.position.z) - buddy.position.y) * Math.min(1, dt * 8);
        hudT -= dt;
        if (hudT <= 0) {
          hudT = 0.3;
          setHud(`${say} · Wood gathered by AI: ${gathered}`);
        }
      });
    }

    /* ======================= PARKOUR ======================= */
    if (mode === "parkour") {
      const GOAL = 600;
      const plats: Array<{ z0: number; z1: number; y: number }> = [];
      let z = 10;
      let y = 0;
      while (z > -GOAL - 40) {
        const len = rand(7, 15);
        plats.push({ z0: z, z1: z - len, y });
        const m = new THREE.Mesh(new THREE.BoxGeometry(8, 1, len), neon(plats.length % 2 ? 0x312e81 : 0x4c1d95, 0.25));
        m.position.set(0, y - 0.5, z - len / 2);
        scene.add(m);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x22d3ee }));
        edge.position.copy(m.position);
        scene.add(edge);
        z -= len + rand(1.8, 3.6);
        y = Math.max(-1, Math.min(4, y + rand(-1, 1.4)));
      }
      const flag = textSprite("FINISH", "#facc15", 1.2);
      flag.position.set(0, 4, -GOAL);
      scene.add(flag);
      const groundAt = (zz: number) => plats.find((pl) => zz <= pl.z0 && zz >= pl.z1);
      interface R {
        id: string;
        name: string;
        g: THREE.Group;
        x: number;
        y: number;
        z: number;
        vy: number;
        lane: number;
        speed: number;
        fin: number;
        user?: boolean;
        falls: number;
      }
      const all: R[] = [{ id: "user", name: userName || "You", color: "#ffffff" }, ...racers].map((r, i) => {
        const g = botMesh((r as { color: string }).color ?? "#fff", r.name, { scale: 0.8 });
        scene.add(g);
        return { id: r.id, name: r.name, g, x: [-3, -1, 1, 3][i], y: 0, z: 8, vy: 0, lane: [-3, -1, 1, 3][i], speed: i === 0 ? 11 : rand(10.2, 11.4), fin: 0, user: i === 0, falls: 0 };
      });
      const me = all[0];
      let laneCd = 0;
      setBanner("RUN!");
      setTimeout(() => setBanner(""), 1000);
      W.loop((dt) => {
        t += dt;
        laneCd -= dt;
        const steer = ip.mx + ((keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0));
        if (laneCd <= 0 && Math.abs(steer) > 0.4) {
          me.lane = Math.max(-3, Math.min(3, me.lane + Math.sign(steer) * 2));
          laneCd = 0.22;
        }
        for (const r of all) {
          if (r.fin) continue;
          r.z -= r.speed * dt;
          r.x += (r.lane - r.x) * Math.min(1, dt * 10);
          const gnd = groundAt(r.z);
          const ahead = groundAt(r.z - 1.4);
          if (!r.user && gnd && !ahead && r.y <= gnd.y + 0.01 && Math.random() < 0.95) r.vy = 7;
          if (r.user && (ip.jump || keys.has(" ")) && gnd && r.y <= gnd.y + 0.01) r.vy = 7.4;
          r.vy -= 20 * dt;
          let ny = r.y + r.vy * dt;
          if (gnd && ny <= gnd.y && r.y >= gnd.y - 0.3) {
            ny = gnd.y;
            r.vy = 0;
          }
          r.y = ny;
          if (r.y < -9) {
            const back = plats.find((pl) => pl.z1 > r.z + 6) ?? plats[0];
            r.z = back.z1 + 1;
            r.y = back.y + 1;
            r.vy = 0;
            r.falls++;
          }
          if (-r.z >= GOAL) r.fin = t;
          r.g.position.set(r.x, r.y, r.z);
          r.g.rotation.y = Math.PI;
          r.g.rotation.x = Math.sin(t * 14) * 0.08;
        }
        camera.position.set(me.x * 0.6, me.y + 4, me.z + 8);
        camera.lookAt(me.x * 0.6, me.y + 1, me.z - 8);
        if (me.fin || all.every((r) => r.fin)) {
          const sorted = [...all].sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : a.z - b.z));
          done(sorted.map((r) => ({ name: r.name, color: r.user ? "#fff" : colorOf(r.id), isUser: r.user, value: r.fin ? `${r.fin.toFixed(1)}s · ${r.falls} falls` : `${Math.round(-r.z)}m` })), "FINISH!");
        }
        hudT -= dt;
        if (hudT <= 0) {
          hudT = 0.2;
          const place = [...all].sort((a, b) => a.z - b.z).findIndex((r) => r.user) + 1;
          setHud(`${Math.round(Math.max(0, -me.z))} / ${GOAL}m · P${place}/${all.length} · falls ${me.falls}`);
        }
      });
    }

    /* ======================= SPACE ======================= */
    if (mode === "space") {
      const starsGeo = new THREE.BufferGeometry();
      const pts: number[] = [];
      for (let i = 0; i < 1500; i++) pts.push(rand(-200, 200), rand(-120, 120), rand(-400, 50));
      starsGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const starField = new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6 }));
      scene.add(starField);
      const mkShip = (col: string, name: string) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.6, 12), neon(col, 0.4));
        body.rotation.x = -Math.PI / 2;
        g.add(body);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.9), neon(col, 0.25));
        wing.position.z = 0.5;
        g.add(wing);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 10), neon(0x22d3ee, 2));
        flame.rotation.x = Math.PI / 2;
        flame.position.z = 1.8;
        g.add(flame);
        const tag = textSprite(name, col, 0.45);
        tag.position.y = 1.4;
        g.add(tag);
        scene.add(g);
        return g;
      };
      const ship = mkShip("#ffffff", userName || "You");
      const wings = racers.slice(0, 2).map((r) => ({ ...r, g: mkShip(r.color, r.name), cd: rand(0.3, 1), score: 0 }));
      const roids: Array<{ m: THREE.Mesh; r: number }> = [];
      const gems: THREE.Mesh[] = [];
      const shots: Array<{ m: THREE.Mesh; v: THREE.Vector3; life: number; who: number }> = [];
      let hp = 100;
      let score = 0;
      let dist = 0;
      let cd = 0;
      const pos = new THREE.Vector3(0, 0, 0);
      const roidMat = new THREE.MeshStandardMaterial({ color: 0x6b5b95, roughness: 0.9, flatShading: true });
      W.loop((dt) => {
        t += dt;
        const spd = 30 + t * 0.15;
        dist += spd * dt;
        pos.z -= spd * dt;
        const mx = ip.mx + ((keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0));
        const my = ip.my + ((keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0));
        pos.x = Math.max(-14, Math.min(14, pos.x + mx * 14 * dt));
        pos.y = Math.max(-8, Math.min(8, pos.y - my * 12 * dt));
        ship.position.copy(pos);
        ship.rotation.z = -mx * 0.4;
        wings.forEach((w, i) => {
          w.g.position.lerp(new THREE.Vector3(pos.x + (i ? 5 : -5), pos.y + 1.2, pos.z + 3), Math.min(1, dt * 3));
          w.cd -= dt;
          const tgt = roids.find((r) => r.m.position.z < w.g.position.z - 5 && r.m.position.z > w.g.position.z - 70 && Math.abs(r.m.position.x - w.g.position.x) < 8);
          if (tgt && w.cd <= 0) {
            w.cd = rand(0.35, 0.7);
            const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 6), neon(w.color, 2));
            m.rotation.x = Math.PI / 2;
            m.position.copy(w.g.position);
            scene.add(m);
            shots.push({ m, v: tgt.m.position.clone().sub(w.g.position).normalize().multiplyScalar(140), life: 1, who: i + 1 });
          }
        });
        if (Math.random() < dt * (2.2 + t * 0.02)) {
          const r = rand(1, 3.2);
          const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), roidMat);
          m.position.set(rand(-16, 16), rand(-9, 9), pos.z - 200);
          scene.add(m);
          roids.push({ m, r });
        }
        if (Math.random() < dt * 0.9) {
          const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), neon(0xfacc15, 1.2));
          g.position.set(rand(-13, 13), rand(-7, 7), pos.z - 200);
          scene.add(g);
          gems.push(g);
        }
        cd -= dt;
        if ((ip.fire || keys.has(" ") || keys.has("f")) && cd <= 0) {
          cd = 0.16;
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 6), neon(0xff2bd6, 2));
          m.rotation.x = Math.PI / 2;
          m.position.copy(pos);
          scene.add(m);
          shots.push({ m, v: new THREE.Vector3(0, 0, -160), life: 1.2, who: 0 });
        }
        for (const s of shots) {
          s.m.position.addScaledVector(s.v, dt);
          s.life -= dt;
          for (const r of roids) {
            if (r.m.visible && s.life > 0 && s.m.position.distanceTo(r.m.position) < r.r + 0.4) {
              r.m.visible = false;
              s.life = 0;
              if (s.who === 0) score += 5;
              else wings[s.who - 1].score += 5;
            }
          }
        }
        for (const s of shots.filter((x) => x.life <= 0)) scene.remove(s.m);
        shots.splice(0, shots.length, ...shots.filter((x) => x.life > 0));
        for (const r of roids) {
          r.m.rotation.x += dt;
          r.m.rotation.y += dt * 0.7;
          if (r.m.visible && r.m.position.distanceTo(pos) < r.r + 0.9) {
            r.m.visible = false;
            hp -= 20;
          }
        }
        for (const g of gems) {
          g.rotation.y += dt * 3;
          if (g.visible && g.position.distanceTo(pos) < 1.8) {
            g.visible = false;
            score += 10;
          }
        }
        const cut = pos.z + 20;
        for (const r of roids.filter((x) => x.m.position.z > cut || !x.m.visible)) scene.remove(r.m);
        roids.splice(0, roids.length, ...roids.filter((x) => x.m.position.z <= cut && x.m.visible));
        for (const g of gems.filter((x) => x.position.z > cut || !x.visible)) scene.remove(g);
        gems.splice(0, gems.length, ...gems.filter((x) => x.position.z <= cut && x.visible));
        starField.position.z = pos.z;
        camera.position.set(pos.x * 0.7, pos.y * 0.7 + 3, pos.z + 11);
        camera.lookAt(pos.x * 0.7, pos.y * 0.7, pos.z - 20);
        if (hp <= 0 || dist >= 3000) {
          done(
            [{ name: userName || "You", color: "#fff", isUser: true, value: `${score} pts` }, ...wings.map((w) => ({ name: w.name, color: w.color, value: `${w.score} pts` }))].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
            hp <= 0 ? "SHIP DESTROYED" : "MISSION COMPLETE",
          );
        }
        hudT -= dt;
        if (hudT <= 0) {
          hudT = 0.2;
          setHud(`HP ${Math.max(0, hp)} · Score ${score} · ${Math.round(dist)} / 3000 km`);
        }
      });
    }

    /* ======================= RACING ======================= */
    if (mode === "racing") {
      const R0 = 54;
      const R1 = 68;
      const track = new THREE.Mesh(new THREE.RingGeometry(R0, R1, 160), new THREE.MeshStandardMaterial({ color: 0x1c1530, roughness: 0.8, side: THREE.DoubleSide }));
      track.rotation.x = -Math.PI / 2;
      track.position.y = 0.02;
      scene.add(track);
      for (const r of [R0, R1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 6, 200), neon(r === R0 ? 0xa855f7 : 0x22d3ee, 1.2));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.2;
        scene.add(ring);
      }
      const line = new THREE.Mesh(new THREE.PlaneGeometry(R1 - R0, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      line.rotation.x = -Math.PI / 2;
      line.position.set((R0 + R1) / 2, 0.05, 0);
      scene.add(line);
      const mkCar = (col: string, name: string) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 3.6), neon(col, 0.35));
        body.position.y = 0.6;
        g.add(body);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.6), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.1, metalness: 0.5 }));
        cab.position.set(0, 1.1, 0.1);
        g.add(cab);
        for (const [x, z] of [[-0.95, 1.2], [0.95, 1.2], [-0.95, -1.2], [0.95, -1.2]]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0x0b0614 }));
          w.rotation.z = Math.PI / 2;
          w.position.set(x, 0.38, z);
          g.add(w);
        }
        const tag = textSprite(name, col, 0.55);
        tag.position.y = 2.2;
        g.add(tag);
        scene.add(g);
        return g;
      };
      const LAPS = 3;
      const ais = [...racers, { id: "sparco", name: getModel("sparco")?.name ?? "Sparco", color: colorOf("sparco") }, { id: "flash", name: getModel("flash")?.name ?? "Flash", color: colorOf("flash") }].map((r, i) => ({
        ...r,
        g: mkCar(r.color, r.name),
        rad: R0 + 2 + (i % 5) * 2.4,
        ang: -0.04 * (i + 1),
        spd: rand(21, 25.5),
        prog: 0,
        fin: 0,
      }));
      const me = { g: mkCar("#ffffff", userName || "You"), x: R0 + 7, z: 3, head: Math.PI, spd: 0, prog: 0, lastAng: 0, fin: 0 };
      me.lastAng = Math.atan2(-me.z, me.x);
      setBanner("3");
      [2, 1].forEach((n, i) => setTimeout(() => setBanner(String(n)), (i + 1) * 900));
      setTimeout(() => setBanner("GO!"), 2700);
      setTimeout(() => setBanner(""), 3400);
      W.loop((dt) => {
        t += dt;
        const go = t > 2.7 && !over;
        const thr = Math.max(-ip.my, 0) + (keys.has("w") || keys.has("arrowup") ? 1 : 0) || (ip.mx || ip.my ? 0 : 0.0);
        const brake = (ip.my > 0.4 ? 1 : 0) + (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
        const steer = ip.mx + ((keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0));
        if (go) {
          me.spd += ((thr || (ip.fire ? 1 : 0)) * 16 - brake * 22 - me.spd * 0.25) * dt;
          me.spd = Math.max(-6, Math.min(30, me.spd));
          me.head -= steer * dt * (1.2 + me.spd * 0.02) * Math.sign(me.spd || 1);
          me.x += Math.sin(me.head) * me.spd * dt;
          me.z += Math.cos(me.head) * me.spd * dt;
          const r = Math.hypot(me.x, me.z);
          if (r < R0 || r > R1) me.spd *= 1 - 2.5 * dt;
          const a = Math.atan2(-me.z, me.x);
          let da = a - me.lastAng;
          if (da > Math.PI) da -= Math.PI * 2;
          if (da < -Math.PI) da += Math.PI * 2;
          me.prog += da;
          me.lastAng = a;
          if (!me.fin && me.prog >= LAPS * Math.PI * 2) me.fin = t - 2.7;
          for (const c of ais) {
            if (c.fin) continue;
            const v = c.spd + Math.sin(t * 0.7 + c.rad) * 1.5;
            c.ang += (v / c.rad) * dt;
            c.prog = c.ang;
            if (c.prog >= LAPS * Math.PI * 2) c.fin = t - 2.7;
          }
        }
        me.g.position.set(me.x, 0, me.z);
        me.g.rotation.y = me.head;
        for (const c of ais) {
          c.g.position.set(Math.cos(c.ang) * c.rad, 0, -Math.sin(c.ang) * c.rad);
          c.g.rotation.y = c.ang + Math.PI;
        }
        const back = new THREE.Vector3(-Math.sin(me.head) * 9, 4.5, -Math.cos(me.head) * 9);
        camera.position.lerp(new THREE.Vector3(me.x, 0, me.z).add(back), Math.min(1, dt * 5));
        camera.lookAt(me.x + Math.sin(me.head) * 6, 1, me.z + Math.cos(me.head) * 6);
        if (me.fin && !over) {
          const list = [{ name: userName || "You", color: "#fff", isUser: true, fin: me.fin, prog: me.prog }, ...ais.map((c) => ({ name: c.name, color: c.color, isUser: false, fin: c.fin, prog: c.prog }))];
          list.sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.prog - a.prog));
          done(list.map((x) => ({ name: x.name, color: x.color, isUser: x.isUser, value: x.fin ? `${x.fin.toFixed(2)}s` : `lap ${Math.min(LAPS, Math.floor(x.prog / (Math.PI * 2)) + 1)}` })), "CHECKERED FLAG");
        }
        hudT -= dt;
        if (hudT <= 0) {
          hudT = 0.2;
          const place = [me.prog, ...ais.map((c) => c.prog)].sort((a, b) => b - a).indexOf(me.prog) + 1;
          setHud(`Lap ${Math.min(LAPS, Math.max(1, Math.floor(me.prog / (Math.PI * 2)) + 1))}/${LAPS} · ${Math.round(me.spd * 7)} km/h · P${place}/${ais.length + 1}`);
        }
      });
    }

    return () => {
      cleanups.forEach((f) => f());
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      W.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setRows(null);
    setRound((r) => r + 1);
  };
  return (
    <GameShell title={TITLES[mode]} onExit={onExit} onRestart={again}>
      <div ref={mount} className="absolute inset-0" />
      {mode === "minecraft" && <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/80" />}
      {mode === "minecraft" && buildOpen && (
        <div className="absolute bottom-44 right-4 z-20 grid w-56 gap-1.5 rounded-2xl border border-white/15 bg-black/75 p-2 sm:bottom-24">
          <div className="px-1 text-xs font-bold text-white">Build with Jarvis · in front of you</div>
          {(
            [
              ["house", "House (door + windows)"],
              ["tower", "Tower (neon top)"],
              ["wall", "Stone wall"],
              ["bridge", "Bridge forward"],
              ["pyramid", "Pyramid"],
            ] as Array<[string, string]>
          ).map(([k, l]) => (
            <button
              key={k}
              onClick={() => {
                buildReq.current = k;
                setBuildOpen(false);
              }}
              className="rounded-xl bg-white/10 px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/20"
            >
              {l}
            </button>
          ))}
        </div>
      )}
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{hud}</div>
      <Banner text={banner} />
      {mode === "minecraft" && (
        <div className="absolute bottom-28 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-2xl bg-black/45 p-1.5 backdrop-blur sm:bottom-4">
          {VOX.map((v, i) => (
            <button key={v.name} onClick={() => setSel(i)} className={`relative h-10 w-10 rounded-lg border-2 ${sel === i ? "border-white" : "border-transparent"}`} style={{ background: `#${v.c.toString(16).padStart(6, "0")}` }} title={v.name}>
              <span className="absolute -bottom-1 -right-1 rounded bg-black/80 px-1 text-[9px] font-bold text-white">{inv[i]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="absolute bottom-4 left-4 z-10">
        <Joystick
          onMove={(x, y) => {
            inp.current.mx = x;
            inp.current.my = y;
          }}
        />
      </div>
      <div className="absolute bottom-4 right-4 z-10 flex items-end gap-2">
        {mode === "minecraft" && (
          <>
            <HoldBtn label="Build" onHold={(d) => d && setBuildOpen((o) => !o)} className="!bg-emerald-600/70" />
            <HoldBtn label="Break" onHold={(d) => (inp.current.brk = d)} />
            <HoldBtn label="Place" onHold={(d) => (inp.current.place = d)} />
          </>
        )}
        {(mode === "space" || mode === "racing") && <HoldBtn big label={mode === "racing" ? "GAS" : "FIRE"} onHold={(d) => (inp.current.fire = d)} className="!h-20 !w-20" />}
        {(mode === "minecraft" || mode === "parkour") && <HoldBtn big label="Jump" onHold={(d) => (inp.current.jump = d)} />}
      </div>
      {mode === "racing" && (
        <div className="absolute right-4 top-14 z-10 hidden md:block">
          <Chip>W / ↑ gas · S brake · A/D steer</Chip>
        </div>
      )}
      <Results open={!!rows} title={TITLES[mode]} rows={rows ?? []} onAgain={again} onExit={onExit} />
    </GameShell>
  );
}
