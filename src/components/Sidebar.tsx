"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Archive, Bell, BookOpen, Bot, Gamepad2, History, MessageSquare, Plus, Search, Settings, Trash2, UserPlus, Users, X } from "lucide-react";
import { GAMES_2D, GAMES_3D, type GameEntry } from "./games/catalog";
import { BrandLogo, ModelAvatar, UserAvatar } from "./Avatars";
import { CHAT_MODELS, IMAGE_MODELS, VIDEO_MODELS, type ModelDef } from "@/lib/models";

const GROUPED: Array<string | ModelDef> = ["Chat AIs", ...CHAT_MODELS, "Creators · video", ...VIDEO_MODELS, "Creators · image", ...IMAGE_MODELS];
import type { AppUser, ChatSummary } from "@/lib/types";

export const TEMPLATES: Array<{ title: string; text: string }> = [
  { title: "Explain a Physics law", text: "Explain Newton's second law of motion like I'm a beginner, with a real-life example and a small practice question." },
  { title: "Write an essay", text: "Write a well-structured 500-word essay on the topic: " },
  { title: "Debug my code", text: "Find and fix the bugs in this code and explain what was wrong:\n\n```js\n\n```" },
  { title: "Build a website", text: "Make a modern responsive landing page website for: " },
  { title: "Summarize a chapter", text: "Summarize this chapter into key points and a short revision note:\n\n" },
  { title: "Quiz me", text: "Quiz me with 5 multiple-choice questions on: " },
  { title: "Solve a math problem", text: "Solve this step by step and explain each step: " },
  { title: "Make a study plan", text: "Create a 7-day study plan for my exam on: " },
  { title: "Translate", text: "Translate this into English and Urdu, keeping the tone natural: " },
  { title: "Write a story", text: "Write a short funny story where all of you AIs go on a trip together." },
  { title: "Python practice", text: "Write a Python program that prints the first 20 Fibonacci numbers and explain it." },
  { title: "Group debate", text: "@Jarvis @Solora @Sparco debate: is AI good or bad for students?" },
];

interface Props {
  open: boolean;
  onClose: () => void;
  chats: ChatSummary[];
  activeId: string | null;
  search: string;
  setSearch: (s: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
  onGames: () => void;
  onPlay: (gameId: string) => void;
  onSocial: (tab: "search" | "friends" | "alerts") => void;
  notifCount: number;
  onArchive?: (id: string) => void;
  onTemplate: (text: string) => void;
  onPickModel: (id: string) => void;
  user: AppUser | null;
  userName: string;
  onSettings: () => void;
  tabSignal: { tab: "history" | "prompts" | "agents" | "games"; focus: boolean; n: number };
}

function Panel(p: Props) {
  const [tab, setTab] = useState<"history" | "prompts" | "agents" | "games">("history");
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!p.tabSignal.n) return;
    setTab(p.tabSignal.tab);
    if (p.tabSignal.focus) setTimeout(() => searchRef.current?.focus(), 250);
  }, [p.tabSignal]);

  return (
    <div className="og-panel flex h-full w-[290px] flex-col border-y-0 border-l-0">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <BrandLogo size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-bold leading-tight">
            <span className="og-text-grad">Oggling</span> AI
          </div>
          <div className="text-[10px] font-semibold tracking-[0.28em] text-[var(--faint)]">OGGLING LLC</div>
        </div>
        <button className="og-btn h-8 w-8 lg:hidden" onClick={p.onClose} aria-label="Close sidebar">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="px-3">
        <div className="flex gap-2">
          <button onClick={p.onNew} className="og-primary h-11 min-w-0 flex-1">
            <Plus className="h-5 w-5" /> New chat
          </button>
          <motion.button whileTap={{ scale: 0.94 }} onClick={p.onGames} className="og-chip h-11 shrink-0 gap-1.5 px-3 text-sm font-semibold !text-[var(--text)]" title="Game Mode">
            <Gamepad2 className="h-5 w-5 text-[var(--a3)]" /> Games
          </motion.button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <button onClick={() => p.onSocial("search")} className="og-chip h-9 justify-center gap-1 text-[11px] font-semibold !text-[var(--text)]" title="Add friend by username or email">
            <UserPlus className="h-3.5 w-3.5 text-[var(--a3)]" /> Add friend
          </button>
          <button onClick={() => p.onSocial("friends")} className="og-chip h-9 justify-center gap-1 text-[11px] font-semibold !text-[var(--text)]" title="Friends">
            <Users className="h-3.5 w-3.5 text-[var(--a3)]" /> Friends
          </button>
          <button onClick={() => p.onSocial("alerts")} className="og-chip relative h-9 justify-center gap-1 text-[11px] font-semibold !text-[var(--text)]" title="Notifications">
            <Bell className="h-3.5 w-3.5 text-[var(--a3)]" /> Alerts
            {p.notifCount > 0 && <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-[var(--a2)] px-1 text-center text-[10px] font-bold leading-[18px] text-white">{p.notifCount > 99 ? "99+" : p.notifCount}</span>}
          </button>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--faint)]" />
          <input ref={searchRef} value={p.search} onChange={(e) => { p.setSearch(e.target.value); setTab("history"); }} placeholder="Search chat history…" className="og-input h-10 w-full pl-9 pr-3 text-sm" />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-[var(--hover)] p-1 text-[11px]">
          {(
            [
              ["history", "History", <History key="h" className="h-3.5 w-3.5" />],
              ["prompts", "Prompts", <BookOpen key="p" className="h-3.5 w-3.5" />],
              ["agents", "Agents", <Bot key="a" className="h-3.5 w-3.5" />],
              ["games", "Games", <Gamepad2 key="g" className="h-3.5 w-3.5" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button key={id} onClick={() => setTab(id)} className={`relative flex items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 transition ${tab === id ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
              {tab === id && <motion.span layoutId="og-tab" className="absolute inset-0 rounded-lg bg-[var(--card)] shadow" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
              <span className="relative flex flex-col items-center gap-0.5 leading-none">
                {icon}
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <AnimatePresence mode="wait">
          {tab === "history" && (
            <motion.div key="h" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
              {p.chats.length === 0 && <p className="px-3 py-6 text-center text-xs text-[var(--faint)]">{p.search ? "No chats match your search." : "No chats yet — say hi!"}</p>}
              {p.chats.map((c) => (
                <div key={c.id} className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm transition ${c.id === p.activeId ? "bg-[var(--hover)] text-[var(--text)]" : "text-[var(--muted)] hover:bg-[var(--hover)]"}`}>
                  {c.isGroup ? <Users className="h-4 w-4 shrink-0 text-[var(--a3)]" /> : <MessageSquare className="h-4 w-4 shrink-0 opacity-60" />}
                  <button className="min-w-0 flex-1 truncate text-left" onClick={() => p.onSelect(c.id)}>
                    {c.title}
                  </button>
                  {p.onArchive && (
                    <button title="Archive chat" onClick={() => p.onArchive?.(c.id)} className="rounded-md p-1 text-[var(--faint)] opacity-100 transition hover:text-[var(--a3)] sm:opacity-0 sm:group-hover:opacity-100">
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button title="Delete chat" onClick={() => p.onDelete(c.id)} className="rounded-md p-1 text-[var(--faint)] opacity-100 transition hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {p.chats.length > 0 && !p.search && (
                <button onClick={p.onDeleteAll} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs text-[var(--faint)] transition hover:bg-rose-500/10 hover:text-rose-400">
                  <Trash2 className="h-3.5 w-3.5" /> Delete all history
                </button>
              )}
            </motion.div>
          )}
          {tab === "prompts" && (
            <motion.div key="p" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="grid gap-1.5">
              {TEMPLATES.map((t) => (
                <button key={t.title} onClick={() => p.onTemplate(t.text)} className="rounded-xl border border-[var(--border)] bg-[var(--card2)] px-3 py-2 text-left transition hover:border-[var(--border-strong)]">
                  <div className="text-sm font-medium">{t.title}</div>
                  <div className="line-clamp-1 text-[11px] text-[var(--faint)]">{t.text}</div>
                </button>
              ))}
            </motion.div>
          )}
          {tab === "agents" && (
            <motion.div key="a" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="grid gap-0.5">
              {GROUPED.map((m) =>
                typeof m === "string" ? (
                  <div key={m} className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">
                    {m}
                  </div>
                ) : (
                <button key={m.id} onClick={() => p.onPickModel(m.id)} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-[var(--hover)]">
                  <ModelAvatar id={m.id} size={32} still />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      {m.name}
                      <span className={`h-1.5 w-1.5 rounded-full ${m.gender === "girl" ? "bg-pink-400" : "bg-sky-400"}`} />
                    </span>
                    <span className="block truncate text-[11px] text-[var(--faint)]">{m.tagline}</span>
                  </span>
                </button>
              ))}
            </motion.div>
          )}
          {tab === "games" && (
            <motion.div key="g" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="grid gap-0.5">
              <button onClick={p.onGames} className="og-card mb-1 flex items-center gap-3 p-3 text-left">
                <span className="og-ico h-10 w-10 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_20px_-6px_var(--a1)]">
                  <Gamepad2 className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">Game Mode</span>
                  <span className="block text-[11px] text-[var(--faint)]">
                    {GAMES_2D.length} 2D · {GAMES_3D.length} 3D games · AIs report results in chat
                  </span>
                </span>
              </button>
              {(
                [
                  ["2D games", GAMES_2D],
                  ["3D games", GAMES_3D],
                ] as Array<[string, GameEntry[]]>
              ).map(([label, list]) => (
                <div key={label}>
                  <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">{label}</div>
                  {list.map((g) => (
                    <button key={g.id} onClick={() => p.onPlay(g.id)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-[var(--hover)]">
                      <span className={`og-ico h-8 w-8 shrink-0 rounded-lg bg-gradient-to-br ${g.grad} text-white [&>svg]:h-4 [&>svg]:w-4`}>{g.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{g.title}</span>
                        <span className="block truncate text-[11px] text-[var(--faint)]">{g.desc}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2.5 border-t border-[var(--border)] p-3">
        <UserAvatar name={p.userName} src={p.user?.avatar} size={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{p.userName}</div>
          <div className="truncate text-[11px] text-[var(--faint)]">{p.user?.username ? `@${p.user.username}${p.user.email ? ` · ${p.user.email}` : ""}` : "Guest mode · free & unlimited"}</div>
        </div>
        <button className="og-btn h-9 w-9" onClick={p.onSettings} title="Settings">
          <Settings className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}

export default function Sidebar(p: Props) {
  return (
    <>
      <AnimatePresence initial={false}>
        {p.open && (
          <motion.aside
            key="desk"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 290, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="relative z-20 hidden h-full shrink-0 overflow-hidden lg:block"
          >
            <Panel {...p} />
          </motion.aside>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {p.open && (
          <motion.div key="mob" className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={p.onClose} />
            <motion.div initial={{ x: -310 }} animate={{ x: 0 }} exit={{ x: -310 }} transition={{ type: "spring", stiffness: 300, damping: 32 }} className="relative h-full w-[290px]">
              <Panel {...p} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
