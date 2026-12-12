"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Brain,
  Check,
  Database,
  EyeOff,
  Film,
  Footprints,
  Hand,
  History,
  Languages,
  Lightbulb,
  Maximize,
  Moon,
  Palette,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  UserRound,
  Users,
  Volume2,
  Wand,
  X,
} from "lucide-react";
import { CHAT_MODELS, IMAGE_MODELS, MODELS, VIDEO_MODELS } from "@/lib/models";
import { LANGUAGES, aiLanguage } from "@/lib/i18n";
import { ModelAvatar } from "./Avatars";
import { ErrorBoundary } from "./ErrorBoundary";
import { BehaviorSection } from "./settings/BehaviorSection";
import { Card, DataSection, FavoriteSection, HistorySection, ProfileSection, Row, Seg, Toggle } from "./settings/sections";
import { DEFAULT_SETTINGS, normalizeSettings, type AppUser, type ChatSummary, type GestureAction, type Gestures, type Settings, type TrashItem, type UiTheme } from "@/lib/types";

export const UI_THEMES: Array<{ id: UiTheme; name: string; desc: string; colors: string[]; light?: boolean }> = [
  { id: "nebula", name: "Nebula", desc: "Violet · pink · cyan glow", colors: ["#a855f7", "#ec4899", "#22d3ee"] },
  { id: "neon", name: "Neon Cyberpunk", desc: "Magenta & cyan grid", colors: ["#e021ff", "#00e5ff", "#7c3aed"] },
  { id: "space", name: "Dark Space", desc: "Deep cosmos indigo", colors: ["#6366f1", "#8b5cf6", "#38bdf8"] },
  { id: "matrix", name: "Matrix", desc: "Green code rain", colors: ["#22c55e", "#16a34a", "#a3e635"] },
  { id: "deepblue", name: "Deep Blue", desc: "Midnight ocean", colors: ["#2563eb", "#1d4ed8", "#22d3ee"] },
  { id: "cleanlight", name: "Clean Light", desc: "Bright & minimal", colors: ["#6366f1", "#a855f7", "#06b6d4"], light: true },
  { id: "aurora", name: "Aurora", desc: "Teal northern lights", colors: ["#14b8a6", "#8b5cf6", "#38bdf8"] },
  { id: "sakura", name: "Sakura Glass", desc: "Soft pink blossoms", colors: ["#f472b6", "#c084fc", "#fda4af"] },
  { id: "ocean", name: "Electric Ocean", desc: "Electric blue depths", colors: ["#3b82f6", "#6366f1", "#06b6d4"] },
  { id: "holo", name: "Holo Chrome", desc: "Iridescent pastel", colors: ["#a78bfa", "#f9a8d4", "#67e8f9"] },
  { id: "velvet", name: "Royal Velvet", desc: "Deep plum luxury", colors: ["#7e22ce", "#be185d", "#818cf8"] },
  { id: "galaxy", name: "Galaxy", desc: "Purple nebula swirl", colors: ["#7c3aed", "#db2777", "#2563eb"] },
  { id: "crimson", name: "Crimson Night", desc: "Ruby & rose", colors: ["#e11d48", "#be185d", "#f472b6"] },
  { id: "emerald", name: "Emerald", desc: "Fresh jade glow", colors: ["#10b981", "#14b8a6", "#a3e635"] },
  { id: "arctic", name: "Arctic Ice", desc: "Frozen sky blue", colors: ["#38bdf8", "#818cf8", "#a5f3fc"] },
  { id: "candy", name: "Candy Pop", desc: "Playful pastels", colors: ["#f472b6", "#a78bfa", "#34d399"] },
  { id: "mono", name: "Monochrome", desc: "Elegant greys", colors: ["#a3a3a3", "#737373", "#e5e5e5"] },
];

const GESTURE_ACTIONS: Array<[GestureAction, string]> = [
  ["none", "Nothing"],
  ["reply", "Quick reply"],
  ["favorite", "Add to favorites"],
  ["pin", "Pin message"],
  ["copy", "Copy text"],
  ["fullscreen", "Open full screen"],
  ["select", "Select message"],
  ["menu", "Context menu"],
  ["forward", "Forward message"],
  ["speak", "Read aloud"],
  ["delete", "Delete"],
];
const PERSONALITIES: Array<[string, string]> = [
  ["friends", "Friend"],
  ["teacher", "Teacher"],
  ["hacker", "Hacker"],
  ["funny", "Funny"],
  ["strict", "Strict"],
  ["loving", "Loving"],
  ["gaming", "Gaming"],
  ["coding", "Coding"],
];

export type Cat = "profile" | "data" | "themes" | "ai" | "behavior" | "gestures" | "top" | "history" | "privacy" | "models" | "guide" | "language" | "animation" | "favorite";
const CATS: Array<[Cat, string, ReactNode]> = [
  ["profile", "Profile", <UserRound key="a" className="h-4 w-4" />],
  ["data", "Database & Keys", <Database key="b" className="h-4 w-4" />],
  ["themes", "Themes", <Palette key="c" className="h-4 w-4" />],
  ["ai", "AI Modes", <Brain key="d" className="h-4 w-4" />],
  ["behavior", "Human Behavior", <Footprints key="hb" className="h-4 w-4" />],
  ["gestures", "Smart Gestures", <Hand key="e" className="h-4 w-4" />],
  ["top", "Top Town", <Maximize key="f" className="h-4 w-4" />],
  ["history", "History", <History key="g" className="h-4 w-4" />],
  ["privacy", "Privacy", <ShieldCheck key="h" className="h-4 w-4" />],
  ["models", "Models Allowed", <Users key="i" className="h-4 w-4" />],
  ["guide", "How it works", <Lightbulb key="j" className="h-4 w-4" />],
  ["language", "Language", <Languages key="k" className="h-4 w-4" />],
  ["animation", "Animation", <Wand key="l" className="h-4 w-4" />],
  ["favorite", "Favorite", <Star key="m" className="h-4 w-4" />],
];

interface Memory {
  id: number;
  content: string;
}
interface Props {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  memories: Memory[];
  onAddMemory: (text: string) => void;
  onDeleteMemory: (id?: number) => void;
  onClearChats: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  provider: string;
  user: AppUser | null;
  onUser: (u: AppUser) => void;
  chats: ChatSummary[];
  onOpenChat: (id: string) => void;
  onRestoreTrash: (t: TrashItem) => void;
  onDeleteData: () => void;
  toast: (t: string) => void;
  onAccountDone: (u: AppUser, settings: Record<string, unknown>, mode: "register" | "login") => void;
  startCat?: string | null;
  onStartUsed?: () => void;
}

const GUIDE: Array<[string, string]> = [
  ["Chat with 58 AIs", "Pick one AI in the header, or choose All Models so every AI answers. Type @Name to bring anyone in — AIs read and reply to each other."],
  ["Friends & group chats", "Use Find / Friends / Alerts in the left panel. Jarvis checks usernames on his server; friends can group-chat together with the AIs."],
  ["Create media", "Type /image-create, /video-create or just say “ek billi ki video bana do”. All 19 creator AIs each make a different version."],
  ["Code & websites", "Ask for a website — every code block gets Run, Copy and Explain. HTML + CSS + JS run together; Python runs in the browser."],
  ["Games", "Open Games in the left panel: you lead the AIs, they follow or unfollow you, remember every match and talk about it in chat."],
  ["Human Behavior", "Settings → Human Behavior: pick 140+ real-life behaviors (sleeping, school, doctor, market…) or turn on Daily life mode so every AI lives its own day."],
  ["Memory", "AIs remember facts about you and the games you played. Everything is saved on Jarvis's server — log in on any device and it's all back."],
  ["Stay signed in", "Once you sign in, Oggling AI remembers you on this device — no need to log in again when you come back."],
];

/** all category bodies live here so the ErrorBoundary around them catches anything that goes wrong */
function SettingsBody({ cat, p }: { cat: Cat; p: Props }) {
  const s: Settings = { ...DEFAULT_SETTINGS, ...normalizeSettings(p.settings) };
  const [persona, setPersona] = useState(s.persona);
  const [mem, setMem] = useState("");
  const squadList = Array.isArray(s.squad) && s.squad.length ? s.squad : CHAT_MODELS.map((m) => m.id);
  const blocked = Array.isArray(s.blocked) ? s.blocked : [];
  const memories = Array.isArray(p.memories) ? p.memories : [];
  const setGesture = (k: keyof Gestures, v: GestureAction) => p.update({ gestures: { ...s.gestures, [k]: v } });
  const setAnim = (k: keyof Settings["anim"], v: boolean) => p.update({ anim: { ...s.anim, [k]: v } });

  switch (cat) {
    case "profile":
      return <ProfileSection user={p.user} settings={s} update={p.update} onUser={p.onUser} onDeleteAccount={p.onDeleteAccount} onLogout={p.onLogout} toast={p.toast} onAccountDone={p.onAccountDone} />;
    case "data":
      return <DataSection />;
    case "history":
      return <HistorySection trash={Array.isArray(s.trash) ? s.trash : []} onRestore={p.onRestoreTrash} onEmptyTrash={() => p.update({ trash: [] })} onOpenChat={(id) => (p.onOpenChat(id), p.onClose())} onClear={p.onClearChats} />;
    case "favorite":
      return <FavoriteSection settings={s} update={p.update} chats={Array.isArray(p.chats) ? p.chats : []} onOpenChat={(id) => (p.onOpenChat(id), p.onClose())} onJump={(id) => (id && p.onOpenChat(id), p.onClose())} />;
    case "themes":
      return (
        <div className="grid gap-4">
          <Card icon={<Palette className="h-4 w-4" />} title={`Themes (${UI_THEMES.length})`} desc="Every theme recolours cards, glows and buttons">
            <Row label="Dark / Light mode">
              <button onClick={() => p.update({ theme: s.theme === "dark" ? "light" : "dark" })} className="relative flex h-9 w-[76px] items-center rounded-full bg-[var(--hover)] p-1" aria-label="Toggle dark mode">
                <span className={`og-ico h-7 w-7 rounded-full bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white transition-all ${s.theme === "light" ? "ml-auto" : ""}`}>{s.theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}</span>
              </button>
            </Row>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {UI_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => p.update({ uiTheme: t.id, ...(t.light ? { theme: "light" as const } : {}) })}
                  className={`relative overflow-hidden rounded-2xl border p-3 text-left transition ${s.uiTheme === t.id ? "border-[var(--a1)]" : "border-[var(--border)] hover:border-[var(--border-strong)]"}`}
                >
                  <div className="absolute inset-x-0 bottom-0 h-8 opacity-50" style={{ background: `linear-gradient(0deg, ${t.colors[0]}, transparent)` }} />
                  <div className="relative flex items-center gap-1">
                    {t.colors.map((c) => (
                      <span key={c} className="h-4 w-4 rounded-full ring-2 ring-black/20" style={{ background: c }} />
                    ))}
                    {s.uiTheme === t.id && <Check className="ml-auto h-4 w-4 text-[var(--a1)]" />}
                  </div>
                  <div className="relative mt-2 text-sm font-semibold">{t.name}</div>
                  <div className="relative text-[11px] text-[var(--faint)]">{t.desc}</div>
                </button>
              ))}
            </div>
          </Card>
          <Card icon={<Sparkles className="h-4 w-4" />} title="Chat card style">
            <Seg value={s.bubble} options={[["glow", "Glow"], ["glass", "Glassmorphism"], ["solid", "Solid"], ["outline", "Outline"], ["neu", "Neumorphism"], ["minimal", "Minimal"]]} onChange={(v) => p.update({ bubble: v })} />
          </Card>
          <Card icon={<Sparkles className="h-4 w-4" />} title="Typing panel style">
            <Seg value={s.composerStyle} options={[["rounded", "Rounded"], ["sharp", "Sharp"], ["neon", "Floating neon"]]} onChange={(v) => p.update({ composerStyle: v })} />
          </Card>
        </div>
      );
    case "ai":
      return (
        <div className="grid gap-4">
          <Card icon={<Brain className="h-4 w-4" />} title="AI Modes">
            <Row label="Thinking Mode" hint="Shows each AI's thought process before its reply">
              <Toggle on={s.thinking} onChange={(v) => p.update({ thinking: v })} />
            </Row>
            <Row label="AI personality">
              <select className="og-input h-9 px-2 text-sm" value={s.mode} onChange={(e) => p.update({ mode: e.target.value })}>
                {PERSONALITIES.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="All Model Answer In One Chat" hint="ON: every AI in your squad answers. OFF: only the selected model.">
              <Toggle on={s.allModels} onChange={(v) => p.update({ allModels: v })} />
            </Row>
            <Row label="AI ↔ AI conversation" hint="AIs read and reply to each other">
              <Toggle on={s.aiToAi} onChange={(v) => p.update({ aiToAi: v })} />
            </Row>
            <Row label="Conversation rounds">
              <Seg value={s.maxRounds} options={[[1, "1"], [3, "3"], [5, "5"], [10, "10"], [0, "∞"]]} onChange={(v) => p.update({ maxRounds: v })} />
            </Row>
            <Row label="AI can switch model itself">
              <Toggle on={s.autoSwitch} onChange={(v) => p.update({ autoSwitch: v })} />
            </Row>
            <Row label="Internet Explore mode">
              <Toggle on={s.internet} onChange={(v) => p.update({ internet: v })} />
            </Row>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span>
                  Group squad ({squadList.length}/{CHAT_MODELS.length})
                </span>
                <button className="text-xs text-[var(--a3)]" onClick={() => p.update({ squad: [] })}>
                  Select all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CHAT_MODELS.map((m) => {
                  const on = squadList.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      title={m.name}
                      onClick={() => {
                        const next = on ? squadList.filter((x) => x !== m.id) : [...squadList, m.id];
                        p.update({ squad: next.length === CHAT_MODELS.length || next.length === 0 ? [] : next });
                      }}
                      className={`rounded-full ${on ? "ring-2 ring-[var(--a1)]" : "opacity-35"}`}
                    >
                      <ModelAvatar id={m.id} size={30} still />
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
          <Card icon={<Sparkles className="h-4 w-4" />} title="Persona builder">
            <textarea className="og-input min-h-[80px] w-full resize-y p-3 text-sm" value={persona} onChange={(e) => setPersona(e.target.value)} placeholder="e.g. Act like a strict teacher who always gives homework" />
            <div className="flex gap-2">
              <button className="og-primary h-9 flex-1 text-sm" onClick={() => (p.update({ persona }), p.toast("Persona saved"))}>
                Save persona
              </button>
              {s.persona && (
                <button className="og-btn h-9 px-3 text-sm" onClick={() => (setPersona(""), p.update({ persona: "" }))}>
                  Clear
                </button>
              )}
            </div>
          </Card>
          <Card icon={<Brain className="h-4 w-4" />} title="Memory" desc="Saved on Jarvis's server — includes the games you played together">
            <Row label="AI memory" hint="AIs remember facts about you">
              <Toggle on={s.memoryOn} onChange={(v) => p.update({ memoryOn: v })} />
            </Row>
            <div className="flex gap-2">
              <input className="og-input h-9 flex-1 px-3 text-sm" value={mem} onChange={(e) => setMem(e.target.value)} placeholder="Add a memory, e.g. I love cricket" />
              <button className="og-primary og-ico h-9 w-9" onClick={() => (mem.trim() ? (p.onAddMemory(mem.trim()), setMem("")) : undefined)} aria-label="Add memory">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="grid max-h-44 gap-1 overflow-y-auto">
              {memories.length === 0 && <p className="text-xs text-[var(--faint)]">No memories yet.</p>}
              {memories.map((m) => (
                <div key={m.id} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-1.5 text-xs">
                  <Brain className="h-3.5 w-3.5 shrink-0 text-[var(--a1)]" />
                  <span className="flex-1">{String(m.content ?? "")}</span>
                  <button onClick={() => p.onDeleteMemory(m.id)} className="text-[var(--faint)] hover:text-rose-400" aria-label="Forget">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
          <Card icon={<Film className="h-4 w-4" />} title="Creator team" desc={`${VIDEO_MODELS.length + IMAGE_MODELS.length} creator AIs make videos & images`}>
            <Row label="Whole team creates & edits" hint="OFF: one AI only">
              <Toggle on={s.mediaTeams} onChange={(v) => p.update({ mediaTeams: v })} />
            </Row>
            <Row label="Auto-edit uploaded videos">
              <Toggle on={s.autoVideoEdit} onChange={(v) => p.update({ autoVideoEdit: v })} />
            </Row>
          </Card>
          <Card icon={<Volume2 className="h-4 w-4" />} title="Voice">
            <Row label="Speak AI replies aloud">
              <Toggle on={s.voiceReplies} onChange={(v) => p.update({ voiceReplies: v })} />
            </Row>
            <Row label="Enter to send" hint="Shift + Enter for a new line">
              <Toggle on={s.enterToSend} onChange={(v) => p.update({ enterToSend: v })} />
            </Row>
          </Card>
        </div>
      );
    case "behavior":
      return <BehaviorSection settings={s} update={p.update} />;
    case "gestures":
      return (
        <Card icon={<Hand className="h-4 w-4" />} title="Smart Gestures" desc="Works on text, image and video messages">
          {(
            [
              ["single", "Single click"],
              ["double", "Double click / double tap"],
              ["long", "Long press"],
              ["swipeLeft", "Swipe left"],
              ["swipeRight", "Swipe right"],
            ] as Array<[keyof Gestures, string]>
          ).map(([k, l]) => (
            <Row key={k} label={l}>
              <select className="og-input h-9 w-44 px-2 text-sm" value={s.gestures[k] ?? "none"} onChange={(e) => setGesture(k, e.target.value as GestureAction)}>
                {GESTURE_ACTIONS.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </Row>
          ))}
        </Card>
      );
    case "top":
      return (
        <Card icon={<Maximize className="h-4 w-4" />} title="Top Town" desc="Top-notch layout controls">
          <Row label="Focus mode" hint="Hides the sidebar for a full-screen chat">
            <Toggle on={s.focusMode} onChange={(v) => p.update({ focusMode: v })} />
          </Row>
          <Row label="Always on top header" hint="OFF: the header hides while you scroll down">
            <Toggle on={s.alwaysOnTop} onChange={(v) => p.update({ alwaysOnTop: v })} />
          </Row>
          <div>
            <div className="mb-1 flex justify-between text-sm">
              <span>Font size</span>
              <span className="text-[var(--a3)]">{s.fontPx}px</span>
            </div>
            <input type="range" min={12} max={22} value={s.fontPx} onChange={(e) => p.update({ fontPx: Number(e.target.value) })} className="w-full accent-[var(--a1)]" />
            <p className="og-msg mt-2 rounded-xl bg-[var(--hover)] px-3 py-2">The quick AI fox jumps over the lazy bot.</p>
          </div>
        </Card>
      );
    case "privacy":
      return (
        <Card icon={<ShieldCheck className="h-4 w-4" />} title="Privacy & security">
          <Row label="Incognito mode" hint="New chats aren't saved and nothing is memorised">
            <Toggle on={s.incognito} onChange={(v) => p.update({ incognito: v })} />
          </Row>
          <Row label="Blur sensitive content" hint="Images & videos stay blurred until you tap them">
            <Toggle on={s.blurMedia} onChange={(v) => p.update({ blurMedia: v })} />
          </Row>
          <button className="flex h-10 items-center gap-2 rounded-xl border border-rose-500/40 px-3 text-sm text-rose-400 transition hover:bg-rose-500/10" onClick={() => (confirm("Delete all your chats and memories? Your account stays.") ? p.onDeleteData() : undefined)}>
            <Trash2 className="h-4 w-4" /> Delete my data
          </button>
          <p className="flex items-center gap-2 text-[11px] text-[var(--faint)]">
            <EyeOff className="h-3.5 w-3.5" /> API keys never leave the server.
          </p>
        </Card>
      );
    case "models":
      return (
        <Card icon={<Users className="h-4 w-4" />} title="Models Allowed" desc="Unchecked AIs can't reply, can't be mentioned and can't read your chat">
          <div className="flex gap-2">
            <button className="og-chip px-3 py-1 text-xs" onClick={() => p.update({ blocked: [] })}>
              Allow all
            </button>
            <span className="text-xs text-[var(--faint)]">
              {MODELS.length - blocked.length}/{MODELS.length} allowed
            </span>
          </div>
          <div className="grid max-h-[55dvh] grid-cols-1 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
            {MODELS.map((m) => {
              const on = !blocked.includes(m.id);
              return (
                <label key={m.id} className={`flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 ${on ? "bg-[var(--hover)]" : "opacity-50"}`}>
                  <input type="checkbox" checked={on} onChange={() => p.update({ blocked: on ? [...blocked, m.id] : blocked.filter((x) => x !== m.id) })} className="h-4 w-4 accent-[var(--a1)]" />
                  <ModelAvatar id={m.id} size={26} still />
                  <span className="flex-1 truncate text-sm">{m.name}</span>
                  <span className="text-[10px] text-[var(--faint)]">{m.kind}</span>
                </label>
              );
            })}
          </div>
        </Card>
      );
    case "guide":
      return (
        <Card icon={<Lightbulb className="h-4 w-4" />} title="How Oggling AI works">
          {GUIDE.map(([h, d], i) => (
            <div key={h} className="flex gap-3 rounded-xl bg-[var(--hover)] p-3">
              <span className="og-ico h-7 w-7 shrink-0 rounded-lg bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-xs font-bold text-white">{i + 1}</span>
              <div>
                <div className="text-sm font-semibold">{h}</div>
                <div className="text-xs leading-relaxed text-[var(--muted)]">{d}</div>
              </div>
            </div>
          ))}
        </Card>
      );
    case "language":
      return (
        <Card icon={<Languages className="h-4 w-4" />} title="Language" desc="Changes the app text and the AI reply language">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LANGUAGES.map((l) => {
              const on = (s.uiLang || "en") === l.code;
              return (
                <label key={l.code} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 ${on ? "border-[var(--a1)] bg-[var(--hover)]" : "border-[var(--border)]"}`}>
                  <input type="radio" name="lang" checked={on} onChange={() => p.update({ uiLang: l.code, language: aiLanguage(l.code) })} className="accent-[var(--a1)]" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{l.native}</span>
                    <span className="block text-[10px] text-[var(--faint)]">{l.name}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </Card>
      );
    case "animation":
      return (
        <Card icon={<Wand className="h-4 w-4" />} title="Animation & visual effects" desc="Turn effects off if your phone feels slow">
          <Row label="Smooth typing animation">
            <Toggle on={s.anim.typing} onChange={(v) => setAnim("typing", v)} />
          </Row>
          <Row label="Message slide-in">
            <Toggle on={s.anim.slide} onChange={(v) => setAnim("slide", v)} />
          </Row>
          <Row label="Hover glow effects">
            <Toggle on={s.anim.glow} onChange={(v) => setAnim("glow", v)} />
          </Row>
          <Row label="Particle background">
            <Toggle on={s.anim.particles} onChange={(v) => setAnim("particles", v)} />
          </Row>
          <Row label="Typing speed">
            <Seg value={s.typing} options={[["smooth", "Smooth"], ["fast", "Fast"], ["instant", "Instant"]]} onChange={(v) => p.update({ typing: v })} />
          </Row>
          <Row label="Reduce all motion">
            <Toggle on={s.reduceMotion} onChange={(v) => p.update({ reduceMotion: v })} />
          </Row>
        </Card>
      );
  }
}

export default function SettingsPanel(p: Props) {
  const [cat, setCat] = useState<Cat>("profile");
  useEffect(() => {
    if (p.open && p.startCat && CATS.some(([id]) => id === p.startCat)) {
      setCat(p.startCat as Cat);
      p.onStartUsed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open, p.startCat]);

  return (
    <AnimatePresence>
      {p.open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/65" onClick={p.onClose} />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className="og-solid og-lite absolute bottom-0 right-0 top-0 flex w-full max-w-[880px] flex-col border-l border-[var(--border)]"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3 sm:px-5">
              <span className="og-ico h-9 w-9 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="flex-1 text-lg font-bold">
                <span className="og-text-grad">Settings</span>
              </h2>
              <button className="og-btn og-ico h-9 w-9" onClick={p.onClose} aria-label="Close settings">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--border)] p-2 sm:w-56 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r">
                {CATS.map(([id, label, icon]) => (
                  <button
                    key={id}
                    onClick={() => setCat(id)}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${cat === id ? "bg-[var(--hover)] text-[var(--text)] ring-1 ring-[color-mix(in_oklab,var(--a1)_45%,transparent)]" : "text-[var(--muted)] hover:bg-[var(--hover)]"}`}
                  >
                    <span className={`og-ico h-7 w-7 rounded-lg ${cat === id ? "bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white" : "bg-[var(--hover)]"}`}>{icon}</span>
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                ))}
              </nav>
              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                <ErrorBoundary resetKey={cat} label={`settings/${cat}`}>
                  <SettingsBody key={cat} cat={cat} p={p} />
                </ErrorBoundary>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
