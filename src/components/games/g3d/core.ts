import * as THREE from "three";

export interface World3 {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  el: HTMLElement;
  loop: (fn: (dt: number, t: number) => void) => void;
  dispose: () => void;
  size: () => { w: number; h: number };
}

export function mountWorld(el: HTMLElement, o: { bg?: number; fog?: [number, number]; grid?: boolean; fov?: number; gridColor?: number } = {}): World3 {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = false;
  el.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(o.bg ?? 0x07040f);
  if (o.fog) scene.fog = new THREE.Fog(o.bg ?? 0x07040f, o.fog[0], o.fog[1]);
  const camera = new THREE.PerspectiveCamera(o.fov ?? 70, 1, 0.1, 600);
  scene.add(new THREE.HemisphereLight(0xc4b5fd, 0x1e1033, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(20, 40, 15);
  scene.add(sun);
  if (o.grid !== false) {
    const grid = new THREE.GridHelper(400, 200, o.gridColor ?? 0xa855f7, 0x2a1550);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    grid.position.y = 0.01;
    scene.add(grid);
  }
  const fit = () => {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(el);
  const clock = new THREE.Clock();
  let frameFn: ((dt: number, t: number) => void) | null = null;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());
    frameFn?.(dt, clock.elapsedTime);
    renderer.render(scene, camera);
  });
  return {
    renderer,
    scene,
    camera,
    el,
    size: () => ({ w: el.clientWidth, h: el.clientHeight }),
    loop: (fn) => {
      frameFn = fn;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
          (x as THREE.MeshStandardMaterial).map?.dispose();
          x.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export const neon = (color: THREE.ColorRepresentation, glow = 0.35, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.45, metalness: 0.2, ...extra });

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d") as CanvasRenderingContext2D;
  draw(c, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function textSprite(text: string, color = "#ffffff", height = 0.5, bg = "rgba(10,4,24,0.7)"): THREE.Sprite {
  const fs = 48;
  const pad = 18;
  const tmp = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  tmp.font = `800 ${fs}px Inter, system-ui, sans-serif`;
  const tw = Math.ceil(tmp.measureText(text).width) + pad * 2;
  const th = fs + pad;
  const tex = canvasTexture(tw, th, (c) => {
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(0, 0, tw, th, th / 2);
    c.fill();
    c.font = `800 ${fs}px Inter, system-ui, sans-serif`;
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, tw / 2, th / 2 + 2);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set((height * tw) / th, height, 1);
  sp.renderOrder = 10;
  return sp;
}

/** glossy robot in the Oggling style: capsule body, round head, glowing visor, name tag */
export function botMesh(color: string, name: string, opts: { zombie?: boolean; scale?: number; tag?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.75, 6, 14), neon(opts.zombie ? 0x4d7c0f : color, opts.zombie ? 0.15 : 0.22));
  body.position.y = 0.85;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), new THREE.MeshStandardMaterial({ color: opts.zombie ? 0x65a30d : 0xf1f0ff, roughness: 0.25, metalness: 0.1 }));
  head.position.y = 1.72;
  g.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x07060c, roughness: 0.2 }));
  visor.position.set(0, 1.74, 0.3);
  g.add(visor);
  const eyeMat = neon(opts.zombie ? 0xef4444 : color, 2);
  for (const x of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eye.position.set(x, 1.75, 0.37);
    g.add(eye);
  }
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.6), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.6, roughness: 0.3 }));
  gun.position.set(0.35, 1.0, 0.35);
  if (!opts.zombie) g.add(gun);
  if (opts.tag !== false) {
    const tag = textSprite(name, color, 0.32);
    tag.position.y = 2.35;
    g.add(tag);
  }
  const barBg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true, opacity: 0.6 }));
  barBg.position.y = 2.12;
  barBg.renderOrder = 9;
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false }));
  bar.position.z = 0.001;
  bar.renderOrder = 10;
  barBg.add(bar);
  barBg.name = "hp";
  g.add(barBg);
  g.userData.bar = bar;
  g.userData.barBg = barBg;
  g.scale.setScalar(opts.scale ?? 1);
  return g;
}

export function setHp(g: THREE.Group, frac: number, cam: THREE.Camera) {
  const bar = g.userData.bar as THREE.Mesh | undefined;
  const bg = g.userData.barBg as THREE.Mesh | undefined;
  if (!bar || !bg) return;
  const f = Math.max(0.001, Math.min(1, frac));
  bar.scale.x = f;
  bar.position.x = -(1 - f) * 0.45;
  (bar.material as THREE.MeshBasicMaterial).color.set(f > 0.5 ? 0x34d399 : f > 0.25 ? 0xfacc15 : 0xfb7185);
  bg.quaternion.copy(cam.quaternion);
  if (g.parent) {
    const pq = new THREE.Quaternion();
    g.getWorldQuaternion(pq);
    bg.quaternion.premultiply(pq.invert());
  }
}

/** mouse (pointer-lock) / touch-drag look controls */
export function attachLook(el: HTMLElement, onLook: (dx: number, dy: number) => void, onTap?: (x: number, y: number, locked: boolean) => void, usePointerLock = true): () => void {
  const fine = window.matchMedia("(pointer: fine)").matches;
  let last: { x: number; y: number; id: number } | null = null;
  let moved = 0;
  const down = (e: PointerEvent) => {
    last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    moved = 0;
    if (fine && usePointerLock && document.pointerLockElement !== el) el.requestPointerLock?.();
  };
  const move = (e: PointerEvent) => {
    if (document.pointerLockElement === el) {
      onLook(e.movementX * 0.0025, e.movementY * 0.0025);
      return;
    }
    if (!last || e.pointerId !== last.id) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    moved += Math.abs(dx) + Math.abs(dy);
    last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    onLook(dx * 0.006, dy * 0.006);
  };
  const up = (e: PointerEvent) => {
    if (onTap && (document.pointerLockElement === el || moved < 8)) {
      const r = el.getBoundingClientRect();
      onTap(e.clientX - r.left, e.clientY - r.top, document.pointerLockElement === el);
    }
    last = null;
  };
  el.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  return () => {
    el.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (document.pointerLockElement === el) document.exitPointerLock?.();
  };
}

export function tracer(scene: THREE.Scene, a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation): { line: THREE.Line; life: number } {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
  scene.add(line);
  return { line, life: 0.12 };
}

export function fadeTracers(scene: THREE.Scene, list: Array<{ line: THREE.Line; life: number }>, dt: number) {
  for (const t of list) {
    t.life -= dt;
    (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.life / 0.12);
    if (t.life <= 0) {
      scene.remove(t.line);
      t.line.geometry.dispose();
      (t.line.material as THREE.Material).dispose();
    }
  }
  return list.filter((t) => t.life > 0);
}

export interface Box2 {
  x: number;
  z: number;
  hw: number;
  hd: number;
}
/** circle-vs-AABB collision resolve on XZ */
export function collide(p: THREE.Vector3, r: number, boxes: Box2[], bound: number) {
  p.x = Math.max(-bound + r, Math.min(bound - r, p.x));
  p.z = Math.max(-bound + r, Math.min(bound - r, p.z));
  for (const b of boxes) {
    const cx = Math.max(b.x - b.hw, Math.min(p.x, b.x + b.hw));
    const cz = Math.max(b.z - b.hd, Math.min(p.z, b.z + b.hd));
    const dx = p.x - cx;
    const dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-4) {
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      } else {
        const ox = b.hw - Math.abs(p.x - b.x);
        const oz = b.hd - Math.abs(p.z - b.z);
        if (ox < oz) p.x = b.x + Math.sign(p.x - b.x || 1) * (b.hw + r);
        else p.z = b.z + Math.sign(p.z - b.z || 1) * (b.hd + r);
      }
    }
  }
}

export const COLOR_OF = (hex: string) => new THREE.Color(hex);
