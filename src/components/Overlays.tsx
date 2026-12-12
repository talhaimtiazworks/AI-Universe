"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, CheckSquare, Copy, Forward, Loader2, Maximize, Pin, Reply, ScanLine, Star, Trash2, Volume2, X } from "lucide-react";
import { ModelAvatar } from "./Avatars";
import { displaySrc, setToken } from "@/lib/client";
import { getModel } from "@/lib/models";
import type { AppUser, ChatMessage, GestureAction } from "@/lib/types";

/* ---------------- toast ---------------- */
export function Toast({ text }: { text: string }) {
  return (
    <AnimatePresence>
      {text && (
        <motion.div
          key={text}
          initial={{ opacity: 0, y: 24, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.9 }}
          className="og-panel pointer-events-none fixed bottom-28 left-1/2 z-[70] -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-2xl"
        >
          {text}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- long-press context menu ---------------- */
export function ContextMenu({
  m,
  starred,
  pinned,
  onAction,
  onClose,
}: {
  m: ChatMessage | null;
  starred: boolean;
  pinned: boolean;
  onAction: (a: GestureAction) => void;
  onClose: () => void;
}) {
  const items: Array<[GestureAction, string, React.ReactNode]> = [
    ["reply", "Reply", <Reply key="r" className="h-4 w-4" />],
    ["copy", "Copy text", <Copy key="c" className="h-4 w-4" />],
    ["favorite", starred ? "Remove from favorites" : "Add to favorites", <Star key="s" className={`h-4 w-4 ${starred ? "fill-amber-300 text-amber-300" : ""}`} />],
    ["pin", pinned ? "Unpin" : "Pin message", <Pin key="p" className="h-4 w-4" />],
    ["forward", "Forward", <Forward key="f" className="h-4 w-4" />],
    ["speak", "Read aloud", <Volume2 key="v" className="h-4 w-4" />],
    ["fullscreen", "Open full screen", <Maximize key="m" className="h-4 w-4" />],
    ["select", "Select", <CheckSquare key="x" className="h-4 w-4" />],
    ["delete", "Delete", <Trash2 key="d" className="h-4 w-4 text-rose-400" />],
  ];
  return (
    <AnimatePresence>
      {m && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ y: 60, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="og-card relative w-full max-w-sm p-2"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-2 pb-2 pt-1">
              {m.role === "assistant" ? <ModelAvatar id={m.modelId} size={26} /> : null}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold">{m.role === "assistant" ? getModel(m.modelId)?.name : "Your message"}</div>
                <div className="line-clamp-1 text-[11px] text-[var(--faint)]">{m.content || "(media)"}</div>
              </div>
            </div>
            <div className="grid grid-cols-1 py-1">
              {items.map(([a, label, icon], i) => (
                <motion.button
                  key={a}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.025 }}
                  onClick={() => {
                    onAction(a);
                    onClose();
                  }}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-[var(--hover)] ${a === "delete" ? "text-rose-400" : ""}`}
                >
                  <span className="og-ico h-5 w-5">{icon}</span>
                  {label}
                </motion.button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- full-screen viewer ---------------- */
export function Lightbox({ data, onClose }: { data: { images?: string[]; video?: string; text?: string; title?: string } | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {data && (
        <motion.div className="fixed inset-0 z-[65] flex flex-col bg-black/90 backdrop-blur" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="flex items-center gap-3 p-3 text-white">
            <span className="flex-1 truncate text-sm font-semibold">{data.title ?? "Oggling AI"}</span>
            <button className="og-ico h-10 w-10 rounded-full bg-white/10" onClick={onClose} aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <motion.div initial={{ scale: 0.92 }} animate={{ scale: 1 }} className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4" onClick={onClose}>
            {data.video ? (
              <video src={data.video} controls autoPlay className="max-h-full max-w-full rounded-2xl" onClick={(e) => e.stopPropagation()} />
            ) : data.images?.length ? (
              <div className="grid max-h-full gap-3 overflow-auto" onClick={(e) => e.stopPropagation()}>
                {data.images.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={displaySrc(src)} alt="" className="max-h-[80dvh] max-w-full rounded-2xl object-contain" />
                ))}
              </div>
            ) : (
              <div className="og-card max-h-full max-w-2xl overflow-auto whitespace-pre-wrap p-6 text-[17px] leading-relaxed text-[var(--text)]" onClick={(e) => e.stopPropagation()}>
                {data.text}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- particle background ---------------- */
export function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let raf = 0;
    const parts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.4, vx: (Math.random() - 0.5) * 0.0004, vy: (Math.random() - 0.5) * 0.0004 }));
    const resize = () => {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    const tick = () => {
      const css = getComputedStyle(document.documentElement);
      const a1 = css.getPropertyValue("--a1").trim() || "#a855f7";
      const a3 = css.getPropertyValue("--a3").trim() || "#22d3ee";
      ctx.clearRect(0, 0, c.width, c.height);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = i % 2 ? a1 : a3;
        ctx.beginPath();
        ctx.arc(p.x * c.width, p.y * c.height, p.r, 0, 7);
        ctx.fill();
        for (let j = i + 1; j < parts.length; j++) {
          const q = parts[j];
          const dx = (p.x - q.x) * c.width;
          const dy = (p.y - q.y) * c.height;
          const d = dx * dx + dy * dy;
          if (d < 9000) {
            ctx.globalAlpha = 0.12 * (1 - d / 9000);
            ctx.strokeStyle = a1;
            ctx.beginPath();
            ctx.moveTo(p.x * c.width, p.y * c.height);
            ctx.lineTo(q.x * c.width, q.y * c.height);
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />;
}

/* ---------------- QR scanner (device transfer) ---------------- */
interface BarcodeDetectorLike {
  detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>>;
}

export function QrScanner({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (u: AppUser, s: Record<string, unknown>) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");

  const claim = async (raw: string) => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/transfer", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: raw }) });
    const j = (await r.json().catch(() => ({}))) as { user?: AppUser; settings?: Record<string, unknown>; error?: string; token?: string };
    setBusy(false);
    if (j.user) {
      setToken(j.token);
      localStorage.setItem("og_remember", "1");
      onDone(j.user, j.settings ?? {});
    } else setErr(j.error ?? "Couldn't transfer — try a new code.");
  };

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike };
        const detector = W.BarcodeDetector ? new W.BarcodeDetector({ formats: ["qr_code"] }) : null;
        const jsQR = detector ? null : (await import("jsqr")).default;
        const scan = async () => {
          if (stopped || !video.current) return;
          const v = video.current;
          if (v.readyState >= 2) {
            let text = "";
            if (detector) {
              const res = await detector.detect(v).catch(() => []);
              text = res[0]?.rawValue ?? "";
            } else if (jsQR && ctx) {
              canvas.width = v.videoWidth;
              canvas.height = v.videoHeight;
              ctx.drawImage(v, 0, 0);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              text = jsQR(img.data, img.width, img.height)?.data ?? "";
            }
            if (text && /transfer=|^[a-f0-9]{20,}$/i.test(text)) {
              stopped = true;
              void claim(text);
              return;
            }
          }
          raf = requestAnimationFrame(() => void scan());
        };
        void scan();
      } catch {
        setErr("Camera unavailable — paste the code or link below instead.");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur" onClick={onClose} />
          <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }} className="og-card relative w-full max-w-sm p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="og-ico h-9 w-9 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                <ScanLine className="h-5 w-5" />
              </span>
              <h3 className="flex-1 font-semibold">Scan transfer QR</h3>
              <button className="og-btn og-ico h-9 w-9" onClick={onClose} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-black">
              <video ref={video} muted playsInline className="h-full w-full object-cover" />
              <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-[var(--a3)] shadow-[0_0_30px_var(--a1)]" />
              <motion.div className="pointer-events-none absolute inset-x-8 h-0.5 bg-[var(--a3)] shadow-[0_0_12px_var(--a3)]" animate={{ top: ["12%", "86%", "12%"] }} transition={{ duration: 2.4, repeat: Infinity }} />
              {busy && (
                <div className="og-ico absolute inset-0 bg-black/60 text-white">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              )}
              {!busy && !video.current?.srcObject && (
                <div className="og-ico absolute inset-0 text-white/40">
                  <Camera className="h-10 w-10" />
                </div>
              )}
            </div>
            <p className="mt-3 text-xs text-[var(--muted)]">On your old device: Settings → Profile → Move to another device.</p>
            <div className="mt-2 flex gap-2">
              <input className="og-input h-10 flex-1 px-3 text-sm" placeholder="…or paste the code / link" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="og-primary h-10 px-4 text-sm" disabled={!code.trim() || busy} onClick={() => claim(code.trim())}>
                Go
              </button>
            </div>
            {err && <p className="mt-2 text-sm text-rose-400">{err}</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
