"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Code,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Crown,
  Gamepad2,
  Globe,
  Medal,
  Pin,
  Play,
  RefreshCw,
  Reply,
  Sparkles,
  Star,
  Volume2,
  Wand,
} from "lucide-react";
import { ModelAvatar, StackedAvatars, UserAvatar } from "./Avatars";
import { MODELS, MODES, getModel } from "@/lib/models";
import { buildWebDoc, displaySrc, downloadBlob, extractCodeBlocks, pythonDoc, RUNNABLE, type CodeBlockInfo } from "@/lib/client";
import { stampImage } from "@/lib/media";
import type { ChatMessage, GameSummary, GestureAction, Gestures, Settings } from "@/lib/types";

function GameReportCard({ g, userName, userAvatar }: { g: GameSummary; userName: string; userAvatar?: string | null }) {
  const rows = Array.isArray(g.rows) ? g.rows : [];
  return (
    <div className="og-anim-in my-1 flex justify-center">
      <div className="og-card w-full max-w-md px-4 py-3.5">
        <div className="mb-2.5 flex items-center gap-3">
          <span className="og-ico h-10 w-10 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_20px_-6px_var(--a1)]">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">{g.partial ? "Game session" : "Game over"}</div>
            <div className="truncate font-bold">{g.title}</div>
            {g.headline && <div className="truncate text-xs text-[var(--a3)]">{g.headline}</div>}
          </div>
        </div>
        {rows.length > 0 && (
          <div className="grid gap-1">
            {rows.slice(0, 12).map((r, i) => (
              <div key={`${r.name}${i}`} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm ${r.isUser ? "bg-[color-mix(in_oklab,var(--a1)_22%,transparent)] ring-1 ring-[var(--a1)]" : "bg-[var(--hover)]"}`}>
                <span className="og-ico w-5">{i === 0 ? <Crown className="h-4 w-4 text-amber-300" /> : i < 3 ? <Medal className={`h-4 w-4 ${i === 1 ? "text-slate-300" : "text-amber-600"}`} /> : <span className="text-[11px] text-[var(--faint)]">{i + 1}</span>}</span>
                {r.isUser ? <UserAvatar name={userName} src={userAvatar} size={22} /> : <ModelAvatar id={r.id} size={22} still />}
                <span className="min-w-0 flex-1 truncate font-medium">{r.isUser ? `${userName} (you)` : r.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">{r.value}</span>
              </div>
            ))}
            {rows.length > 12 && <div className="px-2 text-[11px] text-[var(--faint)]">+{rows.length - 12} more players</div>}
          </div>
        )}
        {!!g.events?.length && (
          <details className="mt-2 rounded-xl bg-[var(--hover)] px-3 py-2 text-xs text-[var(--muted)]" open={!rows.length}>
            <summary className="cursor-pointer select-none font-semibold text-[var(--text)]">Highlights</summary>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              {g.events.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}

export const stripReasoning = (t: string) => t.replace(/<reasoning>[\s\S]*?(<\/reasoning>|$)/g, "").trim();

function useGestures(m: ChatMessage, g: Gestures | undefined, onGesture: ((a: GestureAction, m: ChatMessage) => void) | undefined) {
  const [dx, setDx] = useState(0);
  const st = useRef<{ x: number; y: number; long: boolean; moved: boolean; timer: number } | null>(null);
  const lastClick = useRef(0);
  const singleTimer = useRef<number | undefined>(undefined);
  const fire = (a: GestureAction | undefined) => {
    if (a && a !== "none" && onGesture) onGesture(a, m);
  };
  const skip = (t: EventTarget | null) => Boolean((t as HTMLElement | null)?.closest?.("button,a,input,textarea,select,video,iframe,pre,code,details,[data-nogesture]"));
  return {
    dx,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        if (!g || skip(e.target) || e.button > 0) return;
        const s = { x: e.clientX, y: e.clientY, long: false, moved: false, timer: 0 };
        s.timer = window.setTimeout(() => {
          if (st.current && !st.current.moved) {
            st.current.long = true;
            navigator.vibrate?.(15);
            fire(g.long);
          }
        }, 520);
        st.current = s;
      },
      onPointerMove: (e: React.PointerEvent) => {
        const s = st.current;
        if (!s) return;
        const ddx = e.clientX - s.x;
        const ddy = e.clientY - s.y;
        if (!s.moved && (Math.abs(ddx) > 10 || Math.abs(ddy) > 10)) {
          s.moved = true;
          clearTimeout(s.timer);
        }
        if (s.moved && Math.abs(ddx) > Math.abs(ddy) * 1.3) setDx(Math.max(-90, Math.min(90, ddx)));
      },
      onPointerUp: (e: React.PointerEvent) => {
        const s = st.current;
        st.current = null;
        if (!s) return;
        clearTimeout(s.timer);
        const ddx = e.clientX - s.x;
        setDx(0);
        if (s.long) return;
        if (s.moved) {
          if (ddx < -60) fire(g?.swipeLeft);
          else if (ddx > 60) fire(g?.swipeRight);
          return;
        }
        if (window.getSelection()?.toString()) return;
        const now = Date.now();
        if (now - lastClick.current < 300) {
          clearTimeout(singleTimer.current);
          lastClick.current = 0;
          fire(g?.double);
        } else {
          lastClick.current = now;
          if (g && g.single !== "none") singleTimer.current = window.setTimeout(() => fire(g.single), 300);
        }
      },
      onPointerCancel: () => {
        if (st.current) clearTimeout(st.current.timer);
        st.current = null;
        setDx(0);
      },
      onContextMenu: (e: React.MouseEvent) => {
        if (g && g.long !== "none" && !skip(e.target)) e.preventDefault();
      },
    },
  };
}

/* ---------------- smooth typing ---------------- */
function useSmoothText(target: string, streaming: boolean, typing: Settings["typing"]) {
  const [n, setN] = useState(() => (streaming ? 0 : target.length));
  const nRef = useRef(n);
  useEffect(() => {
    if (typing === "instant" || (!streaming && nRef.current === 0 && target.length > 0 && n === target.length)) {
      nRef.current = target.length;
      setN(target.length);
      return;
    }
    let raf = 0;
    const step = () => {
      const diff = target.length - nRef.current;
      if (diff <= 0) return;
      const inc = typing === "fast" ? Math.max(8, Math.ceil(diff / 4)) : Math.max(2, Math.ceil(diff / 12));
      nRef.current = Math.min(target.length, nRef.current + inc);
      setN(nRef.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, typing]);
  return target.slice(0, Math.max(n, streaming ? 0 : n));
}

/* ---------------- tiny syntax highlighter ---------------- */
const KW = /\b(const|let|var|function|return|if|else|for|while|class|import|from|export|default|new|async|await|def|print|in|of|try|catch|True|False|None|true|false|null|undefined|this|self|elif|lambda|with|as|pass|break|continue)\b/;
function highlight(code: string): ReactNode[] {
  const re = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|<\/?[a-zA-Z][\w-]*|\b[a-zA-Z_]\w*\b)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const t = m[0];
    let color = "";
    if (/^(\/\/|#|\/\*|<!--)/.test(t)) color = "#7c6f9f";
    else if (/^["'`]/.test(t)) color = "#86efac";
    else if (/^\d/.test(t)) color = "#fdba74";
    else if (/^<\/?[a-zA-Z]/.test(t)) color = "#f0abfc";
    else if (KW.test(t)) color = "#c4b5fd";
    out.push(color ? <span key={k++} style={{ color }}>{t}</span> : t);
    last = m.index + t.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

const EXT: Record<string, string> = { html: "html", css: "css", js: "js", javascript: "js", python: "py", py: "py", ts: "ts", typescript: "ts", json: "json", jsx: "jsx", tsx: "tsx", java: "java", c: "c", cpp: "cpp", sql: "sql", bash: "sh", sh: "sh", md: "md" };

export function CodeBlock({ lang, code, blocks, onExplain }: { lang: string; code: string; blocks: CodeBlockInfo[]; onExplain?: (code: string, lang: string) => void }) {
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const runnable = RUNNABLE.has(lang);
  const isPy = lang === "python" || lang === "py";
  const doc = useMemo(() => (running ? (isPy ? pythonDoc(code) : buildWebDoc(blocks, { lang, code })) : ""), [running, isPy, code, blocks, lang]);

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b0716] text-[13px] text-violet-50 shadow-[0_14px_40px_-20px_rgba(0,0,0,.8)]">
      <div className="flex items-center gap-1 border-b border-white/10 bg-white/[0.03] px-2 py-1.5">
        <span className="flex items-center gap-1.5 px-2 font-mono text-[11px] uppercase tracking-wider text-violet-300">
          <Code className="h-3.5 w-3.5" /> {lang || "code"}
        </span>
        <span className="flex-1" />
        {runnable && (
          <button
            onClick={() => {
              setRunning((r) => !r);
              setRunKey((k) => k + 1);
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${running ? "bg-white/10 text-violet-100 hover:bg-white/15" : "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_0_16px_-4px_#a855f7] hover:brightness-110"}`}
          >
            {running ? <Code className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "View code" : "Run"}
          </button>
        )}
        {running && !isPy && (
          <button
            title="Open in new tab"
            onClick={() => window.open(URL.createObjectURL(new Blob([doc], { type: "text/html" })), "_blank")}
            className="rounded-lg p-1.5 text-violet-300 hover:bg-white/10"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          title="Copy"
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-violet-300 hover:bg-white/10"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        </button>
        <button title="Download" onClick={() => downloadBlob(`oggling-code.${EXT[lang] ?? "txt"}`, new Blob([code], { type: "text/plain" }))} className="rounded-lg p-1.5 text-violet-300 hover:bg-white/10">
          <Download className="h-3.5 w-3.5" />
        </button>
        {onExplain && (
          <button title="Explain this code" onClick={() => onExplain(code, lang)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-violet-300 hover:bg-white/10">
            <Sparkles className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Explain</span>
          </button>
        )}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {running ? (
          <motion.div key={`run${runKey}`} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="bg-white">
            <iframe title="Code preview" srcDoc={doc} sandbox="allow-scripts allow-modals allow-forms allow-popups" className="block h-[380px] w-full resize-y border-0 bg-white" />
          </motion.div>
        ) : (
          <motion.pre key="code" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-h-[460px] overflow-auto p-4 font-mono leading-relaxed">
            <code>{highlight(code)}</code>
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- markdown ---------------- */
const NAMES = [...MODELS].sort((a, b) => b.name.length - a.name.length);
function linkMentions(text: string, userName: string) {
  const names = [...NAMES.map((m) => m.name), ...(userName ? [userName] : [])].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`@(${names.join("|")})(?![\\w-])`, "gi");
  return text
    .split(/(```[\s\S]*?(?:```|$))/g)
    .map((part) => (part.startsWith("```") ? part : part.replace(re, (_m, n: string) => `[@${n}](#mention)`)))
    .join("");
}

export const Markdown = memo(function Markdown({ text, userName, onExplain }: { text: string; userName: string; onExplain?: (code: string, lang: string) => void }) {
  const blocks = useMemo(() => extractCodeBlocks(text), [text]);
  const linked = useMemo(() => linkMentions(text, userName), [text, userName]);
  return (
    <div className="og-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre: ({ children }) => <>{children}</>,
          a: ({ href, children }) =>
            href === "#mention" ? (
              <span className="og-mention">{children}</span>
            ) : (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            ),
          code: ({ className, children }) => {
            const raw = String(children ?? "");
            const lang = /language-([\w#+.-]+)/.exec(className ?? "")?.[1]?.toLowerCase();
            if (!lang && !raw.includes("\n")) return <code>{children}</code>;
            return <CodeBlock lang={lang ?? "text"} code={raw.replace(/\n$/, "")} blocks={blocks} onExplain={onExplain} />;
          },
        }}
      >
        {linked}
      </ReactMarkdown>
    </div>
  );
});

/* ---------------- message card ---------------- */
interface CardProps {
  m: ChatMessage;
  userName: string;
  userAvatar?: string | null;
  typing: Settings["typing"];
  onReply: (m: ChatMessage) => void;
  onMode: (m: ChatMessage, mode: string) => void;
  onRegenerate: (m: ChatMessage) => void;
  onSpeak: (m: ChatMessage) => void;
  onExplain: (code: string, lang: string) => void;
  gestures?: Gestures;
  onGesture?: (a: GestureAction, m: ChatMessage) => void;
  selected?: boolean;
  starred?: boolean;
  pinned?: boolean;
  meId?: string | null;
  friendAvatar?: string | null;
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function MessageCardImpl({ m, userName, userAvatar, typing, onReply, onMode, onRegenerate, onSpeak, onExplain, gestures, onGesture, selected, starred, pinned, meId, friendAvatar }: CardProps) {
  const [copied, setCopied] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const shown = useSmoothText(m.content, Boolean(m.streaming), typing);
  const model = getModel(m.modelId);
  const mentions = (m.meta.mentions ?? []).filter((id) => id !== m.modelId);
  const { dx, handlers } = useGestures(m, gestures, onGesture);
  const swipeStyle = dx ? { transform: `translateX(${dx}px)` } : undefined;
  const marks = (
    <>
      {starred && <Star className="h-3 w-3 fill-amber-300 text-amber-300" />}
      {pinned && <Pin className="h-3 w-3 text-[var(--a3)]" />}
    </>
  );
  const rmatch = /^\s*<reasoning>([\s\S]*?)(<\/reasoning>|$)/.exec(shown);
  const thought = rmatch ? rmatch[1].trim() : "";
  const answer = rmatch ? shown.slice(rmatch[0].length).trim() : shown;
  const media = `og-media`;
  const revealProps = { "data-reveal": reveal, onClick: () => setReveal(true) };

  if (m.role === "system") {
    if (m.meta.kind === "game" && m.meta.game) return <GameReportCard g={m.meta.game} userName={userName} userAvatar={userAvatar} />;
    return (
      <div className="og-anim-in my-2 flex justify-center">
        <span className="og-chip px-3 py-1 text-xs">
          <Sparkles className="h-3.5 w-3.5 text-[var(--a1)]" /> {m.content}
        </span>
      </div>
    );
  }

  const attachments = m.meta.attachments ?? [];
  const attachView = attachments.length > 0 && (
    <div className="mb-2 flex flex-wrap gap-2">
      {attachments.map((a) =>
        a.kind === "image" && (a.dataUrl || a.localUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={a.id} src={a.localUrl || a.dataUrl} alt={a.name} className={`${media} max-h-56 max-w-full rounded-xl object-cover ring-1 ring-white/20`} {...revealProps} />
        ) : a.kind === "video" && (a.localUrl || a.dataUrl) ? (
          a.localUrl ? (
            <video key={a.id} src={a.localUrl} controls className={`${media} max-h-56 max-w-full rounded-xl ring-1 ring-white/20`} {...revealProps} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={a.id} src={a.dataUrl} alt={a.name} className="max-h-40 rounded-xl ring-1 ring-white/20" />
          )
        ) : (
          <span key={a.id} className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs">
            <FileText className="h-4 w-4" /> {a.name}
          </span>
        ),
      )}
    </div>
  );

  if (m.role === "user" && m.meta.author && meId && m.meta.author.id !== meId) {
    const author = m.meta.author;
    return (
      <div className={`og-msg og-swipe og-anim-in flex gap-2.5 sm:gap-3 ${selected ? "og-selected" : ""}`} style={swipeStyle} {...handlers}>
        <div className="pt-1">
          <UserAvatar name={author.name} src={friendAvatar} size={38} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold">{author.name}</span>
            {author.username && <span className="text-[11px] text-[var(--faint)]">@{author.username}</span>}
            <span className="og-chip px-2 py-0 text-[10px]">friend</span>
            {marks}
          </div>
          <div className="og-card px-4 py-3" style={{ borderColor: "color-mix(in oklab, var(--a3) 50%, transparent)" }}>
            {m.meta.replyTo && (
              <div className="mb-2 rounded-xl border-l-2 border-[var(--a3)] bg-[var(--hover)] px-3 py-1.5 text-xs text-[var(--muted)]">
                <b className="text-[var(--text)]">{m.meta.replyTo.name}</b>: {m.meta.replyTo.text.slice(0, 140)}
              </div>
            )}
            {attachView}
            {m.content && <Markdown text={m.content} userName={userName} onExplain={onExplain} />}
          </div>
          <div className="mt-1 text-[10px] text-[var(--faint)]">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        </div>
      </div>
    );
  }

  if (m.role === "user") {
    return (
      <div className={`og-msg og-swipe flex justify-end ${selected ? "og-selected" : ""}`} style={swipeStyle} {...handlers}>
        <div className="flex max-w-[88%] flex-col items-end sm:max-w-[78%]">
          <div className="og-user og-anim-user px-4 py-3">
            {m.meta.replyTo && (
              <div className="mb-2 rounded-xl border-l-2 border-white/70 bg-black/20 px-3 py-1.5 text-xs text-white/85">
                <b>{m.meta.replyTo.name}</b>: {m.meta.replyTo.text.slice(0, 140)}
              </div>
            )}
            {attachView}
            {m.content && <Markdown text={m.content} userName={userName} onExplain={onExplain} />}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[var(--faint)]">
            {marks}
            <span className="text-[10px]">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <button className="og-btn h-7 w-7" title="Copy" onClick={() => navigator.clipboard.writeText(stripReasoning(m.content))}>
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button className="og-btn h-7 w-7" title="Reply" onClick={() => onReply(m)}>
              <Reply className="h-3.5 w-3.5" />
            </button>
            <UserAvatar name={userName} src={userAvatar} size={20} />
          </div>
        </div>
      </div>
    );
  }

  const modeLabel = MODES.find((x) => x.id === m.meta.mode)?.label;
  return (
    <div className={`og-msg og-swipe og-anim-in flex gap-2.5 sm:gap-3 ${selected ? "og-selected" : ""}`} style={swipeStyle} {...handlers}>
      <div className="flex flex-col items-center gap-1 pt-1">
        <ModelAvatar id={m.modelId} size={38} ring={m.streaming} />
        {mentions.length > 0 && (
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[9px] text-[var(--faint)]">to</span>
            <StackedAvatars ids={mentions} size={20} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-semibold">{model?.name ?? "AI"}</span>
          {marks}
          <span className="text-[11px] text-[var(--faint)]">{m.meta.label ?? model?.tagline}</span>
          {modeLabel && <span className="og-chip px-2 py-0 text-[10px]">{modeLabel}</span>}
          {m.meta.replyTo && (
            <span className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
              <Reply className="h-3 w-3" /> {m.meta.replyTo.name}
            </span>
          )}
        </div>
        <div className="og-card px-4 py-3">
          {m.meta.replyTo && (
            <div className="mb-2 rounded-xl border-l-2 border-[var(--a1)] bg-[var(--hover)] px-3 py-1.5 text-xs text-[var(--muted)]">
              <b className="text-[var(--text)]">{m.meta.replyTo.name}</b>: {m.meta.replyTo.text.slice(0, 160)}
            </div>
          )}
          {m.streaming && !m.content && !m.meta.images?.length ? (
            <div className="flex items-center gap-3 py-1">
              <span className="og-dots">
                <span />
                <span />
                <span />
              </span>
              <span className="og-text-grad text-sm font-medium">{m.meta.status ?? (m.meta.label?.endsWith("…") ? m.meta.label : `${model?.name ?? "AI"} is typing…`)}</span>
            </div>
          ) : (
            <>
              {thought && (
                <details className="mb-2 rounded-xl border border-[var(--border)] bg-[var(--hover)] px-3 py-2 text-xs text-[var(--muted)]" open={!answer}>
                  <summary className="cursor-pointer select-none font-semibold text-[var(--a3)]">Thought process</summary>
                  <div className="mt-1 whitespace-pre-wrap leading-relaxed">{thought}</div>
                </details>
              )}
              {answer && <Markdown text={answer} userName={userName} onExplain={onExplain} />}
              {m.streaming && <span className="og-caret" />}
            </>
          )}

          {!!m.meta.images?.length && (
            <div className={`mt-3 grid gap-2 ${m.meta.images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {m.meta.images.map((src) => (
                <div key={src} className="group relative overflow-hidden rounded-2xl bg-[var(--hover)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={displaySrc(src)} alt="AI generated" className={`${media} aspect-square w-full object-cover transition duration-500 group-hover:scale-[1.03]`} {...revealProps} loading="lazy" />
                  <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded-full border border-white/20 bg-black/45 py-0.5 pl-0.5 pr-2 text-[10px] font-bold text-white backdrop-blur-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icon.svg" alt="" className="h-4 w-4 rounded-full" /> Oggling AI
                  </span>
                  <div className="absolute bottom-2 right-2 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <a href={displaySrc(src)} target="_blank" rel="noreferrer" className="rounded-lg bg-black/60 p-1.5 text-white" title="Open">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <button
                      title="Download with Oggling AI watermark"
                      onClick={() =>
                        stampImage(displaySrc(src))
                          .then((b) => downloadBlob(`oggling-${(model?.name ?? "ai").toLowerCase().replace(/\s+/g, "-")}.jpg`, b))
                          .catch(() => window.open(displaySrc(src), "_blank"))
                      }
                      className="rounded-lg bg-black/60 p-1.5 text-white"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {m.meta.video?.url && (
            <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-[var(--border)]">
              <video src={m.meta.video.url} controls autoPlay loop muted playsInline className={`${media} w-full`} {...revealProps} />
              <div className="flex items-center justify-between gap-2 bg-[var(--hover)] px-3 py-2 text-xs text-[var(--muted)]">
                <span>{m.meta.video.note}</span>
                <a href={m.meta.video.url} download={`oggling-${(model?.name ?? "ai").toLowerCase().replace(/\s+/g, "-")}-video.${m.meta.video.ext ?? "webm"}`} className="og-chip px-2 py-1">
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
              </div>
            </div>
          )}

          {!!m.meta.sources?.length && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {m.meta.sources.map((s, i) => (
                <a key={s.url + i} href={s.url} target="_blank" rel="noreferrer" className="group rounded-xl border border-[var(--border)] bg-[var(--hover)] p-2.5 transition hover:border-[var(--border-strong)]">
                  <div className="flex items-center gap-2 text-[11px] text-[var(--faint)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`https://www.google.com/s2/favicons?domain=${hostOf(s.url)}&sz=32`} alt="" className="h-4 w-4 rounded" />
                    <span className="truncate">{hostOf(s.url)}</span>
                    <span className="ml-auto">[{i + 1}]</span>
                  </div>
                  <div className="mt-1 line-clamp-1 text-sm font-medium group-hover:text-[var(--a3)]">{s.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-[var(--muted)]">{s.snippet}</div>
                </a>
              ))}
            </div>
          )}

          {m.meta.file && (
            <button
              onClick={() => downloadBlob(m.meta.file!.name, new Blob([m.meta.file!.content], { type: "text/plain" }))}
              className="mt-3 flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--hover)] p-3 text-left transition hover:border-[var(--border-strong)]"
            >
              <span className="rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 p-2 text-white">
                <FileText className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{m.meta.file.name}</span>
                <span className="text-xs text-[var(--muted)]">{(m.meta.file.content.length / 1024).toFixed(1)} KB · tap to download</span>
              </span>
              <Download className="h-4 w-4 text-[var(--muted)]" />
            </button>
          )}
        </div>

        {!m.streaming && (
          <div className="relative mt-1 flex flex-wrap items-center gap-0.5 text-[var(--faint)]">
            <button
              className="og-btn h-7 px-2 text-[11px]"
              title="Copy"
              onClick={() => {
                navigator.clipboard.writeText(stripReasoning(m.content));
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button className="og-btn h-7 px-2" title="Listen" onClick={() => onSpeak(m)}>
              <Volume2 className="h-3.5 w-3.5" />
            </button>
            <button className="og-btn h-7 px-2" title="Reply (or double-tap the message)" onClick={() => onReply(m)}>
              <Reply className="h-3.5 w-3.5" />
            </button>
            <button className="og-btn h-7 px-2" title="Regenerate" onClick={() => onRegenerate(m)}>
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button className="og-btn h-7 gap-1 px-2 text-[11px]" onClick={() => setModeOpen((o) => !o)}>
              <Wand className="h-3.5 w-3.5" /> Change mode
            </button>
            {m.meta.route && (
              <span className="ml-1 hidden items-center gap-1 text-[10px] sm:flex" title="Engine that answered">
                <Globe className="h-3 w-3" /> {m.meta.route}
              </span>
            )}
            <AnimatePresence>
              {modeOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                  className="og-panel absolute left-0 top-8 z-30 flex w-[min(92vw,420px)] flex-wrap gap-1.5 rounded-2xl p-2.5 shadow-2xl"
                >
                  {MODES.map((md) => (
                    <button
                      key={md.id}
                      data-active={m.meta.mode === md.id}
                      onClick={() => {
                        setModeOpen(false);
                        onMode(m, md.id);
                      }}
                      className="og-chip px-2.5 py-1 text-xs"
                      title={md.hint}
                    >
                      {md.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

export const MessageCard = memo(MessageCardImpl);
