"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, Code, Copy, EyeOff, FileText, Footprints, Gamepad2, History as HistoryIcon, ShieldCheck, Image as ImageIcon, Moon, PanelLeft, Plus, Settings as SettingsIcon, Star, Sun, Swords, Trash2, Upload, X } from "lucide-react";
import Intro from "./Intro";
import dynamic from "next/dynamic";
import { ContextMenu, Lightbox, Particles, Toast } from "./Overlays";
import SocialPanel, { type SocialTab } from "./Social";
import { behaviorFor, behaviorSummary } from "@/lib/behaviors";
import { ErrorBoundary } from "./ErrorBoundary";
import type { GameEndReport } from "./games/GameHub";
import { t as tr } from "@/lib/i18n";

const GameHub = dynamic(() => import("./games/GameHub"), { ssr: false });
import Sidebar from "./Sidebar";
import Composer, { type Tool } from "./Composer";
import SettingsPanel from "./SettingsPanel";
import { MessageCard } from "./MessageCard";
import { BrandLogo, ModelAvatar } from "./Avatars";
import { CreatorModal, DebateModal, Modal, ModelPicker, TaskModal, type CreatorKind } from "./Modals";
import JarvisAuth, { type AuthHow, type AuthStart, type EditField } from "./JarvisAuth";
import { CHAT_MODELS, CREATOR_MODELS, MODELS, findMentions, getModel } from "@/lib/models";
import { api, compressImage, exportPdf, exportTxt, extractCodeBlocks, parseDirectives, queueImage, readAsText, setToken, speakerName, streamText, uid, videoFrames } from "@/lib/client";
import { editUserVideo, renderCreatorVideo, type Board, type EditPlan } from "@/lib/media";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type AppUser,
  type Attachment,
  type ChatMessage,
  type ChatSummary,
  type ChatTask,
  type MessageMeta,
  type SearchResult,
  type Settings,
  type WireMessage,
  type GestureAction,
  type TrashItem,
} from "@/lib/types";

type ReplyMeta = NonNullable<MessageMeta["replyTo"]>;
interface Memory {
  id: number;
  content: string;
}
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

interface RunOpts {
  modelId: string;
  participants: string[];
  task?: ChatTask | null;
  sources?: SearchResult[];
  showSources?: boolean;
  replyTo?: ReplyMeta;
  replaceId?: string;
  label?: string;
  mode?: string;
  long?: boolean;
}

/** "change my password", "mera username change karo" … → Jarvis's account desk (passwords never go into chat) */
function detectAccountIntent(text: string): AuthStart | null {
  const t = text.toLowerCase().trim();
  if (!t || t.length > 140 || /```/.test(t)) return null;
  if (/\b(function|variable|class|file|code|html|css|python|javascript|component|column|table|database|folder)\b/.test(t)) return null;
  const verb = /\b(change|chnage|update|reset|edit|modify|set|new|badal\w*|tabdeel|bdl\w*)\b/.test(t);
  if (!verb) return null;
  const personal = /\b(my|mera|meri|mere|apna|apni|apne|account|mujhe)\b/.test(t) || /\b(karo|kardo|krdo|karna|krna|kar do|kr do|karni|krni|chahta|chahti|chahiye|please|plz)\b/.test(t) || t.split(/\s+/).length <= 5;
  if (!personal) return null;
  const fields: EditField[] = [];
  if (/\buser\s?name\b/.test(t)) fields.push("username");
  if (/\bpass\s?words?\b|\bpaswor[dt]\b|\bpasword\b/.test(t)) fields.push("password");
  if (/\be-?mail\b|\bgmail\b/.test(t)) fields.push("email");
  if (/\b(name|naam|nam)\b/.test(t.replace(/user\s?name/g, ""))) fields.push("name");
  if (!fields.length) return null;
  return fields.length > 1 ? "edit" : (`edit-${fields[0]}` as AuthStart);
}

export default function ChatApp() {
  const [boot, setBoot] = useState<"loading" | "intro" | "app">("loading");
  const [user, setUser] = useState<AppUser | null>(null);
  const [existing, setExisting] = useState<AppUser | null>(null);
  const [remembered, setRemembered] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [search, setSearch] = useState("");
  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selected, setSelected] = useState("jarvis");
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [analyzing, setAnalyzing] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [running, setRunning] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [debate, setDebate] = useState({ open: false, topic: "" });
  const [task, setTask] = useState({ open: false, goal: "" });
  const [creator, setCreator] = useState<{ open: boolean; kind: CreatorKind }>({ open: false, kind: "image" });
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [tabSignal, setTabSignal] = useState<{ tab: "history" | "prompts" | "agents" | "games"; focus: boolean; n: number }>({ tab: "history", focus: false, n: 0 });
  const [focusSignal, setFocusSignal] = useState(0);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [gameStart, setGameStart] = useState<string | null>(null);
  const [members, setMembers] = useState<Array<{ id: string; name: string; username: string | null; avatar: string | null; role: string }>>([]);
  const membersRef = useRef(members);
  membersRef.current = members;
  const [social, setSocial] = useState<{ open: boolean; tab: SocialTab }>({ open: false, tab: "search" });
  const [notifCount, setNotifCount] = useState(0);
  const notifPrev = useRef(0);
  const [settingsCat, setSettingsCat] = useState<string | null>(null);
  const [desk, setDesk] = useState<AuthStart | null>(null);
  const openChatRef = useRef<(id: string) => void>(() => {});
  const deletedRef = useRef(new Set<string>());
  const reportChain = useRef<Promise<void>>(Promise.resolve());
  const searchRef = useRef("");
  const [toastMsg, setToastMsg] = useState("");
  const [menuFor, setMenuFor] = useState<ChatMessage | null>(null);
  const [lightbox, setLightbox] = useState<{ images?: string[]; video?: string; text?: string; title?: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [headerHidden, setHeaderHidden] = useState(false);
  const lastTopRef = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToastRef = useRef<(t: string) => void>(() => {});

  const settingsRef = useRef(settings);
  const messagesRef = useRef<ChatMessage[]>([]);
  const attRef = useRef<Attachment[]>([]);
  const chatIdRef = useRef<string | null>(null);
  const selectedRef = useRef(selected);
  const userRef = useRef<AppUser | null>(null);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  const stickRef = useRef(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(new Map<string, Promise<void>>());
  const voiceModeRef = useRef(false);
  const speakNextRef = useRef(false);
  const recRef = useRef<SpeechRec | null>(null);
  const sendRef = useRef<(t?: string) => void>(() => {});
  const renderChainRef = useRef<Promise<unknown>>(Promise.resolve());

  settingsRef.current = settings;
  searchRef.current = search;
  userRef.current = user;
  voiceModeRef.current = voiceMode;
  const userName = settings.userName || user?.name || "Friend";
  const uname = () => settingsRef.current.userName || userRef.current?.name || "Friend";

  /* ---------------- state helpers ---------------- */
  const commit = (next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  };
  const addMsg = (m: ChatMessage) => commit([...messagesRef.current, m]);
  const patchMsg = (id: string, patch: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) =>
    commit(messagesRef.current.map((m) => (m.id === id ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) } : m)));
  const removeMsg = (id: string) => commit(messagesRef.current.filter((m) => m.id !== id));
  const commitAtt = (next: Attachment[]) => {
    attRef.current = next;
    setAttachments(next);
  };
  const notice = (text: string) => addMsg({ id: uid(), role: "system", content: text, meta: { kind: "notice" }, createdAt: nowIso() });
  const toReplyMeta = (m: ChatMessage): ReplyMeta => ({ id: m.id, name: speakerName(m, uname()), text: m.content.slice(0, 300) });
  const mkUser = (content: string, meta: MessageMeta = {}): ChatMessage => ({
    id: uid(),
    role: "user",
    content,
    meta: userRef.current ? { ...meta, author: { id: userRef.current.id, name: uname(), username: userRef.current.username ?? undefined } } : meta,
    createdAt: nowIso(),
  });
  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);

  /* ---------------- boot ---------------- */
  useEffect(() => {
    let local: Partial<Settings> = {};
    try {
      local = JSON.parse(localStorage.getItem("og_settings") || "{}");
    } catch {
      /* ignore */
    }
    const sel = localStorage.getItem("og_selected");
    if (sel && getModel(sel)) setSelected(sel);
    setSidebarOpen(window.innerWidth >= 1024);
    (async () => {
      const tk = new URLSearchParams(window.location.search).get("transfer");
      if (tk) {
        window.history.replaceState(null, "", window.location.pathname);
        try {
          const r = await fetch("/api/transfer", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: tk }) });
          const j = (await r.json()) as { user?: AppUser; settings?: Partial<Settings>; token?: string };
          if (j.user) {
            setToken(j.token);
            localStorage.setItem("og_remember", "1");
            setSettings({ ...DEFAULT_SETTINGS, ...normalizeSettings(local), ...normalizeSettings(j.settings) });
            setExisting(j.user);
            setRemembered(true);
            setBoot("intro");
            return;
          }
        } catch {
          /* fall through to normal sign-in */
        }
      }
      try {
        const j = await api<{ user: AppUser | null; settings?: Partial<Settings> }>("/api/auth");
        setSettings({ ...DEFAULT_SETTINGS, ...normalizeSettings(local), ...normalizeSettings(j.settings) });
        setExisting(j.user);
        setRemembered(localStorage.getItem("og_remember") === "1");
      } catch {
        setSettings({ ...DEFAULT_SETTINGS, ...normalizeSettings(local) });
      }
      setBoot("intro");
    })();
  }, []);

  useEffect(() => {
    const d = document.documentElement;
    d.classList.toggle("dark", settings.theme === "dark");
    d.classList.toggle("light", settings.theme === "light");
    d.dataset.ui = settings.uiTheme;
    d.dataset.bubble = settings.bubble;
    d.dataset.composer = settings.composerStyle ?? "rounded";
    d.dataset.slide = settings.anim?.slide === false ? "off" : "on";
    d.dataset.glow = settings.anim?.glow === false ? "off" : "on";
    d.dataset.blur = settings.blurMedia ? "on" : "off";
    d.style.setProperty("--msg-font", `${settings.fontPx || 15}px`);
    if (settings.reduceMotion) d.dataset.motion = "reduce";
    else delete d.dataset.motion;
    localStorage.setItem("og_settings", JSON.stringify(settings));
    if (boot !== "app") return;
    const t = setTimeout(() => {
      fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings }) }).catch(() => {});
    }, 900);
    return () => clearTimeout(t);
  }, [settings, boot]);

  useEffect(() => {
    selectedRef.current = selected;
    localStorage.setItem("og_selected", selected);
    if (settingsRef.current.selectedModel !== selected) update({ selectedModel: selected });
  }, [selected]);

  const loadChats = useCallback(async (q = "") => {
    try {
      const j = await api<{ chats: Array<{ id: string; title: string; updatedAt: string }> }>(`/api/chats${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      const list: ChatSummary[] = j.chats.map((c) => ({ id: c.id, title: c.title, updatedAt: String(c.updatedAt), isGroup: Boolean((c as { isGroup?: boolean }).isGroup) }));
      setChats(list);
      return list;
    } catch {
      return [] as ChatSummary[];
    }
  }, []);
  const loadMemories = useCallback(async () => {
    try {
      const j = await api<{ memories: Memory[] }>("/api/memories");
      setMemories(j.memories);
    } catch {
      /* ignore */
    }
  }, []);

  const onIntroDone = useCallback(
    (u: AppUser, srv: Record<string, unknown>, how: AuthHow = "auto") => {
      setUser(u);
      userRef.current = u;
      setSettings((s) => {
        const merged = { ...s, ...normalizeSettings(srv) };
        return { ...merged, userName: merged.userName || u.name };
      });
      const sm = normalizeSettings(srv).selectedModel ?? settingsRef.current.selectedModel;
      if (sm && getModel(sm)) setSelected(sm);
      setBoot("app");
      void loadChats().then((list) => {
        if ((how === "login" || how === "qr" || how === "reset") && list.length) {
          openChatRef.current(list[0].id);
          showToastRef.current(`Welcome back! Restored ${list.length} chat${list.length === 1 ? "" : "s"} — continue where you left off`);
        }
      });
      loadMemories();
    },
    [loadChats, loadMemories],
  );

  useEffect(() => {
    if (boot !== "app") return;
    const t = setTimeout(() => loadChats(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search, boot, loadChats]);

  /* ---------------- multi-device sync ---------------- */
  useEffect(() => {
    if (boot !== "app") return;
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible" || runningRef.current || settingsRef.current.incognito) return;
      busy = true;
      try {
        await loadChats(searchRef.current.trim());
        const cid = chatIdRef.current;
        if (!cid) return;
        const j = await api<{ messages: ChatMessage[] }>(`/api/chats/${cid}`).catch(() => null);
        if (!j || !Array.isArray(j.messages) || chatIdRef.current !== cid || runningRef.current) return;
        const have = new Set(messagesRef.current.map((m) => m.id));
        const fresh = j.messages
          .filter((m) => !have.has(m.id) && !deletedRef.current.has(m.id))
          .map((m) => ({ ...m, createdAt: new Date(m.createdAt).toISOString(), meta: m.meta ?? {} }));
        if (fresh.length) commit([...messagesRef.current, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      } finally {
        busy = false;
      }
    };
    const iv = window.setInterval(() => void tick(), 4000);
    const onVis = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boot, loadChats]);

  /* ---------------- notifications ---------------- */
  const refreshNotifs = useCallback(async () => {
    try {
      const r = await api<{ unread: number }>("/api/notifications");
      const n = Number(r.unread) || 0;
      if (n > notifPrev.current) void loadChats(searchRef.current.trim());
      notifPrev.current = n;
      setNotifCount(n);
    } catch {
      /* ignore */
    }
  }, [loadChats]);
  useEffect(() => {
    if (boot !== "app") return;
    void refreshNotifs();
    const iv = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshNotifs();
    }, 20000);
    return () => window.clearInterval(iv);
  }, [boot, refreshNotifs]);

  /* ---------------- everything is saved on Jarvis's server (flush when leaving) ---------------- */
  useEffect(() => {
    if (boot !== "app") return;
    const flush = () => {
      if (document.visibilityState !== "hidden") return;
      const body = JSON.stringify({ settings: settingsRef.current });
      fetch("/api/me", { method: "PATCH", keepalive: body.length < 60000, headers: { "Content-Type": "application/json" }, body }).catch(() => {});
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [boot]);

  /* ---------------- pause heavy background effects behind full-screen panels ---------------- */
  useEffect(() => {
    document.documentElement.dataset.overlay = settingsOpen || social.open || gamesOpen ? "on" : "";
  }, [settingsOpen, social.open, gamesOpen]);

  /* ---------------- scrolling ---------------- */
  const scrollToBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const el = scrollRef.current;
      if (el && stickRef.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [boot]);
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    setAtBottom(near);
    if (near) stickRef.current = true;
    const dy = el.scrollTop - lastTopRef.current;
    lastTopRef.current = el.scrollTop;
    if (!settingsRef.current.alwaysOnTop && Math.abs(dy) > 6) setHeaderHidden(dy > 0 && el.scrollTop > 80);
  };
  const pauseScroll = () => {
    if (runningRef.current) stickRef.current = false;
  };

  /* ---------------- persistence ---------------- */
  const ensureChat = async (title: string) => {
    if (chatIdRef.current) return chatIdRef.current;
    const id = uid();
    chatIdRef.current = id;
    setChatId(id);
    if (settingsRef.current.incognito) return id;
    const t = title.replace(/\s+/g, " ").trim().slice(0, 60) || "New chat";
    setChats((c) => [{ id, title: t, updatedAt: nowIso() }, ...c]);
    await fetch("/api/chats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, title: t }) }).catch(() => {});
    return id;
  };
  const persist = (msgs: ChatMessage[]) => {
    const cid = chatIdRef.current;
    if (!cid || !msgs.length || settingsRef.current.incognito) return;
    fetch(`/api/chats/${cid}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: msgs.map((m) => ({ ...m, streaming: undefined })) }),
    }).catch(() => {});
  };

  /* ---------------- run control ---------------- */
  const beginRun = () => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    runningRef.current = true;
    setRunning(true);
    stickRef.current = true;
    return runIdRef.current;
  };
  const endRun = (run: number) => {
    if (runIdRef.current !== run) return;
    runningRef.current = false;
    setRunning(false);
    speakNextRef.current = false;
    if (voiceModeRef.current && !window.speechSynthesis?.speaking) setTimeout(() => startListening(), 400);
  };
  const stop = () => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    runningRef.current = false;
    setRunning(false);
    const partial = messagesRef.current.filter((m) => m.streaming && (m.content || m.meta.images?.length)).map((m) => ({ ...m, streaming: false }));
    const left = messagesRef.current.filter((m) => !(m.streaming && !m.content && !m.meta.images?.length));
    commit(left.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
    persist(partial);
  };

  /* ---------------- context ---------------- */
  const wireHistory = (msgs: ChatMessage[], uptoId?: string, long = false): WireMessage[] => {
    let list = msgs.filter((m) => m.id !== uptoId || !uptoId);
    if (uptoId) {
      const idx = msgs.findIndex((m) => m.id === uptoId);
      if (idx >= 0) list = msgs.slice(0, idx);
    }
    list = list.filter((m) => !(m.role === "assistant" && m.modelId && settingsRef.current.blocked.includes(m.modelId))).filter((m) => !m.streaming && (m.content || m.meta.attachments?.length || m.meta.images?.length || m.meta.video)).slice(-26);
    let lastUser = -1;
    list.forEach((m, i) => {
      if (m.role === "user") lastUser = i;
    });
    return list.map((m, i) => {
      const notes: string[] = [];
      for (const a of m.meta.attachments ?? []) {
        if (a.kind === "image") notes.push(`[${m.role === "user" ? uname() : "AI"} attached an image "${a.name}"${a.description ? ` — it shows: ${a.description}` : ""}]`);
        else if (a.kind === "video") notes.push(`[Attached video "${a.name}"${a.description ? ` — what happens in it: ${a.description}` : ""}]`);
        else notes.push(`[Attached document "${a.name}" — its text is in the documents section]`);
      }
      if (m.meta.images?.length) notes.push(`[${m.meta.images.length} AI-generated image(s) shown here]`);
      if (m.meta.video) notes.push("[An AI-made video is shown here]");
      if (m.meta.file) notes.push(`[File created: ${m.meta.file.name}]`);
      const prefix = m.meta.replyTo ? `(replying to ${m.meta.replyTo.name}: "${m.meta.replyTo.text.slice(0, 160)}") ` : "";
      const max = long ? 14000 : m.role === "user" ? 6000 : 1600;
      const images =
        i === lastUser
          ? (m.meta.attachments ?? []).flatMap((a) => (a.kind === "image" && a.dataUrl ? [a.dataUrl] : a.kind === "video" ? (a.frames ?? []).slice(0, 3) : []))
          : [];
      return { role: m.role, modelId: m.modelId, author: m.role === "user" && m.meta.author && m.meta.author.id !== userRef.current?.id ? m.meta.author.name : undefined, content: prefix + m.content.replace(/<reasoning>[\s\S]*?(<\/reasoning>|$)/g, "").trim().slice(0, max), notes: notes.join("\n") || undefined, images: images.length ? images : undefined };
    });
  };
  const collectDocs = () => {
    const docs = messagesRef.current.flatMap((m) => (m.meta.attachments ?? []).filter((a) => a.text)).slice(-3);
    if (!docs.length) return undefined;
    const per = Math.floor(24000 / docs.length);
    return docs.map((a) => `### ${a.name}\n${(a.text ?? "").slice(0, per)}`).join("\n\n");
  };

  /* ---------------- voice ---------------- */
  const speak = (m: ChatMessage) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const text = m.content
      .replace(/<reasoning>[\s\S]*?(<\/reasoning>|$)/g, " ")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[#*_`>|[\]()~]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1400);
    if (!text) return;
    const u = new SpeechSynthesisUtterance(text);
    const girl = getModel(m.modelId)?.gender === "girl";
    const voices = window.speechSynthesis.getVoices();
    const v = girl
      ? voices.find((x) => /female|zira|samantha|victoria|karen|aria|jenny|heera|susan/i.test(x.name))
      : voices.find((x) => /(\bmale\b|david|daniel|alex|guy|ravi|fred)/i.test(x.name) && !/female/i.test(x.name));
    if (v) u.voice = v;
    u.pitch = girl ? 1.2 : 0.92;
    u.rate = 1.03;
    u.onend = () => {
      if (voiceModeRef.current && !runningRef.current && !window.speechSynthesis.pending) startListening();
    };
    window.speechSynthesis.speak(u);
  };

  function startListening() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!SR) {
      notice("Voice input isn't supported in this browser — try Chrome or Edge.");
      setVoiceMode(false);
      return;
    }
    try {
      recRef.current?.abort();
    } catch {
      /* ignore */
    }
    const rec = new SR();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setInput((finalText + interim).trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      const t = finalText.trim();
      if (t) {
        speakNextRef.current = true;
        sendRef.current(t);
      }
    };
    recRef.current = rec;
    window.speechSynthesis?.cancel();
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }

  /* ---------------- core: one AI reply ---------------- */
  const runAI = async (o: RunOpts): Promise<ChatMessage | null> => {
    const run = runIdRef.current;
    const s = settingsRef.current;
    const id = o.replaceId ?? uid();
    const bw = behaviorFor(s, o.modelId);
    const bsum = behaviorSummary(bw);
    const meta: MessageMeta = {
      mode: o.mode ?? s.mode,
      replyTo: o.replyTo,
      label: o.label ?? bsum?.name,
      status: bsum ? `${getModel(o.modelId)?.name ?? "AI"} ${bsum.status}…` : undefined,
      kind: o.task?.type === "debate" ? "debate" : o.task?.type === "build" ? "task" : o.sources ? "search" : undefined,
      sources: o.showSources && o.sources?.length ? o.sources : undefined,
    };
    const base: ChatMessage = { id, role: "assistant", modelId: o.modelId, content: "", meta, createdAt: nowIso(), streaming: true };
    if (o.replaceId && messagesRef.current.some((m) => m.id === id)) patchMsg(id, base);
    else addMsg(base);
    if (bsum && s.behaviorRealism !== false && bsum.delay > 0) {
      await sleep(Math.min(3000, bsum.delay));
      if (runIdRef.current !== run) return null;
    }
    try {
      const { text, route } = await streamText(
        "/api/chat",
        {
          modelId: o.modelId,
          history: wireHistory(messagesRef.current, id, o.long),
          userName: uname(),
          mode: meta.mode,
          persona: s.persona,
          language: s.language,
          participants: o.participants,
          replyTo: o.replyTo ? { name: o.replyTo.name, text: o.replyTo.text } : null,
          task: o.task ?? null,
          autoSwitch: s.autoSwitch && !s.allModels,
          sources: o.sources,
          docs: collectDocs(),
          memoryOn: s.memoryOn && !s.incognito,
          long: o.long,
          thinking: s.thinking,
          behavior: bw,
          humans: membersRef.current.filter((x) => x.id !== userRef.current?.id).map((x) => x.name),
        },
        (visible) => {
          if (runIdRef.current === run) patchMsg(id, { content: parseDirectives(visible).clean });
        },
        abortRef.current?.signal,
      );
      if (runIdRef.current !== run) return null;
      const { clean, remember, switchTo } = parseDirectives(text);
      const finalMeta: MessageMeta = { ...meta, status: undefined, mentions: findMentions(clean).filter((x) => x !== o.modelId), route, switchedTo: switchTo };
      const final: ChatMessage = { ...base, content: clean, streaming: false, meta: finalMeta };
      patchMsg(id, { content: clean, streaming: false, meta: finalMeta });
      persist([final]);
      if (remember.length && s.memoryOn && !s.incognito) {
        api<{ memories: Memory[] }>("/api/memories", { method: "POST", json: { facts: remember } })
          .then((r) => setMemories(r.memories))
          .catch(() => {});
      }
      if (s.voiceReplies || voiceModeRef.current || speakNextRef.current) speak(final);
      return final;
    } catch {
      const cur = messagesRef.current.find((m) => m.id === id);
      if (cur && !cur.content) removeMsg(id);
      else if (cur) {
        patchMsg(id, { streaming: false });
        persist([{ ...cur, streaming: false }]);
      }
      return null;
    }
  };

  const streamInto = async (id: string, modelId: string, t: ChatTask, run: number, suffix = "") => {
    const s = settingsRef.current;
    try {
      const { text, route } = await streamText(
        "/api/chat",
        { modelId, history: wireHistory(messagesRef.current, id), userName: uname(), mode: s.mode, persona: s.persona, language: s.language, participants: [modelId], task: t, autoSwitch: false, memoryOn: s.memoryOn, behavior: behaviorFor(s, modelId) },
        (v) => {
          if (runIdRef.current === run) patchMsg(id, { content: parseDirectives(v).clean });
        },
        abortRef.current?.signal,
      );
      patchMsg(id, (m) => ({ content: parseDirectives(text).clean + suffix, streaming: false, meta: { ...m.meta, route } }));
    } catch {
      patchMsg(id, { streaming: false });
    }
    const fin = messagesRef.current.find((m) => m.id === id);
    if (fin) persist([fin]);
  };

  /* ---------------- AI ↔ AI continuation ---------------- */
  const continueChain = async (run: number, participants: string[], group: boolean, order: string[]) => {
    const max = settingsRef.current.maxRounds === 0 ? Number.POSITIVE_INFINITY : settingsRef.current.maxRounds;
    let rounds = 0;
    let pointer = 0;
    while (runIdRef.current === run && rounds < max) {
      const last = [...messagesRef.current].reverse().find((m) => m.role === "assistant" && !m.streaming && m.content);
      if (!last?.modelId) break;
      const mentioned = (last.meta.mentions ?? []).filter((id) => id !== last.modelId);
      let next: string | undefined = mentioned[0];
      if (!next && group && order.length > 1) {
        next = order[pointer % order.length];
        pointer++;
        if (next === last.modelId) {
          next = order[pointer % order.length];
          pointer++;
        }
      }
      if (!next || next === last.modelId) break;
      if (settingsRef.current.blocked.includes(next)) break;
      await sleep(450);
      if (runIdRef.current !== run) break;
      const parts = Array.from(new Set([...participants, next, last.modelId]));
      const reply = await runAI({ modelId: next, participants: parts, replyTo: toReplyMeta(last) });
      if (!reply) break;
      rounds++;
    }
  };

  /* ---------------- user turn ---------------- */
  const runUserTurn = async (userMsg: ChatMessage, opts: { search?: boolean; replyModel?: string; skipAdd?: boolean; noChain?: boolean } = {}) => {
    const run = beginRun();
    await ensureChat(userMsg.content || userMsg.meta.attachments?.[0]?.name || "New chat");
    if (!opts.skipAdd) {
      addMsg(userMsg);
      persist([userMsg]);
    }
    setTimeout(() => scrollToBottom(), 30);
    const s = settingsRef.current;
    if (s.memoryOn && !s.incognito && userMsg.content.length > 6) {
      api<{ memories: Memory[] }>("/api/memories", { method: "POST", json: { extract: userMsg.content } })
        .then((r) => setMemories(r.memories))
        .catch(() => {});
    }
    const squad = (s.squad.length ? s.squad.filter((id) => getModel(id)) : CHAT_MODELS.map((m) => m.id)).filter((id) => !s.blocked.includes(id));
    const mentions = (userMsg.meta.mentions ?? []).filter((id) => !s.blocked.includes(id));
    const rm = opts.replyModel;
    let responders: string[];
    if (mentions.length) responders = mentions;
    else if (s.allModels) responders = rm ? [rm, ...squad.filter((x) => x !== rm)] : squad;
    else responders = [rm ?? selectedRef.current];
    responders = responders.filter((id) => !s.blocked.includes(id));
    if (!responders.length) {
      notice("That AI isn't allowed — turn it on in Settings → Models Allowed.");
      endRun(run);
      return;
    }
    const participants = s.allModels ? Array.from(new Set([...squad, ...responders])) : Array.from(new Set([...responders, ...(mentions.length ? [selectedRef.current] : [])]));

    const hasDoc = (userMsg.meta.attachments ?? []).some((a) => a.text);
    const docTask: ChatTask | null = hasDoc && (!userMsg.content || /summar|analy|key point|overview|explain/i.test(userMsg.content)) ? { type: "doc" } : null;
    let sources: SearchResult[] | undefined;
    let placeholder: string | undefined;
    if ((s.internet || opts.search || behaviorSummary(behaviorFor(s, responders[0]))?.web) && userMsg.content) {
      placeholder = uid();
      addMsg({ id: placeholder, role: "assistant", modelId: responders[0], content: "", meta: { label: "Exploring the internet…", kind: "search" }, createdAt: nowIso(), streaming: true });
      try {
        sources = (await api<{ results: SearchResult[] }>("/api/search", { method: "POST", json: { q: userMsg.content } })).results;
      } catch {
        sources = [];
      }
      if (runIdRef.current !== run) return;
    }

    for (let i = 0; i < responders.length; i++) {
      if (runIdRef.current !== run) return;
      const mid = responders[i];
      const reply = await runAI({
        modelId: mid,
        participants,
        task: docTask ?? (sources?.length ? { type: "search" } : null),
        sources: sources?.length ? sources : undefined,
        showSources: i === 0,
        replaceId: i === 0 ? placeholder : undefined,
      });
      if (runIdRef.current !== run) return;
      if (reply?.meta.switchedTo && !s.allModels && responders.length === 1 && reply.meta.switchedTo !== mid) {
        const to = reply.meta.switchedTo;
        setSelected(to);
        selectedRef.current = to;
        notice(`${getModel(mid)?.name} switched the chat to ${getModel(to)?.name}`);
        await runAI({ modelId: to, participants: [to, mid], replyTo: toReplyMeta(userMsg) });
      }
      if (s.allModels && i < responders.length - 1) await sleep(200);
    }
    if (s.aiToAi && !opts.noChain && runIdRef.current === run) await continueChain(run, participants, s.allModels || responders.length > 1, responders);
    endRun(run);
  };

  /* ---------------- media & tools ---------------- */
  const waitPending = async () => {
    await Promise.allSettled(Array.from(pendingRef.current.values()));
  };

  type EditTake = { cap: string; s: number; e: number; z: number; fx: number; fy: number; t: string };
  const creatorIds = (single?: string, mentioned: string[] = []): string[] => {
    const m = mentioned.filter((id) => getModel(id)?.kind !== "chat");
    if (m.length) return m;
    if (single && getModel(single)) return [single];
    if (!settingsRef.current.mediaTeams) {
      const sel = getModel(selectedRef.current);
      return [sel && sel.kind !== "chat" ? sel.id : CREATOR_MODELS[0].id];
    }
    return CREATOR_MODELS.map((x) => x.id);
  };
  const placeholder = (modelId: string, label: string, kind: MessageMeta["kind"]) => {
    const id = uid();
    addMsg({ id, role: "assistant", modelId, content: "", meta: { kind, label }, createdAt: nowIso(), streaming: true });
    return id;
  };
  const setLabel = (id: string, label: string) => patchMsg(id, (m) => ({ meta: { ...m.meta, label } }));
  const failMsg = (id: string, text: string) => {
    patchMsg(id, (m) => ({ streaming: false, content: [m.content, text].filter(Boolean).join("\n\n"), meta: { ...m.meta, kind: "error", label: undefined } }));
    const fin = messagesRef.current.find((m) => m.id === id);
    if (fin) persist([fin]);
  };
  const styleName = (mid: string) => getModel(mid)?.videoStyle?.name ?? "Studio";
  const artName = (mid: string) => getModel(mid)?.imageStyle?.name ?? "Studio";
  const enqueueRender = <T,>(fn: () => Promise<T>): Promise<T> => {
    const job = renderChainRef.current.catch(() => undefined).then(fn);
    renderChainRef.current = job.catch(() => undefined);
    return job;
  };
  const boardMd = (b: Board, mid: string) => `**${b.title}** · ${styleName(mid)}\n\n_${b.logline}_\n\n${b.scenes.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  const fallbackBoard = (mid: string, prompt: string, i: number): Board => {
    const vs = getModel(mid)?.videoStyle;
    const angle = ["wide shot", "close-up", "low angle", "aerial view", "night scene", "golden hour"][i % 6];
    return {
      title: `${prompt.split(" ").slice(0, 3).join(" ")} · ${vs?.name ?? "Cut"}`,
      logline: `${vs?.name ?? "A"} take on ${prompt}, ${angle}.`,
      image: `${prompt}, ${angle}`,
      queries: [prompt.split(" ").slice(0, 3).join(" ")],
      scenes: ["It all begins", "A closer look", "The big moment", "The final glow"],
      mood: vs?.mood ?? "epic",
      palette: vs?.palette ?? ["#a855f7", "#22d3ee", "#0b0614"],
      transition: vs?.transition ?? "fade",
    };
  };
  const fetchStock = async (queries: string[], used: Set<string>): Promise<string[]> => {
    const out: string[] = [];
    for (const q of queries.slice(0, 2)) {
      try {
        const r = await api<{ results: Array<{ url: string }> }>(`/api/stock?q=${encodeURIComponent(q)}&n=6`);
        let took = 0;
        for (const x of r.results) {
          if (out.length >= 3 || took >= 2) break;
          if (used.has(x.url)) continue;
          used.add(x.url);
          out.push(x.url);
          took++;
        }
      } catch {
        /* no stock photos for this query */
      }
    }
    return out;
  };

  const createImage = async (prompt: string, o: { size?: string; displayText?: string; basePrompt?: string; attachments?: Attachment[]; single?: string; team?: string[] } = {}) => {
    const run = beginRun();
    await ensureChat(`Image: ${prompt}`);
    const um = mkUser(o.displayText ?? `/image-create ${prompt}`, { attachments: o.attachments });
    addMsg(um);
    persist([um]);
    setTimeout(() => scrollToBottom(), 30);
    const team = o.team?.length ? o.team : creatorIds(o.single);
    const ids = new Map(team.map((mid) => [mid, placeholder(mid, `${artName(mid)} · dreaming up my own idea…`, "image")] as const));
    const idOf = (mid: string) => ids.get(mid) as string;
    let ideas: Record<string, { title: string; prompt: string }> = {};
    if (o.basePrompt) ideas = Object.fromEntries(team.map((mid) => [mid, { title: "My edit", prompt: o.basePrompt as string }]));
    else {
      try {
        ideas = (await api<{ ideas: Record<string, { title: string; prompt: string }> }>("/api/plan", { method: "POST", json: { type: "team-image", instruction: prompt, team } })).ideas;
      } catch {
        /* fallback below */
      }
    }
    if (runIdRef.current !== run) return;
    team.forEach((mid) => {
      const idea = ideas[mid];
      if (idea) patchMsg(idOf(mid), { content: `**${idea.title}** · ${artName(mid)}` });
      setLabel(idOf(mid), `${artName(mid)} · waiting for my turn at the canvas…`);
    });
    const [w, h] = o.size === "landscape" ? [1280, 720] : o.size === "portrait" ? [720, 1280] : [1024, 1024];
    const sig = abortRef.current?.signal;
    await Promise.all(
      team.map(async (mid, i) => {
        const id = idOf(mid);
        const def = getModel(mid);
        const idea = ideas[mid] ?? { title: artName(mid), prompt: `${prompt}, ${["wide view", "close-up", "low angle", "night scene", "dreamy version"][i % 5]}` };
        const r = await queueImage(`${idea.prompt}, ${def?.imageStyle?.prompt ?? ""}`, Math.floor(Math.random() * 1e9), w, h, sig, () => setLabel(id, `${artName(mid)} · painting…`));
        if (runIdRef.current !== run) return;
        if (!r) return failMsg(id, "My canvas is busy right now (free image limit). Try again in a minute!");
        patchMsg(id, (m) => ({ meta: { ...m.meta, images: [r.url], label: `${artName(mid)} style` } }));
        await streamInto(id, mid, { type: "media", goal: `your own ${artName(mid)} image "${idea.title}" (the user asked for: ${prompt})` }, run, `\n\n**${idea.title}** · ${artName(mid)}`);
      }),
    );
    endRun(run);
  };

  const editImage = async (instr: string) => {
    await waitPending();
    const att = attRef.current.find((a) => a.kind === "image") ?? [...messagesRef.current].reverse().flatMap((m) => (m.meta.attachments ?? []).filter((a) => a.kind === "image"))[0];
    const lastGen = [...messagesRef.current].reverse().find((m) => m.meta.images?.length)?.meta.images?.[0];
    if (!att && !lastGen) {
      notice("Attach an image first, then type /image-edit and what to change.");
      return;
    }
    let description = att?.description ?? "";
    if (!description && lastGen) {
      try {
        const u = new URL(lastGen, location.origin);
        description = u.searchParams.get("prompt") ?? decodeURIComponent(u.pathname.split("/prompt/")[1] ?? "");
      } catch {
        /* ignore */
      }
    }
    let prompt = `${description}, ${instr}`;
    try {
      prompt = (await api<{ prompt: string }>("/api/plan", { method: "POST", json: { type: "image-edit", instruction: instr || "make it more beautiful", description } })).prompt || prompt;
    } catch {
      /* fallback prompt */
    }
    const used = att && attRef.current.includes(att) ? [att] : undefined;
    commitAtt([]);
    await createImage(instr, { displayText: `/image-edit ${instr}`, basePrompt: prompt, attachments: used });
  };

  const pollRealVideo = async (msgId: string, mid: string, genId: string, b: Board, run: number) => {
    const started = Date.now();
    while (Date.now() - started < 8 * 60_000 && runIdRef.current === run) {
      await sleep(8000);
      try {
        const r = await api<{ status: string; url?: string }>(`/api/video?id=${encodeURIComponent(genId)}&modelId=${encodeURIComponent(mid)}`);
        if (r.status === "completed" && r.url) {
          const url = r.url;
          patchMsg(msgId, (m) => ({ meta: { ...m.meta, label: "Real AI video", video: { url, ext: "mp4", note: `${b.title} · AI/ML API` } } }));
          await streamInto(msgId, mid, { type: "media", goal: `your own real AI video "${b.title}" — ${b.logline}` }, run, `\n\n${boardMd(b, mid)}`);
          return;
        }
        if (r.status === "error" || r.status === "sandbox") break;
        setLabel(msgId, `${styleName(mid)} · generating real AI video… ${Math.round((Date.now() - started) / 1000)}s`);
      } catch {
        /* keep polling */
      }
    }
    failMsg(msgId, "The AI video engine couldn't finish this one — try again later.");
  };

  const createVideo = async (prompt: string, opt: { single?: string; display?: string; team?: string[] } = {}) => {
    const run = beginRun();
    await ensureChat(`Video: ${prompt}`);
    const um = mkUser(opt.display ?? `/video-create ${prompt}`);
    addMsg(um);
    persist([um]);
    setTimeout(() => scrollToBottom(), 30);
    const team = opt.team?.length ? opt.team : creatorIds(opt.single);
    const ids = new Map(team.map((mid) => [mid, placeholder(mid, `${styleName(mid)} · writing my own storyboard…`, "video")] as const));
    const idOf = (mid: string) => ids.get(mid) as string;
    let boards: Record<string, Board> = {};
    try {
      boards = (await api<{ boards: Record<string, Board> }>("/api/plan", { method: "POST", json: { type: "team-video", instruction: prompt, team } })).boards ?? {};
    } catch {
      /* fallback boards */
    }
    if (runIdRef.current !== run) return;
    team.forEach((mid, i) => {
      if (!boards[mid]) boards[mid] = fallbackBoard(mid, prompt, i);
      patchMsg(idOf(mid), { content: boardMd(boards[mid], mid) });
      setLabel(idOf(mid), `${styleName(mid)} · waiting for my turn to paint…`);
    });
    const sig = abortRef.current?.signal;
    const used = new Set<string>();
    await Promise.all(
      team.map(async (mid) => {
        const id = idOf(mid);
        const def = getModel(mid);
        const b = boards[mid];
        const real = await api<{ engine: string; id?: string }>("/api/video", { method: "POST", json: { modelId: mid, prompt: `${b.logline} ${b.image}` } }).catch(
          () => ({ engine: "browser" }) as { engine: string; id?: string },
        );
        if (runIdRef.current !== run) return;
        if (real.engine === "aiml" && real.id) return pollRealVideo(id, mid, real.id, b, run);
        const stockP = fetchStock(b.queries, used);
        const img = await queueImage(`${b.image}, ${def?.imageStyle?.prompt ?? ""}`, Math.floor(Math.random() * 1e9), 1280, 720, sig, () => setLabel(id, `${styleName(mid)} · painting my key visual…`));
        const stock = await stockP;
        if (runIdRef.current !== run) return;
        setLabel(id, `${styleName(mid)} · in the edit bay…`);
        const ok = await enqueueRender(async () => {
          if (runIdRef.current !== run) return false;
          let last = -1;
          try {
            const out = await renderCreatorVideo({
              board: b,
              aiImage: img?.blobUrl ?? null,
              stock,
              style: def?.videoStyle,
              maker: def?.name ?? "AI",
              seed: `${mid}:${prompt}:${Date.now()}`,
              cancelled: () => runIdRef.current !== run,
              onProgress: (p) => {
                const pct = Math.round(p * 10) * 10;
                if (pct !== last) {
                  last = pct;
                  setLabel(id, `${styleName(mid)} · rendering ${pct}%`);
                }
              },
            });
            const url = URL.createObjectURL(out.blob);
            patchMsg(id, (m) => ({ meta: { ...m.meta, label: `${styleName(mid)} cut`, video: { url, ext: out.ext, note: `${b.title} · by ${def?.name}` } } }));
            return true;
          } catch {
            if (runIdRef.current === run) failMsg(id, "My renderer glitched on this one — try again!");
            return false;
          }
        });
        if (!ok || runIdRef.current !== run) return;
        await streamInto(id, mid, { type: "media", goal: `your own ${styleName(mid)} video "${b.title}" — ${b.logline}` }, run, `\n\n${boardMd(b, mid)}`);
      }),
    );
    endRun(run);
  };

  const editVideoTeam = async (att: Attachment, instr: string, teamArg?: string[]) => {
    const src = att.localUrl;
    if (!src) {
      notice("Attach a video first, then ask the creators to edit it (e.g. black & white, 2x speed, caption 'Hello').");
      return;
    }
    const run = beginRun();
    const team = teamArg?.length ? teamArg : creatorIds();
    const ids = new Map(team.map((mid) => [mid, placeholder(mid, `${styleName(mid)} · watching your video…`, "video")] as const));
    const idOf = (mid: string) => ids.get(mid) as string;
    const dur = Number(/\((\d+)s long\)/.exec(att.description ?? "")?.[1]) || 10;
    let plan: { base: EditPlan; edits: Record<string, EditTake> } = { base: {}, edits: {} };
    try {
      plan = await api<{ base: EditPlan; edits: Record<string, EditTake> }>("/api/plan", { method: "POST", json: { type: "team-edit", instruction: instr, duration: dur, team } });
    } catch {
      /* style-only edits */
    }
    if (runIdRef.current !== run) return;
    const takeMd = (e: EditTake | undefined, mid: string) =>
      e ? `**${e.t}** · ${styleName(mid)}\n\n_${e.s.toFixed(1)}s → ${e.e.toFixed(1)}s · zoom ${e.z.toFixed(2)}x${e.cap ? ` · "${e.cap}"` : ""}_` : `**${styleName(mid)} edit**`;
    team.forEach((mid) => {
      patchMsg(idOf(mid), { content: takeMd(plan.edits?.[mid], mid) });
      setLabel(idOf(mid), `${styleName(mid)} · waiting in the edit queue…`);
    });
    await Promise.all(
      team.map(async (mid) => {
        const id = idOf(mid);
        const def = getModel(mid);
        const e = plan.edits?.[mid];
        const ok = await enqueueRender(async () => {
          if (runIdRef.current !== run) return false;
          let last = -1;
          try {
            const out = await editUserVideo(
              src,
              {
                ...plan.base,
                caption: plan.base?.caption || e?.cap || "",
                trimStart: e?.s,
                trimEnd: e?.e,
                zoom: e?.z,
                fx: e?.fx,
                fy: e?.fy,
                title: e?.t,
              },
              {
                style: def?.videoStyle,
                maker: def?.name ?? "AI",
                seed: `${mid}:${att.name}`,
                cancelled: () => runIdRef.current !== run,
                onProgress: (p) => {
                  const pct = Math.round(p * 10) * 10;
                  if (pct !== last) {
                    last = pct;
                    setLabel(id, `${styleName(mid)} · editing ${pct}%`);
                  }
                },
              },
            );
            const url = URL.createObjectURL(out.blob);
            patchMsg(id, (m) => ({ meta: { ...m.meta, label: `${styleName(mid)} edit`, video: { url, ext: out.ext, note: `${e?.t ?? styleName(mid)} · edited by ${def?.name}` } } }));
            return true;
          } catch {
            if (runIdRef.current === run) failMsg(id, "This clip couldn't be edited in this browser — try a short MP4 or WebM.");
            return false;
          }
        });
        if (!ok || runIdRef.current !== run) return;
        await streamInto(id, mid, { type: "media", goal: `your own ${styleName(mid)} edit of the user's video${instr ? ` (they asked: ${instr})` : ""}` }, run, `\n\n${takeMd(e, mid)}`);
      }),
    );
    endRun(run);
  };

  const editVideoCmd = async (instr: string) => {
    await waitPending();
    const att = attRef.current.find((a) => a.kind === "video") ?? [...messagesRef.current].reverse().flatMap((m) => (m.meta.attachments ?? []).filter((a) => a.kind === "video" && a.localUrl))[0];
    if (!att?.localUrl) {
      notice("Attach a video first, then type /video-edit and describe the edit (e.g. black & white, 2x speed, caption 'Hello').");
      return;
    }
    await ensureChat(`Video edit: ${instr || att.name}`);
    const um = mkUser(`/video-edit ${instr}`.trim(), { attachments: [att] });
    addMsg(um);
    persist([um]);
    commitAtt([]);
    setTimeout(() => scrollToBottom(), 30);
    await editVideoTeam(att, instr);
  };

  const createFile = async (arg: string, nameOverride?: string) => {
    const m = arg.match(/^(\S+\.\w{1,6})\s+([\s\S]+)$/);
    const fileName = nameOverride || (m ? m[1] : "oggling-file.txt");
    const desc = nameOverride ? arg : m ? m[2] : arg;
    if (!desc.trim()) {
      setCreator({ open: true, kind: "file" });
      return;
    }
    const run = beginRun();
    await ensureChat(`File: ${fileName}`);
    const um = mkUser(`/file ${fileName} ${desc}`);
    addMsg(um);
    persist([um]);
    const sel = selectedRef.current;
    const reply = await runAI({ modelId: sel, participants: [sel], task: { type: "file", fileName }, label: "File creator", long: true });
    if (reply) {
      const block = extractCodeBlocks(reply.content)[0];
      const meta = { ...reply.meta, file: { name: fileName, content: block ? block.code : reply.content } };
      patchMsg(reply.id, { meta });
      persist([{ ...reply, meta }]);
    }
    endRun(run);
  };

  const runExplain = async (code: string, lang: string) => {
    if (!code.trim()) return;
    const run = beginRun();
    await ensureChat("Explain code");
    const um = mkUser(`Explain this code line by line for a beginner:\n\n\`\`\`${lang}\n${code}\n\`\`\``);
    addMsg(um);
    persist([um]);
    const sel = selectedRef.current;
    await runAI({ modelId: sel, participants: [sel], task: { type: "explain" }, label: "Code explainer" });
    endRun(run);
  };

  const startDebate = async (a: string, b: string, topic: string, rounds: number) => {
    setDebate({ open: false, topic: "" });
    const run = beginRun();
    await ensureChat(`Debate: ${topic}`);
    const sys: ChatMessage = { id: uid(), role: "system", content: `Debate · ${getModel(a)?.name} (for) vs ${getModel(b)?.name} (against) · "${topic}"`, meta: { kind: "notice" }, createdAt: nowIso() };
    addMsg(sys);
    persist([sys]);
    for (let r = 1; r <= rounds; r++) {
      for (const [side, me, opp] of [["for", a, b], ["against", b, a]] as const) {
        if (runIdRef.current !== run) return;
        await runAI({ modelId: me, participants: [a, b], task: { type: "debate", side, round: r, rounds, topic, opponent: opp }, label: `Round ${r} · ${side === "for" ? "For" : "Against"}` });
      }
    }
    if (runIdRef.current === run) notice("Debate finished — who won? Reply to crown the winner!");
    endRun(run);
  };

  const startTask = async (goal: string, team: [string, string, string]) => {
    setTask({ open: false, goal: "" });
    const run = beginRun();
    await ensureChat(`Task: ${goal}`);
    const um = mkUser(`Auto-complete task: ${goal}`);
    addMsg(um);
    persist([um]);
    notice(`AI team: ${getModel(team[0])?.name} writes HTML → ${getModel(team[1])?.name} checks errors → ${getModel(team[2])?.name} writes CSS`);
    const r1 = await runAI({ modelId: team[0], participants: team, task: { type: "build", step: "html", goal }, label: "Step 1 · HTML", long: true });
    if (runIdRef.current !== run) return;
    const r2 = await runAI({ modelId: team[1], participants: team, task: { type: "build", step: "review", goal }, label: "Step 2 · Review", replyTo: r1 ? toReplyMeta(r1) : undefined, long: true });
    if (runIdRef.current !== run) return;
    const r3 = await runAI({ modelId: team[2], participants: team, task: { type: "build", step: "css", goal }, label: "Step 3 · CSS & JS", replyTo: r2 ? toReplyMeta(r2) : undefined, long: true });
    if (runIdRef.current !== run) return;
    const pick = (msg: ChatMessage | null, langs: string[]) => (msg ? extractCodeBlocks(msg.content).filter((b) => langs.includes(b.lang)).pop()?.code : undefined);
    const html = pick(r2, ["html", "htm"]) ?? pick(r1, ["html", "htm"]);
    const css = pick(r3, ["css"]);
    const js = pick(r3, ["js", "javascript"]);
    if (html) {
      const final: ChatMessage = {
        id: uid(),
        role: "assistant",
        modelId: team[2],
        content: `## Final result\nThe team finished **${goal}**! Press **Run** on the HTML block to preview the combined page.\n\n\`\`\`html\n${html}\n\`\`\`${css ? `\n\n\`\`\`css\n${css}\n\`\`\`` : ""}${js ? `\n\n\`\`\`js\n${js}\n\`\`\`` : ""}`,
        meta: { kind: "task", label: "Final result" },
        createdAt: nowIso(),
      };
      addMsg(final);
      persist([final]);
    }
    endRun(run);
  };

  const handleCommand = async (raw: string): Promise<boolean> => {
    const cmd = raw.split(/\s+/)[0].toLowerCase();
    const arg = raw.slice(cmd.length).trim();
    switch (cmd) {
      case "/image-create":
      case "/image":
        if (arg) createImage(arg);
        else setCreator({ open: true, kind: "image" });
        return true;
      case "/image-edit":
      case "/image-edite":
        editImage(arg);
        return true;
      case "/video-create":
      case "/video":
        if (arg) createVideo(arg);
        else setCreator({ open: true, kind: "video" });
        return true;
      case "/video-edit":
        editVideoCmd(arg);
        return true;
      case "/search":
        if (arg) runUserTurn(mkUser(arg, { mentions: findMentions(arg) }), { search: true });
        return true;
      case "/debate":
        setDebate({ open: true, topic: arg });
        return true;
      case "/task":
        setTask({ open: true, goal: arg });
        return true;
      case "/file":
        createFile(arg);
        return true;
      case "/explain":
        runExplain(arg, "");
        return true;
      default:
        return false;
    }
  };

  const IMG_RE = /^(?:please\s+|pls\s+)?(?:create|make|generate|draw|paint|design)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:image|picture|pic|photo|drawing|artwork|art|poster|wallpaper)s?\s+(?:of\s+|about\s+|for\s+|showing\s+|with\s+)?(.{3,})$/i;
  const VID_RE = /^(?:please\s+|pls\s+)?(?:create|make|generate|produce)\s+(?:me\s+)?(?:an?\s+|some\s+|the\s+)?(?:video(?!\s*game)|clip|animation|reel)s?\s+(?:of\s+|about\s+|for\s+|showing\s+|with\s+)?(.{3,})$/i;
  const URDU_IMG = /^(.{3,}?)\s+(?:ki|ka|ke)\s+(?:image|tasveer|tasvir|picture|photo|pic)\s+(?:bana|banao|bana\s*do|banado|bnao|bna\s*do|banaye|bana\s*dein)\b/i;
  const URDU_VID = /^(.{3,}?)\s+(?:ki|ka|ke)\s+(?:video|clip)\s+(?:bana|banao|bana\s*do|banado|bnao|bna\s*do|banaye|bana\s*dein)\b/i;
  const CODEY = /\b(website|web\s*site|webpage|app|page|component|code|html|css|javascript|python|gallery|slider|carousel|editor|player|game)\b/i;
  const EDIT_RE = /\b(edit|filter|trim|cut|speed|slow|fast|caption|subtitle|black\s*(?:and|&)\s*white|grayscale|sepia|effect|colou?r|cinematic|vintage|remix|enhance|glitch|neon|retro)\b|edit\s*(?:kar|karo|kardo|kr|do)/i;
  const MEDIA_WORDS = /\b(videos?|clips?|reels?|animations?|images?|pictures?|pics?|photos?|tasveer\w*|tasvir\w*|drawings?|draw|paint|posters?|wallpapers?|thumbnails?|artwork|cartoon)\b/i;

  const handleSend = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text && !attRef.current.length) return;
    const acct = !attRef.current.length && !text.startsWith("/") ? detectAccountIntent(text) : null;
    if (acct) {
      setInput("");
      setDesk(acct);
      notice("Jarvis opened his secure account desk — passwords never go into the chat.");
      return;
    }
    if (runningRef.current) stop();
    setInput("");
    if (text.startsWith("/") && (await handleCommand(text))) return;
    await waitPending();
    const atts = attRef.current;
    const mentionedCreators = findMentions(text).filter((id) => getModel(id)?.kind !== "chat");
    const teamOpt = mentionedCreators.length ? mentionedCreators : undefined;
    if (!atts.length && text && !CODEY.test(text)) {
      const im = IMG_RE.exec(text) ?? URDU_IMG.exec(text);
      if (im) {
        void createImage(im[1].trim(), { displayText: text, team: teamOpt });
        return;
      }
      const vm = VID_RE.exec(text) ?? URDU_VID.exec(text);
      if (vm) {
        void createVideo(vm[1].trim(), { display: text, team: teamOpt });
        return;
      }
      const selCreator = !settingsRef.current.allModels && getModel(selectedRef.current)?.kind !== "chat";
      if (MEDIA_WORDS.test(text) || mentionedCreators.length > 0 || selCreator) {
        const r = await api<{ action: string; prompt: string }>("/api/plan", { method: "POST", json: { type: "intent", instruction: text } }).catch(() => ({ action: "chat", prompt: "" }));
        if (r.action === "image") {
          void createImage(r.prompt || text, { displayText: text, team: teamOpt });
          return;
        }
        if (r.action === "video") {
          void createVideo(r.prompt || text, { display: text, team: teamOpt });
          return;
        }
      }
    }
    commitAtt([]);
    const rt = replyTo;
    setReplyTo(null);
    const um = mkUser(text, {
      attachments: atts.length ? atts : undefined,
      mentions: findMentions(text),
      replyTo: rt ? toReplyMeta(rt) : undefined,
    });
    const replyModel = rt?.role === "assistant" ? rt.modelId ?? undefined : undefined;
    const vid = atts.find((a) => a.kind === "video" && a.localUrl);
    const wantsEdit = !text || EDIT_RE.test(text);
    if (vid && (wantsEdit || settingsRef.current.autoVideoEdit)) {
      if (wantsEdit) {
        await ensureChat(text || `Video: ${vid.name}`);
        addMsg(um);
        persist([um]);
        setTimeout(() => scrollToBottom(), 30);
        await editVideoTeam(vid, text, teamOpt);
      } else {
        await runUserTurn(um, { replyModel, noChain: true });
        await editVideoTeam(vid, "", teamOpt);
      }
      return;
    }
    await runUserTurn(um, { replyModel });
  };
  sendRef.current = (t?: string) => {
    void handleSend(t);
  };

  /* ---------------- attachments ---------------- */
  const onFiles = async (files: File[]) => {
    for (const file of files.slice(0, 8)) {
      const id = uid();
      const base = { id, name: file.name || "file", mime: file.type, size: file.size };
      const job = (async () => {
        if (file.type.startsWith("image/")) {
          const dataUrl = await compressImage(file, 1024).catch(() => "");
          commitAtt([...attRef.current, { ...base, kind: "image", dataUrl }]);
          if (!dataUrl) return;
          setAnalyzing((a) => [...a, id]);
          const r = await api<{ description: string }>("/api/vision", { method: "POST", json: { images: [dataUrl], name: file.name, kind: "image" } }).catch(() => ({ description: "" }));
          commitAtt(attRef.current.map((a) => (a.id === id ? { ...a, description: r.description || "An image the user shared." } : a)));
        } else if (file.type.startsWith("video/")) {
          const { frames, url, duration } = await videoFrames(file, 4);
          commitAtt([...attRef.current, { ...base, kind: "video", dataUrl: frames[0], frames, localUrl: url }]);
          if (!frames.length) return;
          setAnalyzing((a) => [...a, id]);
          const r = await api<{ description: string }>("/api/vision", { method: "POST", json: { images: frames, name: file.name, kind: "video" } }).catch(() => ({ description: "" }));
          commitAtt(attRef.current.map((a) => (a.id === id ? { ...a, description: `${r.description || "A video the user shared."} (${Math.round(duration)}s long)` } : a)));
        } else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          commitAtt([...attRef.current, { ...base, kind: "pdf" }]);
          setAnalyzing((a) => [...a, id]);
          const fd = new FormData();
          fd.append("file", file);
          const r = (await fetch("/api/extract", { method: "POST", body: fd })
            .then((x) => x.json())
            .catch(() => ({ text: "" }))) as { text?: string; pages?: number };
          commitAtt(attRef.current.map((a) => (a.id === id ? { ...a, text: r.text || "", description: r.text ? `${r.pages ?? "?"} pages read` : "Couldn't read text from this PDF" } : a)));
        } else {
          const text = await readAsText(file);
          commitAtt([...attRef.current, { ...base, kind: "text", text: text.slice(0, 120_000) }]);
        }
      })().finally(() => {
        setAnalyzing((a) => a.filter((x) => x !== id));
        pendingRef.current.delete(id);
      });
      pendingRef.current.set(id, job);
    }
    setFocusSignal((n) => n + 1);
  };

  /* ---------------- misc handlers ---------------- */
  const newChat = () => {
    if (runningRef.current) stop();
    setMembers([]);
    chatIdRef.current = null;
    setChatId(null);
    commit([]);
    setReplyTo(null);
    commitAtt([]);
    if (window.innerWidth < 1024) setSidebarOpen(false);
    setFocusSignal((n) => n + 1);
  };
  const openChat = async (id: string) => {
    if (runningRef.current) stop();
    try {
      const j = await api<{ messages: ChatMessage[]; members?: Array<{ id: string; name: string; username: string | null; avatar: string | null; role: string }> }>(`/api/chats/${id}`);
      setMembers(Array.isArray(j.members) ? j.members : []);
      commit(j.messages.map((m) => ({ ...m, createdAt: new Date(m.createdAt).toISOString(), meta: m.meta ?? {} })));
      chatIdRef.current = id;
      setChatId(id);
      stickRef.current = true;
      setTimeout(() => scrollToBottom(false), 60);
    } catch {
      notice("Couldn't open that chat.");
    }
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };
  const deleteChat = async (id: string) => {
    setChats((c) => c.filter((x) => x.id !== id));
    if (chatIdRef.current === id) newChat();
    await fetch(`/api/chats/${id}`, { method: "DELETE" }).catch(() => {});
  };
  const deleteAll = async () => {
    if (!confirm("Delete all chat history?")) return;
    setChats([]);
    newChat();
    await fetch("/api/chats", { method: "DELETE" }).catch(() => {});
  };
  const showToast = (text: string) => {
    setToastMsg(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 1900);
  };
  const plain = (m: ChatMessage) => m.content.replace(/<reasoning>[\s\S]*?(<\/reasoning>|$)/g, "").trim();
  const favOf = (id: string, type: "star" | "pin") => settingsRef.current.favorites.some((f) => f.id === id && f.type === type);
  const toggleFav = (m: ChatMessage, type: "star" | "pin", force?: boolean) => {
    const s = settingsRef.current;
    const on = favOf(m.id, type);
    if (force === true && on) return;
    const favorites = on
      ? s.favorites.filter((f) => !(f.id === m.id && f.type === type))
      : [{ id: m.id, chatId: chatIdRef.current, text: plain(m).slice(0, 300) || "(media)", by: speakerName(m, uname()), at: nowIso(), type }, ...s.favorites].slice(0, 200);
    settingsRef.current = { ...s, favorites };
    update({ favorites });
    if (force === undefined) showToast(on ? (type === "star" ? "Removed from favorites" : "Unpinned") : type === "star" ? "Added to favorites" : "Pinned");
  };
  const deleteMessage = (m: ChatMessage, quiet = false) => {
    removeMsg(m.id);
    deletedRef.current.add(m.id);
    const cid = chatIdRef.current;
    if (cid && !settingsRef.current.incognito) {
      fetch(`/api/chats/${cid}/messages`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [m.id] }) }).catch(() => {});
    }
    const slim: ChatMessage = {
      ...m,
      streaming: false,
      meta: { ...m.meta, attachments: m.meta.attachments?.map((a) => ({ ...a, dataUrl: undefined, frames: undefined, localUrl: undefined, text: a.text?.slice(0, 2000) })) },
    };
    const trash = [{ id: m.id, chatId: cid, message: slim, at: nowIso() }, ...settingsRef.current.trash].slice(0, 50);
    settingsRef.current = { ...settingsRef.current, trash };
    update({ trash });
    if (!quiet) showToast("Moved to trash");
  };
  const restoreTrash = (t: TrashItem) => {
    update({ trash: settingsRef.current.trash.filter((x) => x.id !== t.id) });
    if (t.chatId && t.chatId === chatIdRef.current) commit([...messagesRef.current, t.message].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    if (t.chatId) {
      fetch(`/api/chats/${t.chatId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [t.message] }) }).catch(() => {});
    }
    showToast("Message restored");
  };
  const deleteData = async () => {
    await fetch("/api/me?data=1", { method: "DELETE" }).catch(() => {});
    setChats([]);
    setMemories([]);
    newChat();
    update({ favorites: [], trash: [], archived: [] });
    showToast("All chats and memories deleted");
  };
  const doGesture = (a: GestureAction, m: ChatMessage) => {
    if (m.role === "system") return;
    const text = plain(m);
    switch (a) {
      case "reply":
        setReplyTo(m);
        setFocusSignal((n) => n + 1);
        break;
      case "favorite":
        toggleFav(m, "star");
        break;
      case "pin":
        toggleFav(m, "pin");
        break;
      case "copy":
        navigator.clipboard?.writeText(text).catch(() => {});
        showToast("Copied");
        break;
      case "fullscreen": {
        const title = speakerName(m, uname());
        const att = (m.meta.attachments ?? []).filter((x) => x.kind === "image" && x.dataUrl).map((x) => x.dataUrl as string);
        const vid = m.meta.video?.url ?? m.meta.attachments?.find((x) => x.kind === "video" && x.localUrl)?.localUrl;
        if (vid) setLightbox({ video: vid, title });
        else if (m.meta.images?.length || att.length) setLightbox({ images: m.meta.images?.length ? m.meta.images : att, title });
        else setLightbox({ text, title });
        break;
      }
      case "select":
        setSelectedIds((ids) => (ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id]));
        break;
      case "menu":
        setMenuFor(m);
        break;
      case "forward":
        setInput(`Forwarded from ${speakerName(m, uname())}:\n> ${text.slice(0, 600).replace(/\n/g, "\n> ")}\n\n`);
        setFocusSignal((n) => n + 1);
        showToast("Ready to forward — add @names and send");
        break;
      case "speak":
        window.speechSynthesis?.cancel();
        speak(m);
        break;
      case "delete":
        deleteMessage(m);
        break;
      default:
        break;
    }
  };
  const applyAccount = (u: AppUser, srv: Record<string, unknown>) => {
    stop();
    chatIdRef.current = null;
    setChatId(null);
    commit([]);
    setChats([]);
    setMemories([]);
    setReplyTo(null);
    setUser(u);
    userRef.current = u;
    const merged = { ...DEFAULT_SETTINGS, ...normalizeSettings(srv) };
    setMembers([]);
    if (merged.selectedModel && getModel(merged.selectedModel)) setSelected(merged.selectedModel);
    setSettings({ ...merged, userName: merged.userName || u.name });
    void loadChats().then((list) => {
      if (list.length) void openChat(list[0].id);
      showToast(`Logged in as ${u.username ? `@${u.username}` : u.name} — ${list.length} chat${list.length === 1 ? "" : "s"} restored`);
    });
    void loadMemories();
    setSettingsOpen(false);
  };
  const onAccountDone = (u: AppUser, srv: Record<string, unknown>, mode: "register" | "login") => {
    if (mode === "login" && u.id !== userRef.current?.id) return applyAccount(u, srv);
    setUser(u);
    userRef.current = u;
    update({ userName: u.name });
    showToast(mode === "register" ? `Account @${u.username ?? ""} saved on Jarvis's server` : "Logged in");
  };

  /* ---------------- game → chat reports ---------------- */
  const runGameReport = async (r: GameEndReport) => {
    const s = settingsRef.current;
    const strip = (n: string) => n.replace(/\u265B/g, "").replace(/\(you\)/gi, "").trim();
    const players: Array<{ name: string; value: string; isUser: boolean; id?: string; color?: string }> = [];
    const notes: string[] = [];
    for (const row of r.rows) {
      const name = strip(row.name);
      const id = row.isUser ? undefined : row.id && getModel(row.id) ? row.id : MODELS.find((m) => m.name.toLowerCase() === name.toLowerCase())?.id;
      if (row.isUser || id) players.push({ name: row.isUser ? uname() : name, value: row.value, isUser: Boolean(row.isUser), id, color: row.color });
      else if (name) notes.push(`${name}${row.value ? ` (${row.value})` : ""}`);
    }
    if (!players.length) for (const m of MODELS) if (r.events.some((e) => e.includes(m.name))) players.push({ name: m.name, value: "played", isUser: false, id: m.id });
    const ais = players.filter((p) => p.id && !s.blocked.includes(p.id));
    if (!ais.length && !r.events.length) return;
    const order: string[] = [];
    const add = (id?: string) => {
      if (id && !order.includes(id)) order.push(id);
    };
    add(ais[0]?.id);
    add(ais[ais.length - 1]?.id);
    const ui = players.findIndex((p) => p.isUser);
    if (ui >= 0) {
      add(players[ui - 1]?.id);
      add(players[ui + 1]?.id);
    }
    ais.forEach((p) => add(p.id));
    const reporters = order.filter((id) => !s.blocked.includes(id)).slice(0, 6);
    const standings = players.map((p, i) => `${i + 1}. ${p.isUser ? `${p.name} (the user)` : p.name} — ${p.value}`).join("\n");
    const content = [
      `${r.partial ? "Game session ended" : "Game over"}: ${r.game}${r.headline ? ` — ${r.headline}` : ""}.`,
      players.length ? `Final standings:\n${standings}` : "",
      notes.length ? `Notes: ${notes.join("; ")}` : "",
      r.events.length ? `What happened during the game:\n- ${r.events.slice(-16).join("\n- ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    if (runningRef.current) stop();
    const run = beginRun();
    await ensureChat(`Game: ${r.game}`);
    if (!settingsRef.current.incognito) {
      fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game: r.game, headline: r.headline, standings: players.map((pl) => ({ name: pl.name, value: pl.value, isUser: pl.isUser, id: pl.id })), events: r.events }),
      }).catch(() => {});
    }
    const card: ChatMessage = {
      id: uid(),
      role: "system",
      content,
      meta: { kind: "game", game: { title: r.game, headline: r.headline, partial: r.partial, rows: players.map((p) => ({ name: p.name, value: p.value, isUser: p.isUser, id: p.id, color: p.color })), events: r.events.slice(-8), notes } },
      createdAt: nowIso(),
    };
    addMsg(card);
    persist([card]);
    for (const id of reporters) {
      if (runIdRef.current !== run) return;
      const idx = players.findIndex((p) => p.id === id);
      const mine = players[idx];
      const goal = mine
        ? `Your own result: position ${idx + 1} of ${players.length} (${mine.value}).${idx === 0 ? " You WON this game." : idx === players.length - 1 ? " You came LAST in this game." : ""}`
        : "You took part in this game.";
      await runAI({ modelId: id, participants: reporters, task: { type: "game", topic: r.game, goal }, label: `${r.game} · recap` });
    }
    endRun(run);
  };
  const postGameReport = (r: GameEndReport) => {
    reportChain.current = reportChain.current.then(() => runGameReport(r)).catch(() => undefined);
  };

  const resetToIntro = () => {
    stop();
    commit([]);
    setChats([]);
    setMemories([]);
    chatIdRef.current = null;
    setChatId(null);
    setUser(null);
    setExisting(null);
    setRemembered(false);
    setSettingsOpen(false);
    localStorage.removeItem("og_remember");
    setBoot("intro");
  };
  const logout = async () => {
    await fetch("/api/auth", { method: "DELETE" }).catch(() => {});
    setToken(null);
    resetToIntro();
  };
  const deleteAccount = async () => {
    await fetch("/api/me", { method: "DELETE" }).catch(() => {});
    setToken(null);
    localStorage.removeItem("og_settings");
    localStorage.removeItem("og_selected");
    setSettings(DEFAULT_SETTINGS);
    resetToIntro();
  };
  const selectModel = (id: string | "all") => {
    if (id === "all") update({ allModels: true });
    else {
      setSelected(id);
      update({ allModels: false });
    }
  };
  const onTool = (t: Tool) => {
    const title = chats.find((c) => c.id === chatId)?.title ?? "Oggling chat";
    switch (t) {
      case "image":
      case "video":
      case "file":
        setCreator({ open: true, kind: t });
        break;
      case "search-history":
      case "history":
        setSidebarOpen(true);
        setTabSignal((s) => ({ tab: "history", focus: t === "search-history", n: s.n + 1 }));
        break;
      case "debate":
        setDebate({ open: true, topic: "" });
        break;
      case "task":
        setTask({ open: true, goal: "" });
        break;
      case "export-txt":
        if (messages.length) exportTxt(title, messages, userName);
        break;
      case "export-pdf":
        if (messages.length) void exportPdf(title, messages, userName);
        break;
      case "voice":
        if (voiceMode) {
          setVoiceMode(false);
          voiceModeRef.current = false;
          try {
            recRef.current?.abort();
          } catch {
            /* ignore */
          }
          window.speechSynthesis?.cancel();
        } else {
          setVoiceMode(true);
          voiceModeRef.current = true;
          startListening();
        }
        break;
      default:
        break;
    }
  };

  const cardHandlers = useRef({
    reply: (m: ChatMessage) => {
      setReplyTo(m);
      setFocusSignal((n) => n + 1);
    },
    mode: (_m: ChatMessage, _mode: string) => {},
    regen: (_m: ChatMessage) => {},
    speak: (_m: ChatMessage) => {},
    explain: (_c: string, _l: string) => {},
  });
  const regenerate = async (m: ChatMessage, mode?: string) => {
    if (!m.modelId) return;
    if (runningRef.current) stop();
    const run = beginRun();
    if (mode) update({ mode });
    const s = settingsRef.current;
    const squad = s.squad.length ? s.squad : CHAT_MODELS.map((x) => x.id);
    await runAI({ modelId: m.modelId, participants: s.allModels ? squad : [m.modelId], replaceId: m.id, replyTo: m.meta.replyTo, mode: mode ?? m.meta.mode, label: m.meta.label });
    endRun(run);
  };
  cardHandlers.current.mode = (m, mode) => void regenerate(m, mode);
  cardHandlers.current.regen = (m) => void regenerate(m);
  cardHandlers.current.speak = (m) => {
    window.speechSynthesis?.cancel();
    speak(m);
  };
  cardHandlers.current.explain = (c, l) => void runExplain(c, l);
  const onReply = useCallback((m: ChatMessage) => cardHandlers.current.reply(m), []);
  const onMode = useCallback((m: ChatMessage, mode: string) => cardHandlers.current.mode(m, mode), []);
  const onRegen = useCallback((m: ChatMessage) => cardHandlers.current.regen(m), []);
  const onSpeak = useCallback((m: ChatMessage) => cardHandlers.current.speak(m), []);
  const onExplain = useCallback((c: string, l: string) => cardHandlers.current.explain(c, l), []);
  openChatRef.current = (id: string) => void openChat(id);
  showToastRef.current = showToast;
  const gestureRef = useRef<(a: GestureAction, m: ChatMessage) => void>(() => {});
  gestureRef.current = doGesture;
  const onGesture = useCallback((a: GestureAction, m: ChatMessage) => gestureRef.current(a, m), []);

  /* ---------------- render ---------------- */
  if (boot === "loading") {
    return (
      <div className="fixed inset-0">
        <div className="og-backdrop" />
      </div>
    );
  }
  if (boot === "intro") return <Intro existing={existing} remembered={remembered} onDone={onIntroDone} />;

  const lang = settings.uiLang || "en";
  const squadIds = settings.squad.length ? settings.squad : CHAT_MODELS.map((m) => m.id);
  const current = getModel(selected);
  const headerBehavior = behaviorSummary(behaviorFor(settings, settings.allModels ? squadIds[0] ?? selected : selected));
  const openBehavior = () => {
    setSettingsCat("behavior");
    setSettingsOpen(true);
  };
  const quick = [
    { icon: <Code className="h-5 w-5" />, title: "Build a website", desc: "Every AI codes it — press Run", act: () => setInput("Make a modern responsive landing page website for my coffee shop") },
    { icon: <ImageIcon className="h-5 w-5" />, title: "Create an image", desc: "19 creator AIs · each a different one", act: () => setCreator({ open: true, kind: "image" }) },
    { icon: <Swords className="h-5 w-5" />, title: "AI vs AI debate", desc: "3 rounds, live rebuttals", act: () => setDebate({ open: true, topic: "" }) },
    { icon: <FileText className="h-5 w-5" />, title: "Analyze a PDF", desc: "Summary, key points, Q&A", act: () => fileInputRef.current?.click() },
  ];

  return (
    <div className="relative flex h-dvh w-full overflow-hidden">
      <div className="og-backdrop" />
      <div className="og-grid" />
      {settings.anim?.particles && <Particles />}
      <input ref={fileInputRef} type="file" hidden multiple accept="image/*,video/*,.pdf,.txt,.md,.csv,.json" onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />

      <ErrorBoundary label="sidebar" fallback={() => null}>
      <Sidebar
        open={sidebarOpen && !settings.focusMode}
        onClose={() => setSidebarOpen(false)}
        chats={chats.filter((c) => !settings.archived.includes(c.id))}
        onArchive={(id) => {
          update({ archived: [...settings.archived, id] });
          if (chatIdRef.current === id) newChat();
          showToast("Chat archived — find it in Settings → Favorite");
        }}
        activeId={chatId}
        search={search}
        setSearch={setSearch}
        onSelect={openChat}
        onNew={newChat}
        onDelete={deleteChat}
        onDeleteAll={deleteAll}
        onGames={() => {
          setGamesOpen(true);
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onSocial={(tab) => {
          setSocial({ open: true, tab });
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        notifCount={notifCount}
        onPlay={(id) => {
          setGameStart(id);
          setGamesOpen(true);
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onTemplate={(t) => {
          setInput(t);
          if (window.innerWidth < 1024) setSidebarOpen(false);
          setFocusSignal((n) => n + 1);
        }}
        onPickModel={(id) => {
          selectModel(id);
          if (window.innerWidth < 1024) setSidebarOpen(false);
          setFocusSignal((n) => n + 1);
        }}
        user={user}
        userName={userName}
        onSettings={() => setSettingsOpen(true)}
        tabSignal={tabSignal}
      />
      </ErrorBoundary>

      <main
        className="relative z-10 flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <header className="og-panel relative z-20 flex h-16 shrink-0 items-center gap-1.5 border-x-0 border-t-0 px-2 transition-[margin] duration-300 sm:gap-2 sm:px-4" style={{ marginTop: headerHidden && !settings.alwaysOnTop ? -64 : 0 }}>
          <button className="og-btn h-10 w-10" onClick={() => (settings.focusMode ? update({ focusMode: false }) : setSidebarOpen((o) => !o))} aria-label="Toggle sidebar">
            <PanelLeft className="h-5 w-5" />
          </button>
          <button onClick={newChat} className="flex items-center gap-2" aria-label="Oggling AI home">
            <BrandLogo size={34} />
            <span className="hidden text-[15px] font-bold md:block">
              <span className="og-text-grad">Oggling</span> AI
            </span>
          </button>
          <div className="flex min-w-0 flex-1 justify-center">
            <ModelPicker selected={selected} allModels={settings.allModels} squad={settings.squad} onSelect={selectModel} favorites={settings.favoriteModels} blocked={settings.blocked} allLabel={tr(lang, "allModels")} />
          </div>
          {headerBehavior && (
            <button onClick={openBehavior} className="og-chip hidden h-8 max-w-[11rem] px-2.5 text-[11px] md:inline-flex" title="Human Behavior">
              <Footprints className="h-3.5 w-3.5 shrink-0 text-[var(--a3)]" />
              <span className="truncate">{headerBehavior.name}</span>
            </button>
          )}
          {settings.incognito && (
            <span className="og-chip hidden px-2 py-1 text-[10px] md:inline-flex" title="Incognito: nothing is saved">
              <EyeOff className="h-3 w-3" /> Incognito
            </span>
          )}
          <motion.button whileTap={{ scale: 0.9 }} className="og-btn h-10 gap-1.5 px-2.5" onClick={() => setGamesOpen(true)} title={tr(lang, "games")}>
            <Gamepad2 className="h-5 w-5 text-[var(--a3)]" />
            <span className="hidden text-sm font-semibold lg:inline">{tr(lang, "games")}</span>
          </motion.button>
          <button className="og-btn hidden h-10 w-10 sm:inline-flex" onClick={newChat} title="New chat">
            <Plus className="h-5 w-5" />
          </button>
          <button className="og-btn h-10 w-10" onClick={() => update({ theme: settings.theme === "dark" ? "light" : "dark" })} title="Dark / Light mode">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={settings.theme} initial={{ rotate: -90, scale: 0, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="flex">
                {settings.theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              </motion.span>
            </AnimatePresence>
          </button>
          <button className="og-btn h-10 w-10" onClick={() => setSettingsOpen(true)} title="Settings">
            <motion.span whileHover={{ rotate: 90 }} className="flex">
              <SettingsIcon className="h-5 w-5" />
            </motion.span>
          </button>
        </header>

        <div
          ref={scrollRef}
          onScroll={onScroll}
          onPointerDown={pauseScroll}
          onTouchStart={pauseScroll}
          onWheel={(e) => {
            if (e.deltaY < 0) pauseScroll();
          }}
          className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
        >
          <div ref={innerRef} className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-5 px-3 py-5 sm:px-4 sm:py-6">
            {messages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
                <BrandLogo size={88} glow className="og-float" />
                <h1 className="mt-5 text-2xl font-bold leading-tight sm:text-3xl">
                  {tr(lang, "hey")} {userName}, <span className="og-text-grad">{tr(lang, "today")}</span>
                </h1>
                <p className="mt-2 max-w-md text-sm text-[var(--muted)]">
                  {settings.allModels ? `All ${squadIds.length} AIs are listening — they'll answer and chat with each other.` : `${current?.name} is ready. Type @ to bring any AI friend into the chat.`}
                </p>
                {headerBehavior && (
                  <button onClick={openBehavior} className="og-chip mt-3 px-3 py-1.5 text-xs">
                    <Footprints className="h-3.5 w-3.5 text-[var(--a3)]" />
                    {settings.allModels ? `Human Behavior · ${headerBehavior.name}` : `${current?.name} ${headerBehavior.status} · ${headerBehavior.name}`}
                  </button>
                )}
                {chats.length > 0 && (
                  <div className="mt-5 w-full max-w-xl text-left">
                    <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--faint)]">
                      <HistoryIcon className="h-3.5 w-3.5" /> Continue where you left off
                    </div>
                    <div className="grid gap-1.5">
                      {chats.slice(0, 3).map((c) => (
                        <button key={c.id} onClick={() => void openChat(c.id)} className="og-chip h-11 justify-start gap-2 px-3 text-left text-sm !text-[var(--text)]">
                          <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                          <span className="shrink-0 text-[11px] text-[var(--faint)]">{new Date(c.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-6 grid w-full max-w-xl grid-cols-2 gap-2.5 sm:gap-3">
                  {quick.map((q, i) => (
                    <motion.button
                      key={q.title}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 * i }}
                      whileHover={{ y: -3 }}
                      onClick={q.act}
                      className="og-card flex flex-col items-start gap-2 p-3.5 text-left sm:p-4"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_22px_-4px_var(--a1)]">{q.icon}</span>
                      <span className="text-sm font-semibold">{q.title}</span>
                      <span className="text-[11px] leading-snug text-[var(--faint)]">{q.desc}</span>
                    </motion.button>
                  ))}
                </div>
                <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-1.5">
                  {MODELS.slice(0, 14).map((m, i) => (
                    <motion.button key={m.id} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 + i * 0.03 }} whileHover={{ y: -4, scale: 1.1 }} onClick={() => selectModel(m.id)} title={m.name} className={`rounded-full ${!settings.allModels && selected === m.id ? "ring-2 ring-[var(--a1)]" : ""}`}>
                      <ModelAvatar id={m.id} size={34} />
                    </motion.button>
                  ))}
                  <button onClick={() => { setSidebarOpen(true); setTabSignal((s) => ({ tab: "agents", focus: false, n: s.n + 1 })); }} className="og-chip h-[34px] px-3 text-xs">
                    +{MODELS.length - 14} more
                  </button>
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <ErrorBoundary key={m.id} label="message" fallback={() => <div className="og-chip mx-auto px-3 py-1 text-xs">This message couldn&apos;t be displayed</div>}>
                <MessageCard
                  m={m}
                  userName={userName}
                  userAvatar={user?.avatar}
                  typing={settings.anim?.typing === false ? "instant" : settings.typing}
                  onReply={onReply}
                  onMode={onMode}
                  onRegenerate={onRegen}
                  onSpeak={onSpeak}
                  onExplain={onExplain}
                  meId={user?.id ?? null}
                  friendAvatar={m.meta.author && m.meta.author.id !== user?.id ? members.find((x) => x.id === m.meta.author?.id)?.avatar ?? null : null}
                  gestures={settings.gestures}
                  onGesture={onGesture}
                  selected={selectedIds.includes(m.id)}
                  starred={settings.favorites.some((f) => f.id === m.id && f.type === "star")}
                  pinned={settings.favorites.some((f) => f.id === m.id && f.type === "pin")}
                />
                </ErrorBoundary>
              ))
            )}
          </div>
        </div>

        <AnimatePresence>
          {!atBottom && messages.length > 0 && (
            <motion.button
              initial={{ opacity: 0, y: 12, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.8 }}
              onClick={() => {
                stickRef.current = true;
                scrollToBottom();
              }}
              aria-label="Scroll to latest"
              className="og-primary absolute bottom-40 left-1/2 z-20 h-10 w-10 -translate-x-1/2"
            >
              <ArrowDown className="h-5 w-5" />
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {selectedIds.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} className="mx-auto mb-2 flex w-fit items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-1.5 shadow-2xl backdrop-blur-xl">
              <span className="px-2 text-xs font-semibold">{selectedIds.length} selected</span>
              <button className="og-btn h-8 gap-1 px-2 text-xs" onClick={() => {
                const txt = messagesRef.current.filter((x) => selectedIds.includes(x.id)).map((x) => `${speakerName(x, uname())}: ${plain(x)}`).join("\n\n");
                navigator.clipboard?.writeText(txt).catch(() => {});
                showToast("Copied");
              }}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
              <button className="og-btn h-8 gap-1 px-2 text-xs" onClick={() => {
                messagesRef.current.filter((x) => selectedIds.includes(x.id)).forEach((x) => toggleFav(x, "star", true));
                showToast("Added to favorites");
                setSelectedIds([]);
              }}>
                <Star className="h-3.5 w-3.5" /> Star
              </button>
              <button className="og-btn h-8 gap-1 px-2 text-xs text-rose-400" onClick={() => {
                messagesRef.current.filter((x) => selectedIds.includes(x.id)).forEach((x) => deleteMessage(x, true));
                showToast("Moved to trash");
                setSelectedIds([]);
              }}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button className="og-btn og-ico h-8 w-8" onClick={() => setSelectedIds([])} aria-label="Clear selection">
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <ErrorBoundary
          label="composer"
          fallback={(_e, reset) => (
            <div className="mx-auto mb-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              Typing box hit a snag
              <button className="og-chip px-3 py-1" onClick={reset}>
                Reload it
              </button>
            </div>
          )}
        >
        <Composer
          placeholder={tr(lang, "placeholder")}
          value={input}
          setValue={setInput}
          attachments={attachments}
          analyzing={analyzing}
          onFiles={onFiles}
          onRemoveAttachment={(id) => commitAtt(attRef.current.filter((a) => a.id !== id))}
          replyTo={replyTo}
          replyName={replyTo ? speakerName(replyTo, userName) : ""}
          onCancelReply={() => setReplyTo(null)}
          running={running}
          onSend={() => void handleSend()}
          onStop={stop}
          settings={settings}
          onToggleInternet={() => update({ internet: !settings.internet })}
          listening={listening}
          voiceMode={voiceMode}
          onMic={() => {
            if (listening) {
              try {
                recRef.current?.abort();
              } catch {
                /* ignore */
              }
              setListening(false);
            } else startListening();
          }}
          onTool={onTool}
          focusSignal={focusSignal}
        />
        </ErrorBoundary>

        <AnimatePresence>
          {dragging && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-3xl border-2 border-dashed border-[var(--a1)] bg-[color-mix(in_oklab,var(--bg)_75%,transparent)] backdrop-blur-sm">
              <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col items-center gap-3 text-center">
                <span className="og-primary h-16 w-16">
                  <Upload className="h-7 w-7" />
                </span>
                <div className="text-lg font-semibold">Drop files to analyze</div>
                <div className="text-sm text-[var(--muted)]">PDFs, documents, images and videos — the AIs will read and see them</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ErrorBoundary
        label="settings-panel"
        resetKey={settingsOpen}
        fallback={(e, reset) => (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="og-card flex max-w-sm flex-col items-center gap-3 p-6 text-center">
              <div className="font-bold">Settings hit a snag</div>
              <p className="text-xs text-[var(--muted)]">{e.message || "Something went wrong"} — the rest of the app is fine.</p>
              <div className="flex w-full gap-2">
                <button
                  className="og-btn h-10 flex-1 border border-[var(--border)]"
                  onClick={() => {
                    setSettingsOpen(false);
                    reset();
                  }}
                >
                  Close
                </button>
                <button
                  className="og-primary h-10 flex-1"
                  onClick={() => {
                    setSettings((cur) => ({ ...DEFAULT_SETTINGS, userName: cur.userName, selectedModel: cur.selectedModel }));
                    reset();
                  }}
                >
                  Repair settings
                </button>
              </div>
            </div>
          </div>
        )}
      >
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        update={update}
        memories={memories}
        onAddMemory={(text) => {
          api<{ memories: Memory[] }>("/api/memories", { method: "POST", json: { content: text } })
            .then((r) => setMemories(r.memories))
            .catch(() => {});
        }}
        onDeleteMemory={(id) => {
          fetch(`/api/memories${id ? `?id=${id}` : ""}`, { method: "DELETE" })
            .then((r) => r.json())
            .then((r: { memories?: Memory[] }) => {
              if (Array.isArray(r.memories)) setMemories(r.memories);
            })
            .catch(() => {});
        }}
        onClearChats={deleteAll}
        onLogout={logout}
        onDeleteAccount={deleteAccount}
        provider={user?.provider ?? "guest"}
        user={user}
        onUser={(u) => {
          setUser(u);
          userRef.current = u;
        }}
        chats={chats}
        onOpenChat={openChat}
        onRestoreTrash={restoreTrash}
        onDeleteData={deleteData}
        toast={showToast}
        onAccountDone={onAccountDone}
        startCat={settingsCat}
        onStartUsed={() => setSettingsCat(null)}
      />
      </ErrorBoundary>
      <Modal open={desk !== null} onClose={() => setDesk(null)} title="Jarvis · account desk" icon={<ShieldCheck className="h-5 w-5" />}>
        {desk && (
          <ErrorBoundary label="account-desk">
            <JarvisAuth
              key={desk}
              embedded
              start={desk}
              user={user}
              onDone={(u, st, how) => {
                setDesk(null);
                onAccountDone(u, st, how === "login" || how === "reset" ? "login" : "register");
              }}
              onUpdated={(u, f) => {
                setUser(u);
                userRef.current = u;
                if (f === "name") update({ userName: u.name });
                showToast(f === "password" ? "Password changed" : f === "email" ? "Email changed" : f === "username" ? `Username is now @${u.username}` : `Name changed to ${u.name}`);
              }}
            />
          </ErrorBoundary>
        )}
      </Modal>
      <ErrorBoundary label="social" resetKey={social.open} fallback={() => null}>
        <SocialPanel
          open={social.open}
          tab={social.tab}
          setTab={(tab) => setSocial({ open: true, tab })}
          onClose={() => setSocial((x) => ({ ...x, open: false }))}
          user={user}
          unread={notifCount}
          onOpenChat={(id) => {
            setSocial((x) => ({ ...x, open: false }));
            void loadChats();
            void openChat(id);
          }}
          onNeedAccount={() => {
            setSocial((x) => ({ ...x, open: false }));
            setSettingsCat("profile");
            setSettingsOpen(true);
          }}
          onChanged={() => void refreshNotifs()}
          toast={showToast}
        />
      </ErrorBoundary>
      <ErrorBoundary
        label="games"
        resetKey={gamesOpen}
        fallback={(_e, reset) => (
          <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[var(--bg)] p-6">
            <div className="og-card flex max-w-sm flex-col items-center gap-3 p-6 text-center">
              <div className="font-bold">Games hit a snag</div>
              <button
                className="og-primary h-10 px-6"
                onClick={() => {
                  setGamesOpen(false);
                  reset();
                }}
              >
                Back to chat
              </button>
            </div>
          </div>
        )}
      >
      <GameHub open={gamesOpen} onClose={() => setGamesOpen(false)} userName={userName} start={gameStart} onStartUsed={() => setGameStart(null)} onGameEnd={postGameReport} />
      </ErrorBoundary>
      <ContextMenu
        m={menuFor}
        starred={menuFor ? settings.favorites.some((f) => f.id === menuFor.id && f.type === "star") : false}
        pinned={menuFor ? settings.favorites.some((f) => f.id === menuFor.id && f.type === "pin") : false}
        onAction={(a) => menuFor && doGesture(a, menuFor)}
        onClose={() => setMenuFor(null)}
      />
      <Lightbox data={lightbox} onClose={() => setLightbox(null)} />
      <Toast text={toastMsg} />
      <DebateModal open={debate.open} initialTopic={debate.topic} onClose={() => setDebate({ open: false, topic: "" })} onStart={startDebate} />
      <TaskModal open={task.open} initialGoal={task.goal} onClose={() => setTask({ open: false, goal: "" })} onStart={startTask} />
      <CreatorModal
        open={creator.open}
        kind={creator.kind}
        setKind={(k) => setCreator({ open: true, kind: k })}
        onClose={() => setCreator((c) => ({ ...c, open: false }))}
        onCreate={(kind, prompt, extra) => {
          setCreator((c) => ({ ...c, open: false }));
          if (kind === "image") createImage(prompt, { size: extra.size, single: extra.single });
          else if (kind === "video") createVideo(prompt, { single: extra.single });
          else createFile(prompt, extra.fileName || "oggling-file.txt");
        }}
      />
    </div>
  );
}
