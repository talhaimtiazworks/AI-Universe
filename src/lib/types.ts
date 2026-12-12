export type AttachmentKind = "image" | "video" | "pdf" | "text" | "file";

export interface Attachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  mime: string;
  size: number;
  /** compressed preview (images) or poster frame (videos) */
  dataUrl?: string;
  /** sampled frames for videos (sent to vision models) */
  frames?: string[];
  /** extracted text for documents */
  text?: string;
  /** what the AI saw in this attachment */
  description?: string;
  /** object URL (client only, not persisted) */
  localUrl?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source?: string;
}

export interface GameSummary {
  title: string;
  headline?: string;
  rows: Array<{ name: string; value: string; isUser?: boolean; id?: string; color?: string }>;
  events?: string[];
  notes?: string[];
  partial?: boolean;
}

export interface MessageMeta {
  /** the human who wrote a user message (group chats) */
  author?: { id: string; name: string; username?: string };
  attachments?: Attachment[];
  mentions?: string[];
  replyTo?: { id: string; name: string; text: string };
  kind?: "text" | "image" | "video" | "search" | "debate" | "task" | "file" | "error" | "notice" | "game";
  game?: GameSummary;
  images?: string[];
  video?: { url: string; note?: string; poster?: string; ext?: string };
  sources?: SearchResult[];
  mode?: string;
  file?: { name: string; content: string };
  route?: string;
  label?: string;
  /** typing-indicator text while the AI is busy (e.g. "Jarvis is sleeping…") */
  status?: string;
  switchedTo?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  modelId?: string | null;
  content: string;
  meta: MessageMeta;
  createdAt: string;
  streaming?: boolean;
}

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
  isGroup?: boolean;
}

export interface AppUser {
  id: string;
  name: string;
  email?: string | null;
  avatar?: string | null;
  provider: string;
  username?: string | null;
  dob?: string | null;
  hasPassword?: boolean;
  emailVerified?: boolean;
}

export type UiTheme =
  | "nebula" | "aurora" | "sakura" | "ocean" | "holo" | "neon" | "velvet" | "matrix" | "space"
  | "deepblue" | "cleanlight" | "crimson" | "emerald" | "arctic" | "galaxy" | "mono" | "candy";

export type GestureAction = "none" | "reply" | "favorite" | "pin" | "copy" | "fullscreen" | "select" | "menu" | "forward" | "delete" | "speak";
export interface Gestures {
  single: GestureAction;
  double: GestureAction;
  long: GestureAction;
  swipeLeft: GestureAction;
  swipeRight: GestureAction;
}
export interface FavItem {
  id: string;
  chatId: string | null;
  text: string;
  by: string;
  at: string;
  type: "star" | "pin";
}
export interface TrashItem {
  id: string;
  chatId: string | null;
  message: ChatMessage;
  at: string;
}

export interface Settings {
  theme: "dark" | "light";
  uiTheme: UiTheme;
  allModels: boolean;
  aiToAi: boolean;
  maxRounds: number; // 0 = unlimited
  persona: string;
  mode: string;
  userName: string;
  voiceReplies: boolean;
  typing: "smooth" | "fast" | "instant";
  fontSize: "sm" | "md" | "lg";
  bubble: "glow" | "glass" | "solid" | "outline" | "neu" | "minimal";
  enterToSend: boolean;
  autoSwitch: boolean;
  internet: boolean;
  memoryOn: boolean;
  reduceMotion: boolean;
  language: string;
  squad: string[];
  /** whole video / image team works on every media request */
  mediaTeams: boolean;
  /** any uploaded video is edited by every video AI */
  autoVideoEdit: boolean;
  composerStyle: "rounded" | "sharp" | "neon";
  gestures: Gestures;
  thinking: boolean;
  focusMode: boolean;
  alwaysOnTop: boolean;
  fontPx: number;
  incognito: boolean;
  blurMedia: boolean;
  blocked: string[];
  anim: { typing: boolean; slide: boolean; glow: boolean; particles: boolean };
  favorites: FavItem[];
  favoriteModels: string[];
  archived: string[];
  trash: TrashItem[];
  uiLang: string;
  selectedModel: string;
  behaviors: string[];
  behaviorTargets: string[];
  behaviorRoutine: boolean;
  behaviorRealism: boolean;
  behaviorCustom: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  uiTheme: "nebula",
  allModels: false,
  aiToAi: true,
  maxRounds: 0,
  persona: "",
  mode: "friends",
  userName: "",
  voiceReplies: false,
  typing: "smooth",
  fontSize: "md",
  bubble: "glow",
  enterToSend: true,
  autoSwitch: true,
  internet: false,
  memoryOn: true,
  reduceMotion: false,
  language: "auto",
  squad: [],
  mediaTeams: true,
  autoVideoEdit: true,
  composerStyle: "rounded",
  gestures: { single: "none", double: "reply", long: "menu", swipeLeft: "reply", swipeRight: "favorite" },
  thinking: false,
  focusMode: false,
  alwaysOnTop: true,
  fontPx: 15,
  incognito: false,
  blurMedia: false,
  blocked: [],
  anim: { typing: true, slide: true, glow: true, particles: false },
  favorites: [],
  favoriteModels: [],
  archived: [],
  trash: [],
  uiLang: "en",
  selectedModel: "jarvis",
  behaviors: [],
  behaviorTargets: [],
  behaviorRoutine: false,
  behaviorRealism: true,
  behaviorCustom: "",
};

/** compact message shape sent to /api/chat */
export interface WireMessage {
  role: "user" | "assistant" | "system";
  modelId?: string | null;
  /** display name of the human who wrote this (group chats) */
  author?: string;
  content: string;
  notes?: string;
  images?: string[];
}

export interface ChatTask {
  type: "debate" | "build" | "explain" | "doc" | "file" | "media" | "search" | "game";
  side?: "for" | "against";
  round?: number;
  rounds?: number;
  topic?: string;
  opponent?: string;
  step?: "html" | "review" | "css";
  goal?: string;
  fileName?: string;
}

/** Repairs settings coming from storage/server so a malformed field can never crash the UI. */
export function normalizeSettings(raw: unknown): Partial<Settings> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  for (const k of ["squad", "blocked", "favorites", "favoriteModels", "archived", "trash", "behaviors", "behaviorTargets"]) {
    if (k in r && !Array.isArray(r[k])) delete r[k];
  }
  if (Array.isArray(r.favorites)) r.favorites = (r.favorites as unknown[]).filter((f) => f && typeof f === "object" && typeof (f as FavItem).id === "string");
  if (Array.isArray(r.trash)) r.trash = (r.trash as unknown[]).filter((t) => t && typeof t === "object" && (t as TrashItem).message && typeof (t as TrashItem).message === "object");
  for (const k of ["gestures", "anim"] as const) {
    if (k in r && (typeof r[k] !== "object" || r[k] === null || Array.isArray(r[k]))) delete r[k];
  }
  if (r.gestures) r.gestures = { ...DEFAULT_SETTINGS.gestures, ...(r.gestures as object) };
  if (r.anim) r.anim = { ...DEFAULT_SETTINGS.anim, ...(r.anim as object) };
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (k in r && r[k] !== undefined && typeof r[k] !== typeof v) delete r[k];
  }
  return r as Partial<Settings>;
}
