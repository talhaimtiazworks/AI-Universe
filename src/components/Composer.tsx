"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  Ellipsis,
  Eye,
  FilePlus,
  FileText,
  Film,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Radio,
  Reply,
  Search,
  Send,
  Square,
  Swords,
  Download,
  Workflow,
  X,
} from "lucide-react";
import { MODELS, getModel } from "@/lib/models";
import { ModelAvatar } from "./Avatars";
import type { Attachment, ChatMessage, Settings } from "@/lib/types";

export type Tool = "image" | "video" | "file" | "upload" | "search-history" | "history" | "debate" | "task" | "export-txt" | "export-pdf" | "voice";

const COMMANDS: Array<{ cmd: string; desc: string }> = [
  { cmd: "/image-create", desc: "Create an image from a description" },
  { cmd: "/image-edit", desc: "Edit the attached image" },
  { cmd: "/video-create", desc: "Create a short AI video" },
  { cmd: "/video-edit", desc: "Edit the attached video (filters, speed, captions, trim)" },
  { cmd: "/search", desc: "Internet Explore: search the web with links" },
  { cmd: "/debate", desc: "Start an AI vs AI debate on a topic" },
  { cmd: "/task", desc: "AI team builds a website: HTML → review → CSS" },
  { cmd: "/file", desc: "File creator: /file notes.md about …" },
  { cmd: "/explain", desc: "Explain code line by line" },
];

interface Props {
  value: string;
  setValue: (v: string) => void;
  attachments: Attachment[];
  analyzing: string[];
  onFiles: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  replyTo: ChatMessage | null;
  replyName: string;
  onCancelReply: () => void;
  running: boolean;
  onSend: () => void;
  onStop: () => void;
  settings: Settings;
  onToggleInternet: () => void;
  listening: boolean;
  voiceMode: boolean;
  onMic: () => void;
  onTool: (t: Tool) => void;
  focusSignal: number;
  placeholder?: string;
}

export default function Composer(p: Props) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  }, [p.value]);
  useEffect(() => {
    if (p.focusSignal) ta.current?.focus();
  }, [p.focusSignal]);

  const mentionQuery = useMemo(() => {
    const before = p.value.slice(0, caret);
    const m = /(^|\s)@([\w-]*)$/.exec(before);
    return m ? m[2].toLowerCase() : null;
  }, [p.value, caret]);
  const mentionList = useMemo(
    () => (mentionQuery === null ? [] : MODELS.filter((m) => m.name.toLowerCase().replace(/\s/g, "").includes(mentionQuery) || m.id.includes(mentionQuery)).slice(0, 8)),
    [mentionQuery],
  );
  const cmdList = useMemo(() => (p.value.startsWith("/") && !p.value.includes(" ") ? COMMANDS.filter((c) => c.cmd.startsWith(p.value.toLowerCase())) : []), [p.value]);
  const paletteOpen = mentionList.length > 0 || cmdList.length > 0;

  function insertMention(name: string) {
    const before = p.value.slice(0, caret).replace(/@([\w-]*)$/, `@${name} `);
    const next = before + p.value.slice(caret);
    p.setValue(next);
    requestAnimationFrame(() => {
      ta.current?.focus();
      ta.current?.setSelectionRange(before.length, before.length);
      setCaret(before.length);
    });
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (paletteOpen) {
      const len = mentionList.length || cmdList.length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setPick((i) => (i + 1) % len);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setPick((i) => (i - 1 + len) % len);
        return;
      }
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        if (mentionList.length) insertMention(mentionList[Math.min(pick, mentionList.length - 1)].name);
        else p.setValue(`${cmdList[Math.min(pick, cmdList.length - 1)].cmd} `);
        setPick(0);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && p.settings.enterToSend) {
      e.preventDefault();
      p.onSend();
    }
  }

  const tools: Array<{ id: Tool; label: string; icon: React.ReactNode; hint: string }> = [
    { id: "image", label: "Image creator", icon: <ImageIcon className="h-4 w-4" />, hint: "/image-create" },
    { id: "video", label: "Video creator", icon: <Film className="h-4 w-4" />, hint: "/video-create" },
    { id: "file", label: "File creator", icon: <FilePlus className="h-4 w-4" />, hint: "/file" },
    { id: "upload", label: "Upload & analyze", icon: <BookOpen className="h-4 w-4" />, hint: "PDF, docs, media" },
    { id: "search-history", label: "Search history", icon: <Search className="h-4 w-4" />, hint: "find old chats" },
    { id: "history", label: "Chat history", icon: <History className="h-4 w-4" />, hint: "all chats" },
    { id: "debate", label: "AI debate", icon: <Swords className="h-4 w-4" />, hint: "AI vs AI" },
    { id: "task", label: "Auto-complete task", icon: <Workflow className="h-4 w-4" />, hint: "AI team" },
    { id: "voice", label: p.voiceMode ? "Stop voice chat" : "Voice-to-voice chat", icon: <Radio className="h-4 w-4" />, hint: "talk & listen" },
    { id: "export-txt", label: "Download chat (TXT)", icon: <FileText className="h-4 w-4" />, hint: "text file" },
    { id: "export-pdf", label: "Download chat (PDF)", icon: <Download className="h-4 w-4" />, hint: "PDF file" },
  ];

  const canSend = p.value.trim().length > 0 || p.attachments.length > 0;
  return (
    <div className="relative mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-4">
      <AnimatePresence>
        {paletteOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            className="og-panel absolute bottom-full left-3 right-3 mb-2 max-h-72 overflow-y-auto rounded-2xl p-1.5 shadow-2xl sm:left-4 sm:right-4"
          >
            {mentionList.map((m, i) => (
              <button key={m.id} onMouseDown={(e) => e.preventDefault()} onClick={() => insertMention(m.name)} className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left ${i === pick ? "bg-[var(--hover)]" : ""}`}>
                <ModelAvatar id={m.id} size={28} />
                <span className="text-sm font-medium">@{m.name}</span>
                <span className="truncate text-xs text-[var(--faint)]">{m.tagline}</span>
              </button>
            ))}
            {cmdList.map((c, i) => (
              <button key={c.cmd} onMouseDown={(e) => e.preventDefault()} onClick={() => p.setValue(`${c.cmd} `)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === pick ? "bg-[var(--hover)]" : ""}`}>
                <span className="font-mono text-sm text-[var(--a3)]">{c.cmd}</span>
                <span className="truncate text-xs text-[var(--muted)]">{c.desc}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="og-glass og-composer rounded-[26px] p-2">
        <AnimatePresence>
          {p.replyTo && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mx-1 mb-2 flex items-start gap-2 rounded-2xl border-l-2 border-[var(--a1)] bg-[var(--hover)] px-3 py-2 text-xs">
                <Reply className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--a1)]" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">Replying to {p.replyName}</div>
                  <div className="line-clamp-1 text-[var(--muted)]">{p.replyTo.content}</div>
                </div>
                <button onClick={p.onCancelReply} className="og-btn h-6 w-6">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {p.attachments.length > 0 && (
          <div className="mx-1 mb-2 flex gap-2 overflow-x-auto pb-1">
            {p.attachments.map((a) => (
              <motion.div key={a.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="relative w-44 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--card2)] p-1.5">
                <div className="flex items-center gap-2">
                  {a.dataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.dataUrl} alt={a.name} className="h-11 w-11 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--hover)]">
                      {a.kind === "video" ? <Film className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{a.name}</div>
                    <div className="text-[10px] text-[var(--faint)]">{a.kind.toUpperCase()} · {(a.size / 1024).toFixed(0)} KB</div>
                  </div>
                </div>
                <div className="mt-1 line-clamp-2 text-[10px] leading-snug text-[var(--muted)]">
                  {p.analyzing.includes(a.id) ? (
                    <span className="flex items-center gap-1 text-[var(--a3)]">
                      <Loader2 className="h-3 w-3 animate-spin" /> AI is looking…
                    </span>
                  ) : a.description ? (
                    <span>
                      <Eye className="mr-1 inline h-3 w-3 text-[var(--a3)]" />
                      {a.description}
                    </span>
                  ) : a.text ? (
                    <span>{a.text.length.toLocaleString()} characters read</span>
                  ) : null}
                </div>
                <button onClick={() => p.onRemoveAttachment(a.id)} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--a2)] text-white shadow">
                  <X className="h-3 w-3" />
                </button>
              </motion.div>
            ))}
          </div>
        )}

        <textarea
          ref={ta}
          value={p.value}
          rows={1}
          onChange={(e) => {
            p.setValue(e.target.value);
            setCaret(e.target.selectionStart ?? e.target.value.length);
            setPick(0);
          }}
          onKeyUp={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onClick={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onKeyDown={onKey}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            if (files.length) {
              e.preventDefault();
              p.onFiles(files);
            }
          }}
          placeholder={p.listening ? "Listening… speak now" : p.placeholder ?? "Message your AI friends…  @ to mention · / for commands"}
          className="block max-h-[200px] w-full resize-none bg-transparent px-3 py-2.5 text-[15px] leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--faint)]"
        />

        <div className="flex items-center gap-1 px-1">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            accept="image/*,video/*,.pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.xml,.yaml,.yml,.log"
            onChange={(e) => {
              p.onFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <button className="og-btn h-9 w-9" title="Attach image, video or document" onClick={() => fileRef.current?.click()}>
            <Paperclip className="h-[18px] w-[18px]" />
          </button>
          <div className="relative">
            <button className="og-btn h-9 w-9" title="Tools" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              <motion.span animate={{ rotate: menu ? 90 : 0 }} className="flex">
                <Ellipsis className="h-[18px] w-[18px]" />
              </motion.span>
            </button>
            <AnimatePresence>
              {menu && (
                <>
                  <motion.div className="fixed inset-0 z-30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" }}
                    animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" }}
                    transition={{ type: "spring", stiffness: 420, damping: 30 }}
                    style={{ transformOrigin: "bottom left" }}
                    className="og-panel absolute bottom-12 left-0 z-40 w-64 rounded-2xl p-1.5 shadow-2xl"
                  >
                    {tools.map((t, i) => (
                      <motion.button
                        key={t.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.025 }}
                        onClick={() => {
                          setMenu(false);
                          if (t.id === "upload") fileRef.current?.click();
                          else p.onTool(t.id);
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--hover)]"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_14px_-4px_var(--a1)]">{t.icon}</span>
                        <span className="flex-1">{t.label}</span>
                        <span className="text-[10px] text-[var(--faint)]">{t.hint}</span>
                      </motion.button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <button
            className={`og-btn h-9 gap-1.5 px-2.5 text-xs ${p.settings.internet ? "!text-[var(--a3)] bg-[var(--hover)]" : ""}`}
            title="Internet Explore mode"
            onClick={p.onToggleInternet}
          >
            <Globe className="h-[18px] w-[18px]" />
            <span className="hidden sm:inline">Internet</span>
          </button>
          <span className="flex-1" />
          <button
            className={`og-btn relative h-9 w-9 ${p.listening ? "!text-white" : ""}`}
            title={p.voiceMode ? "Voice chat is on" : "Voice input"}
            onClick={p.onMic}
            style={p.listening ? { background: "linear-gradient(135deg, var(--a2), var(--a1))" } : undefined}
          >
            {p.listening && <span className="absolute inset-0 animate-ping rounded-xl bg-[var(--a2)] opacity-30" />}
            <Mic className="relative h-[18px] w-[18px]" />
          </button>
          {p.running ? (
            <button onClick={p.onStop} className="og-primary h-10 w-10 !rounded-2xl" title="Stop">
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <motion.button whileTap={{ scale: 0.85, rotate: -12 }} onClick={p.onSend} disabled={!canSend} className="og-primary h-10 w-10 !rounded-2xl" title="Send">
              <Send className="h-[18px] w-[18px]" />
            </motion.button>
          )}
        </div>
      </div>
      {p.replyTo && p.replyTo.role === "assistant" && (
        <div className="sr-only">Replying to {getModel(p.replyTo.modelId)?.name}</div>
      )}
    </div>
  );
}
