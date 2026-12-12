"use client";

import { useId } from "react";
import { Film, Image as ImageIcon } from "lucide-react";
import { getModel, LOGO_AVATAR, type AvatarSpec } from "@/lib/models";

function Eyes({ spec, cx1, cx2, cy, s, glow }: { spec: AvatarSpec; cx1: number; cx2: number; cy: number; s: number; glow: string }) {
  const c = spec.eye;
  const one = (cx: number, k: string) => {
    switch (spec.eyes) {
      case "pill":
        return <rect key={k} x={cx - s * 0.5} y={cy - s * 1.15} width={s} height={s * 2.3} rx={s * 0.5} fill={c} />;
      case "arc":
        return <path key={k} d={`M${cx - s} ${cy + s * 0.35} Q${cx} ${cy - s * 1.1} ${cx + s} ${cy + s * 0.35}`} fill="none" stroke={c} strokeWidth={s * 0.55} strokeLinecap="round" />;
      case "rect":
        return <rect key={k} x={cx - s * 0.8} y={cy - s * 0.8} width={s * 1.6} height={s * 1.6} rx={s * 0.45} fill={c} />;
      case "oval":
        return <ellipse key={k} cx={cx} cy={cy} rx={s * 0.72} ry={s * 1.25} fill={c} />;
      default:
        return <circle key={k} cx={cx} cy={cy} r={s} fill={c} />;
    }
  };
  return (
    <g filter={glow ? `url(#${glow})` : undefined} className="og-blink">
      {one(cx1, "l")}
      {one(cx2, "r")}
    </g>
  );
}

export function RobotAvatar({ spec, size = 40, bare = false, className = "", still = false }: { spec: AvatarSpec; size?: number; bare?: boolean; className?: string; still?: boolean }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (k: string) => `${k}${raw}`;
  const gl = still ? "" : id("gl");
  const smile = (cy: number, w: number, color = spec.eye, sw = 2.4) =>
    spec.smile ? <path d={`M${50 - w} ${cy} Q50 ${cy + w * 0.75} ${50 + w} ${cy}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" filter={gl ? `url(#${gl})` : undefined} /> : null;

  const defs = (
    <defs>
      <linearGradient id={id("bg")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={spec.bg[0]} />
        <stop offset="1" stopColor={spec.bg[1]} />
      </linearGradient>
      <radialGradient id={id("sh")} cx="0.32" cy="0.25" r="0.85">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
        <stop offset="0.25" stopColor={spec.shell[0]} />
        <stop offset="1" stopColor={spec.shell[1]} />
      </radialGradient>
      <linearGradient id={id("vi")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={spec.visor} stopOpacity="0.85" />
        <stop offset="0.5" stopColor={spec.visor} />
        <stop offset="1" stopColor={spec.visor} />
      </linearGradient>
      <linearGradient id={id("ac")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.6" />
        <stop offset="0.35" stopColor={spec.accent} />
        <stop offset="1" stopColor={spec.accent} />
      </linearGradient>
      <linearGradient id={id("rg")} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ec4899" />
        <stop offset="0.35" stopColor="#a855f7" />
        <stop offset="0.7" stopColor="#3b82f6" />
        <stop offset="1" stopColor="#22d3ee" />
      </linearGradient>
      <filter id={id("gl")} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="1.4" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
  const gloss = (cx: number, cy: number, rx: number, ry: number) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" opacity="0.35" />;

  let body: React.ReactNode;
  switch (spec.style) {
    case "mascot":
      body = (
        <>
          <path d="M20 56 Q20 16 50 16 Q80 16 80 56" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M23 52 Q24 21 50 21 Q76 21 77 52" fill="none" stroke={spec.accent} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <rect x="11" y="45" width="17" height="27" rx="8" fill={`url(#${id("sh")})`} />
          <rect x="16" y="48" width="9" height="21" rx="4.5" fill={spec.accent} />
          <rect x="72" y="45" width="17" height="27" rx="8" fill={`url(#${id("sh")})`} />
          <rect x="75" y="48" width="9" height="21" rx="4.5" fill={spec.accent} />
          <circle cx="50" cy="56" r="29" fill={`url(#${id("sh")})`} />
          <rect x="29" y="39" width="42" height="34" rx="14" fill={`url(#${id("vi")})`} />
          {gloss(38, 43, 7, 2.2)}
          <Eyes spec={spec} cx1={41} cx2={59} cy={55} s={5} glow={gl} />
          {smile(61, 7.5, spec.eye, 2.8)}
          <path d="M80 68 Q80 84 64 85" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <rect x="56" y="81" width="10" height="7" rx="3.5" fill={spec.accent} />
        </>
      );
      break;
    case "orb":
      body = (
        <>
          <ellipse cx="17" cy="52" rx="7" ry="12" fill={`url(#${id("ac")})`} />
          <ellipse cx="83" cy="52" rx="7" ry="12" fill={`url(#${id("ac")})`} />
          <circle cx="50" cy="52" r="33" fill={`url(#${id("sh")})`} />
          <rect x="23" y="41" width="54" height="22" rx="11" fill={spec.visor} stroke="#93c5fd" strokeOpacity="0.8" strokeWidth="1.6" />
          <Eyes spec={spec} cx1={38} cx2={62} cy={50.5} s={4.6} glow={gl} />
          {smile(56.5, 3.6, spec.eye, 2)}
          {gloss(38, 30, 10, 4.5)}
        </>
      );
      break;
    case "glass":
      body = (
        <>
          {!bare && <circle cx="50" cy="50" r="46" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.6" />}
          <rect x="11" y="44" width="9" height="16" rx="4.5" fill={spec.accent} />
          <rect x="80" y="44" width="9" height="16" rx="4.5" fill={spec.accent} />
          <circle cx="50" cy="52" r="35" fill={`url(#${id("sh")})`} opacity="0.92" stroke="#fff" strokeOpacity="0.7" strokeWidth="1" />
          <ellipse cx="50" cy="50" rx="25" ry="17.5" fill={`url(#${id("vi")})`} />
          <ellipse cx="42" cy="45" rx="10" ry="6" fill="#6366f1" opacity="0.35" />
          <Eyes spec={spec} cx1={42} cx2={58} cy={50} s={3.6} glow={gl} />
        </>
      );
      break;
    case "headset":
      body = (
        <>
          <path d="M19 52 Q19 17 50 17 Q81 17 81 52" fill="none" stroke={spec.accent} strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="53" r="30" fill={`url(#${id("sh")})`} />
          <ellipse cx="20" cy="53" rx="7.5" ry="10" fill={`url(#${id("ac")})`} />
          <ellipse cx="80" cy="53" rx="7.5" ry="10" fill={`url(#${id("ac")})`} />
          <rect x="30" y="41" width="40" height="23" rx="10" fill={`url(#${id("vi")})`} />
          <Eyes spec={spec} cx1={42} cx2={58} cy={52.5} s={3.6} glow={gl} />
          <path d="M22 62 Q24 78 40 78" fill="none" stroke={spec.accent} strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="42" cy="78" rx="3.5" ry="2.6" fill={spec.accent} />
          {gloss(40, 31, 9, 3.5)}
        </>
      );
      break;
    case "antenna":
      body = (
        <>
          <line x1="58" y1="24" x2="64" y2="11" stroke="#fff" strokeWidth="2.4" />
          <circle cx="65" cy="10" r="5" fill={`url(#${id("sh")})`} />
          <path d="M16 46 Q11 54 16 62 L20 62 L20 46 Z" fill={spec.accent} />
          <path d="M84 46 Q89 54 84 62 L80 62 L80 46 Z" fill={spec.accent} />
          <circle cx="50" cy="54" r="32" fill={`url(#${id("sh")})`} />
          <rect x="26" y="42" width="48" height="27" rx="13" fill={spec.visor} stroke={spec.accent} strokeWidth="2.2" filter={gl ? `url(#${gl})` : undefined} />
          <Eyes spec={spec} cx1={40} cx2={60} cy={55.5} s={5.6} glow={gl} />
          {gloss(38, 32, 10, 4)}
        </>
      );
      break;
    case "wave":
      body = (
        <>
          <ellipse cx="50" cy="86" rx="32" ry="5" fill="none" stroke={spec.accent} strokeOpacity="0.7" strokeWidth="0.8" />
          <ellipse cx="50" cy="86" rx="22" ry="3.2" fill="none" stroke={spec.accent} strokeOpacity="0.9" strokeWidth="0.8" />
          <path d="M22 30 A34 34 0 0 1 78 26" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.4" />
          <circle cx="50" cy="50" r="28" fill={`url(#${id("sh")})`} />
          <Eyes spec={spec} cx1={42} cx2={58} cy={43} s={3.8} glow={gl} />
          <path d="M20 56 Q36 44 52 54 T82 50 L80 64 Q66 82 50 82 Q32 82 22 66 Z" fill="#e0f2fe" opacity="0.42" stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" />
        </>
      );
      break;
    case "bust":
      body = (
        <>
          {!bare && (
            <g opacity="0.35" stroke="#60a5fa" strokeWidth="0.6" fill="none">
              <rect x="6" y="10" width="22" height="14" rx="2" />
              <rect x="72" y="10" width="22" height="14" rx="2" />
              <path d="M74 20 L79 16 L83 18 L90 12" />
              <rect x="6" y="56" width="18" height="14" rx="2" />
              <rect x="76" y="56" width="18" height="14" rx="2" />
            </g>
          )}
          <path d="M18 100 Q20 72 50 70 Q80 72 82 100 Z" fill={`url(#${id("sh")})`} />
          <rect x="43" y="58" width="14" height="12" fill="#1e293b" />
          <rect x="26" y="34" width="6" height="14" rx="3" fill={spec.accent} />
          <rect x="68" y="34" width="6" height="14" rx="3" fill={spec.accent} />
          <circle cx="50" cy="40" r="22" fill={`url(#${id("sh")})`} />
          <rect x="34" y="30" width="32" height="22" rx="9" fill={spec.visor} stroke={spec.accent} strokeOpacity="0.6" />
          <Eyes spec={spec} cx1={43} cx2={57} cy={39} s={3.2} glow={gl} />
          {smile(44.5, 4.5, spec.eye, 1.8)}
        </>
      );
      break;
    case "ring":
      body = (
        <>
          <circle cx="50" cy="51" r="33" fill={`url(#${id("sh")})`} />
          <ellipse cx="50" cy="51" rx="23.5" ry="16" fill={spec.visor} stroke={`url(#${id("rg")})`} strokeWidth="3.6" filter={gl ? `url(#${gl})` : undefined} />
          <Eyes spec={spec} cx1={42} cx2={58} cy={51} s={5} glow={gl} />
          {gloss(40, 29, 10, 4)}
        </>
      );
      break;
    default:
      body = (
        <>
          <path d="M22 50 Q22 20 50 20 Q78 20 78 50" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="23" cy="52" r="9" fill={spec.accent} />
          <circle cx="77" cy="52" r="9" fill={spec.accent} />
          <circle cx="50" cy="52" r="27" fill={`url(#${id("sh")})`} />
          <rect x="30" y="42" width="40" height="15" rx="7.5" fill={spec.visor} />
          <Eyes spec={spec} cx1={42} cx2={58} cy={49.5} s={3.4} glow={gl} />
          {smile(64, 4, spec.visor, 1.8)}
          <path d="M19 58 Q18 76 36 79" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.8" />
          <ellipse cx="38" cy="79" rx="4" ry="3" fill="#fff" opacity="0.85" />
        </>
      );
  }

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`${className}${still ? " og-still" : ""}`} aria-hidden="true">
      {defs}
      {!bare && <rect width="100" height="100" fill={`url(#${id("bg")})`} />}
      {body}
    </svg>
  );
}

export function ModelAvatar({ id, size = 40, ring = false, className = "", still }: { id?: string | null; size?: number; ring?: boolean; className?: string; still?: boolean }) {
  const m = getModel(id);
  const spec = m?.avatar ?? LOGO_AVATAR;
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${ring ? "og-ring p-[2px]" : ""} ${className}`}
      style={{ width: size, height: size }}
      title={m?.name}
    >
      <span className="block h-full w-full overflow-hidden rounded-full ring-1 ring-white/10">
        <RobotAvatar spec={spec} size={ring ? size - 4 : size} still={still ?? size < 36} />
      </span>
      {m && m.kind !== "chat" && size >= 26 && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white ring-2 ring-[var(--bg)]"
          style={{ width: Math.round(size * 0.42), height: Math.round(size * 0.42) }}
          title={m.kind === "video" ? "Video team" : "Image team"}
        >
          {m.kind === "video" ? <Film style={{ width: size * 0.24, height: size * 0.24 }} /> : <ImageIcon style={{ width: size * 0.24, height: size * 0.24 }} />}
        </span>
      )}
    </span>
  );
}

export function StackedAvatars({ ids, size = 22 }: { ids: string[]; size?: number }) {
  if (!ids.length) return null;
  return (
    <span className="inline-flex items-center">
      {ids.slice(0, 5).map((id, i) => (
        <span key={id} className="rounded-full ring-2 ring-[var(--bg)]" style={{ marginLeft: i ? -size * 0.35 : 0, zIndex: 10 - i }}>
          <ModelAvatar id={id} size={size} />
        </span>
      ))}
      {ids.length > 5 && <span className="ml-1 text-[10px] text-[var(--muted)]">+{ids.length - 5}</span>}
    </span>
  );
}

export function BrandLogo({ size = 40, glow = false, className = "" }: { size?: number; glow?: boolean; className?: string }) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }}>
      {glow && (
        <span
          className="og-glow-pulse absolute inset-[-18%] rounded-full blur-xl"
          style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--a1) 70%, transparent), transparent 70%)" }}
        />
      )}
      <span className="og-ring absolute inset-0 rounded-[30%] p-[2px]">
        <span className="block h-full w-full rounded-[28%] bg-[#0b0614]" />
      </span>
      <span className="relative block overflow-hidden rounded-[28%]" style={{ width: size - 4, height: size - 4 }}>
        <RobotAvatar spec={LOGO_AVATAR} size={size - 4} />
      </span>
    </span>
  );
}

export function UserAvatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} width={size} height={size} className="shrink-0 rounded-full object-cover ring-2 ring-[var(--border-strong)]" style={{ width: size, height: size }} referrerPolicy="no-referrer" />;
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42, background: "linear-gradient(135deg, var(--a1), var(--a2))" }}
    >
      {(name || "U").slice(0, 1).toUpperCase()}
    </span>
  );
}
