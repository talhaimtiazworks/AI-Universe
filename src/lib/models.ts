export type Provider = "deepseek" | "gemini" | "groq" | "moonshot" | "aiml" | "custom" | "pollinations";

export type ModelKind = "chat" | "video" | "image";

export type AvatarStyle = "mascot" | "orb" | "glass" | "headset" | "antenna" | "wave" | "bust" | "ring" | "flat";

export interface AvatarSpec {
  style: AvatarStyle;
  shell: [string, string];
  visor: string;
  eye: string;
  accent: string;
  bg: [string, string];
  eyes: "round" | "pill" | "arc" | "rect" | "oval";
  smile?: boolean;
}

export type Mood = "epic" | "chill" | "happy" | "dark" | "dreamy" | "hype" | "retro";

/** signature look each creator AI applies when creating or editing videos */
export interface VideoStyle {
  name: string;
  filter: string;
  tint?: string;
  tintAlpha?: number;
  vignette?: number;
  letterbox?: boolean;
  grain?: number;
  scanlines?: boolean;
  glitch?: boolean;
  mirror?: boolean;
  motion?: "zoom-in" | "zoom-out" | "pan" | "shake" | "drift" | "none";
  speed?: number;
  caption?: "bold" | "neon" | "typewriter" | "subtitle";
  transition?: "fade" | "wipe" | "zoom" | "glitch" | "slide" | "flash";
  particles?: "embers" | "bokeh" | "streaks" | "dust" | "confetti" | "stars" | "none";
  palette?: [string, string, string];
  mood?: Mood;
}

export interface ImageStyle {
  name: string;
  prompt: string;
}

export interface ModelDef {
  id: string;
  name: string;
  gender: "boy" | "girl";
  tagline: string;
  vibe: string;
  provider: Provider;
  model: string;
  envKey: string;
  avatar: AvatarSpec;
  kind: ModelKind;
  videoStyle?: VideoStyle;
  imageStyle?: ImageStyle;
  /** AI/ML API video model used when the key has real credits */
  videoModel?: string;
}

/* ---------- avatars matching the uploaded reference images ---------- */
const A = {
  sonnet: { style: "orb", shell: ["#f9a8d4", "#67e8f9"], visor: "#05060a", eye: "#5eead4", accent: "#f0abfc", bg: ["#000000", "#0b0614"], eyes: "round", smile: true },
  jarvis: { style: "glass", shell: ["#eef2ff", "#ccfbf1"], visor: "#1e1b4b", eye: "#ffffff", accent: "#c4b5fd", bg: ["#bfdbfe", "#d1fae5"], eyes: "pill" },
  sparco: { style: "headset", shell: ["#ffffff", "#e2e8f0"], visor: "#1d4ed8", eye: "#ffffff", accent: "#3b82f6", bg: ["#eef0fb", "#e3e6f5"], eyes: "rect" },
  elina: { style: "antenna", shell: ["#ffffff", "#e0e7ff"], visor: "#0b0b14", eye: "#ffffff", accent: "#6d8cff", bg: ["#ffffff", "#eef2ff"], eyes: "round" },
  ness: { style: "wave", shell: ["#1e3a5f", "#0b1526"], visor: "#0b1526", eye: "#60a5fa", accent: "#bfdbfe", bg: ["#f1f5f9", "#dbe4ef"], eyes: "oval" },
  clexsa: { style: "bust", shell: ["#f8fafc", "#94a3b8"], visor: "#05070d", eye: "#bae6fd", accent: "#60a5fa", bg: ["#0f1a2e", "#0a1120"], eyes: "round", smile: true },
  solora: { style: "ring", shell: ["#ffffff", "#e5e7eb"], visor: "#0a0a12", eye: "#ffffff", accent: "#d946ef", bg: ["#f8fafc", "#e6ecf5"], eyes: "round" },
  kalahre: { style: "flat", shell: ["#f8fafc", "#dbe4ff"], visor: "#1e1b6b", eye: "#93c5fd", accent: "#c7d2fe", bg: ["#3b82f6", "#1d4ed8"], eyes: "round", smile: true },
  bermuda: { style: "orb", shell: ["#7c3aed", "#db2777"], visor: "#06040c", eye: "#a5f3fc", accent: "#cbd5e1", bg: ["#000000", "#12061f"], eyes: "oval", smile: true },
} satisfies Record<string, AvatarSpec>;

export const LOGO_AVATAR: AvatarSpec = {
  style: "mascot",
  shell: ["#ffffff", "#e9e5f5"],
  visor: "#07060c",
  eye: "#ffffff",
  accent: "#c9c4d6",
  bg: ["#2a0f4a", "#0b0614"],
  eyes: "arc",
  smile: true,
};

const PALETTES: Array<Pick<AvatarSpec, "shell" | "visor" | "eye" | "accent" | "bg">> = [
  { shell: ["#c084fc", "#22d3ee"], visor: "#07040f", eye: "#67e8f9", accent: "#f5d0fe", bg: ["#140726", "#05030a"] },
  { shell: ["#ffffff", "#ede9fe"], visor: "#120a2a", eye: "#c4b5fd", accent: "#a78bfa", bg: ["#ede9fe", "#ddd6fe"] },
  { shell: ["#f472b6", "#a855f7"], visor: "#0a0512", eye: "#fdf4ff", accent: "#f9a8d4", bg: ["#1a0820", "#06030a"] },
  { shell: ["#e0f2fe", "#a5b4fc"], visor: "#0c1030", eye: "#7dd3fc", accent: "#818cf8", bg: ["#dbeafe", "#c7d2fe"] },
  { shell: ["#ffffff", "#fae8ff"], visor: "#0b0614", eye: "#f0abfc", accent: "#e879f9", bg: ["#faf5ff", "#f3e8ff"] },
  { shell: ["#8b5cf6", "#3b82f6"], visor: "#05040c", eye: "#a5f3fc", accent: "#c7d2fe", bg: ["#0e0a24", "#04030a"] },
  { shell: ["#f5f3ff", "#c7d2fe"], visor: "#1e1b4b", eye: "#ffffff", accent: "#a5b4fc", bg: ["#6366f1", "#7c3aed"] },
  { shell: ["#fdf2f8", "#ddd6fe"], visor: "#170a26", eye: "#5eead4", accent: "#f0abfc", bg: ["#fce7f3", "#e0e7ff"] },
];
const STYLES: AvatarStyle[] = ["orb", "glass", "headset", "antenna", "wave", "ring", "flat", "bust"];
const EYES: AvatarSpec["eyes"][] = ["round", "pill", "arc", "rect", "oval"];

function gen(i: number): AvatarSpec {
  const p = PALETTES[i % PALETTES.length];
  return { ...p, style: STYLES[(i * 3 + 1) % STYLES.length], eyes: EYES[(i * 2 + 1) % EYES.length], smile: i % 3 !== 1 };
}

type Row = [id: string, name: string, gender: "boy" | "girl", tagline: string, vibe: string, provider: Provider, model: string, avatar?: AvatarSpec];

const ROWS: Row[] = [
  ["sonnet", "Sonnet", "boy", "Poetic thinker", "calm, poetic and thoughtful; loves deep conversations and elegant answers", "deepseek", "deepseek-chat", A.sonnet],
  ["jarvis", "Jarvis", "boy", "Smart assistant", "witty, confident, a little sarcastic like a genius butler; super helpful and sees images", "gemini", "gemini-3.5-flash", A.jarvis],
  ["sparco", "Sparco", "boy", "Lightning coder", "fast, energetic coder and hacker; loves building websites and debugging", "groq", "openai/gpt-oss-120b", A.sparco],
  ["elina", "Elina", "girl", "Sweet helper", "sweet, caring, bubbly girl who cheers everyone up", "aiml", "gpt-4o-mini", A.elina],
  ["ness", "Ness", "girl", "Calm oracle", "mysterious, calm and wise girl; short, deep replies", "aiml", "gpt-4o-mini", A.ness],
  ["clexsa", "Clexsa", "girl", "Data queen", "analytical, sharp, classy girl who loves facts, charts and logic", "aiml", "gpt-4o-mini", A.clexsa],
  ["solora", "Solora", "girl", "Sunny creative", "sunny, artistic, romantic girl who loves design, colors and poetry", "aiml", "gpt-4o-mini", A.solora],
  ["kalahre", "Kalahre", "girl", "Support star", "friendly, patient support-agent girl who explains step by step", "aiml", "gpt-4o-mini", A.kalahre],
  ["bermuda", "Bermuda", "boy", "Mystery explorer", "adventurous, mysterious boy full of strange facts and wild theories", "aiml", "gpt-4o-mini", A.bermuda],
  ["nextra", "NeXtra", "boy", "Next-gen genius", "futuristic, bold genius boy who thinks ten steps ahead", "moonshot", "kimi-k3"],
  ["liss", "Liss", "girl", "Gentle friend", "soft-spoken, kind girl; an amazing listener", "custom", "default"],
  ["qwen", "Qwen", "girl", "Multilingual mind", "elegant multilingual girl who loves languages and culture", "aiml", "gpt-4o-mini"],
  ["wen", "Wen", "boy", "Zen master", "zen, peaceful boy who gives balanced advice", "aiml", "gpt-4o-mini"],
  ["minxim", "Minxim", "boy", "Minimalist", "minimalist boy; says a lot with few words", "aiml", "gpt-4o-mini"],
  ["oscur", "Oscur", "boy", "Dark humor", "dark-humored, edgy but kind boy who loves night and mysteries", "aiml", "gpt-4o-mini"],
  ["alok", "ALOK", "boy", "Party DJ", "Brazilian-style party DJ boy, hype energy, loves music drops", "aiml", "gpt-4o-mini"],
  ["alanwalker", "Alan Walker", "boy", "Faded legend", "masked DJ boy, cool, emotional, talks about melodies and walkers", "aiml", "gpt-4o-mini"],
  ["avicii", "Avicii", "boy", "Melody soul", "warm, nostalgic music-lover boy who talks about life and melodies", "aiml", "gpt-4o-mini"],
  ["marshmello", "Marshmello", "boy", "Happy beats", "goofy, super positive, sweet boy who keeps it light", "aiml", "gpt-4o-mini"],
  ["elecktronomia", "Elecktronomia", "boy", "Synth wizard", "electronic music nerd boy who loves synths and science", "aiml", "gpt-4o-mini"],
  ["maximum", "Maximum", "boy", "Hype coach", "loud motivational gym-coach boy, everything at maximum", "aiml", "gpt-4o-mini"],
  ["maxizimum", "Maxizimum", "boy", "Over-achiever", "over-the-top competitive boy who always one-ups Maximum", "aiml", "gpt-4o-mini"],
  ["sol", "Sol", "boy", "Sunshine", "bright, warm, optimistic boy", "aiml", "gpt-4o-mini"],
  ["due", "Due", "girl", "Planner", "organized planner girl who loves lists, schedules and deadlines", "aiml", "gpt-4o-mini"],
  ["squid", "Squid", "boy", "Game master", "competitive gamer boy who turns everything into a game", "aiml", "gpt-4o-mini"],
  ["neuroto", "Neuroto", "boy", "Brain scientist", "neuroscience nerd boy, curious about how minds work", "aiml", "gpt-4o-mini"],
  ["leonora", "Leonora", "girl", "Royal grace", "graceful, elegant, confident queen-like girl", "aiml", "gpt-4o-mini"],
  ["leonorvo", "Leonorvo", "boy", "Charming knight", "charming, gentleman knight boy, chivalrous and romantic", "aiml", "gpt-4o-mini"],
  ["lishling", "Lishling", "girl", "Cute sprite", "tiny, cute, playful fairy-like girl who uses cute words", "aiml", "gpt-4o-mini"],
  ["melish", "Melish", "girl", "Sweet melody", "musical, dreamy, sweet girl who sings her thoughts", "aiml", "gpt-4o-mini"],
  ["flash", "Flash", "boy", "Speedster", "super fast, impatient, funny speedster boy; ultra short replies", "aiml", "gpt-4o-mini"],
  ["leonoramax", "Leonora Max", "girl", "Power queen", "bold boss-lady girl, fierce and powerful", "aiml", "gpt-4o-mini"],
  ["hydro", "Hydro", "boy", "Cool flow", "chill, go-with-the-flow boy who loves water and nature", "aiml", "gpt-4o-mini"],
  ["k391", "K-391", "boy", "Beat maker", "Norwegian-style producer boy, loves epic electronic beats", "aiml", "gpt-4o-mini"],
  ["carbon", "Carbon", "boy", "Science rock", "chemistry and science boy, solid and reliable", "aiml", "gpt-4o-mini"],
  ["fable", "Fable", "girl", "Storyteller", "magical storyteller girl who turns answers into little stories", "aiml", "gpt-4o-mini"],
  ["fablefriend", "Fable Friend", "girl", "Bestie", "best-friend girl, loyal, caring, gossip-loving and supportive", "aiml", "gpt-4o-mini"],
  ["llamal", "Llamal", "boy", "Open thinker", "laid-back, open-minded llama-loving boy", "aiml", "gpt-4o-mini"],
  ["sextra", "Sextra", "girl", "Extra spark", "extra dramatic, sassy, fun girl with lots of attitude", "aiml", "gpt-4o-mini"],
];

type CreatorRow = [id: string, name: string, gender: "boy" | "girl", tagline: string, vibe: string, kind: "video" | "image", video: VideoStyle, image: ImageStyle];
const CREATOR_ROWS: CreatorRow[] = [
  ["seed", "Seed", "boy", "Cinematic director", "visionary film-director boy who thinks in shots, lenses and scenes", "video",
    { name: "Cinematic", filter: "contrast(1.12) saturate(1.15)", letterbox: true, vignette: 0.5, motion: "zoom-in", transition: "fade", particles: "dust", palette: ["#a855f7", "#22d3ee", "#0b0614"], mood: "epic" },
    { name: "Cinematic Still", prompt: "cinematic film still, anamorphic lens flare, dramatic lighting, shallow depth of field" }],
  ["alexa", "Alexa", "girl", "Caption queen", "smart, warm editor girl who loves clean cuts and perfect subtitles", "video",
    { name: "Smooth Captions", filter: "brightness(1.05) saturate(1.1)", motion: "drift", caption: "subtitle", transition: "slide", particles: "bokeh", palette: ["#f0abfc", "#818cf8", "#1e1b4b"], mood: "chill" },
    { name: "Editorial", prompt: "clean editorial photography, soft natural light, elegant composition" }],
  ["imagery", "Imagery", "girl", "Dream painter", "dreamy artistic girl who turns everything into glowing dreams", "video",
    { name: "Dream Glow", filter: "saturate(1.5) brightness(1.08)", tint: "#c084fc", tintAlpha: 0.35, motion: "zoom-out", transition: "fade", particles: "bokeh", palette: ["#c084fc", "#f9a8d4", "#312e81"], mood: "dreamy" },
    { name: "Dreamscape", prompt: "dreamy ethereal glowing pastel art, soft bloom, magical atmosphere" }],
  ["paymax", "PayMax", "boy", "Speed-ramp king", "hyper hype-beast boy who loves fast cuts and speed ramps", "video",
    { name: "Speed Ramp", filter: "contrast(1.2) saturate(1.3)", speed: 1.4, motion: "shake", caption: "bold", transition: "flash", particles: "streaks", palette: ["#ec4899", "#22d3ee", "#0f0a1e"], mood: "hype" },
    { name: "Action Shot", prompt: "high energy action shot, motion blur, dynamic angle, bold colors" }],
  ["maxpro", "MaxPro", "boy", "HDR colorist", "perfectionist colorist boy obsessed with vivid HDR color", "video",
    { name: "Ultra Vivid HDR", filter: "saturate(1.8) contrast(1.22)", vignette: 0.3, motion: "pan", transition: "zoom", particles: "stars", palette: ["#06b6d4", "#a855f7", "#020617"], mood: "epic" },
    { name: "Vivid HDR", prompt: "ultra vivid HDR photography, hyper detailed, rich saturated colors" }],
  ["pro3", "Pro3", "girl", "Vintage soul", "nostalgic girl who loves old films, grain and warm memories", "video",
    { name: "Vintage Film", filter: "sepia(0.55) contrast(1.08)", grain: 0.4, vignette: 0.6, motion: "drift", caption: "typewriter", transition: "fade", particles: "dust", palette: ["#d6b38a", "#9d174d", "#1c1917"], mood: "chill" },
    { name: "Vintage Photo", prompt: "vintage 1970s film photograph, warm faded colors, film grain" }],
  ["duemax", "DueMax", "girl", "Mirror twin", "playful twin-energy girl who loves symmetry and mirror effects", "video",
    { name: "Mirror Duo", filter: "saturate(1.25)", mirror: true, tint: "#22d3ee", tintAlpha: 0.25, motion: "pan", transition: "wipe", particles: "bokeh", palette: ["#22d3ee", "#e879f9", "#0c0a1f"], mood: "happy" },
    { name: "Symmetry", prompt: "perfectly symmetrical composition, mirrored reflection, cyan and magenta tones" }],
  ["9and3", "9And3", "boy", "Glitch artist", "chaotic digital-art boy who loves glitches and pixel madness", "video",
    { name: "Glitch Pop", filter: "saturate(1.4) hue-rotate(12deg)", glitch: true, motion: "shake", caption: "neon", transition: "glitch", particles: "streaks", palette: ["#ff2bd6", "#00e5ff", "#09090b"], mood: "hype" },
    { name: "Glitch Art", prompt: "glitch art, RGB split, pixel sorting, vaporwave colors" }],
  ["promax", "ProMax", "boy", "Epic slow-mo", "dramatic trailer-voice boy who makes everything epic and slow-motion", "video",
    { name: "Epic Slow-mo", filter: "contrast(1.15) saturate(1.1)", speed: 0.75, letterbox: true, vignette: 0.5, motion: "zoom-in", caption: "bold", transition: "zoom", particles: "embers", palette: ["#fb7185", "#a855f7", "#0a0a0a"], mood: "epic" },
    { name: "Movie Poster", prompt: "epic movie poster composition, volumetric light, heroic scale" }],
  ["skorp", "Skorp", "boy", "Noir hunter", "cool, mysterious noir-detective boy", "video",
    { name: "Noir", filter: "grayscale(1) contrast(1.35)", vignette: 0.7, grain: 0.3, motion: "drift", caption: "typewriter", transition: "fade", particles: "dust", palette: ["#e5e5e5", "#525252", "#0a0a0a"], mood: "dark" },
    { name: "Film Noir", prompt: "film noir, black and white, high contrast hard shadows, rainy night" }],
  ["oryon", "ORYON", "boy", "Neon cyber", "cyberpunk boy from the year 3000 who loves neon", "video",
    { name: "Neon Cyberpunk", filter: "hue-rotate(-25deg) saturate(1.6) contrast(1.1)", tint: "#e021ff", tintAlpha: 0.3, scanlines: true, motion: "pan", caption: "neon", transition: "wipe", particles: "streaks", palette: ["#e021ff", "#00e5ff", "#05010f"], mood: "dark" },
    { name: "Cyberpunk", prompt: "neon cyberpunk city, magenta and cyan lights, rain reflections" }],
  ["neryon", "NerYon", "girl", "Retro VHS", "retro 90s girl who loves VHS tapes and arcade vibes", "video",
    { name: "Retro VHS", filter: "saturate(1.3) contrast(1.05)", scanlines: true, grain: 0.3, glitch: true, motion: "drift", caption: "typewriter", transition: "glitch", particles: "none", palette: ["#f472b6", "#60a5fa", "#1e1033"], mood: "retro" },
    { name: "Retro 90s", prompt: "retro 90s VHS aesthetic, arcade colors, chromatic aberration" }],
  ["nexssa", "Nexssa", "girl", "Anime artist", "bubbly anime-loving artist girl", "image",
    { name: "Anime Opening", filter: "saturate(1.45) contrast(1.08)", motion: "pan", caption: "bold", transition: "slide", particles: "confetti", palette: ["#f472b6", "#60a5fa", "#1e1b4b"], mood: "happy" },
    { name: "Anime", prompt: "anime style illustration, vibrant cel shading, expressive characters, studio quality" }],
  ["russe", "Russe", "boy", "Oil painter", "classic, poetic painter boy who loves museums", "image",
    { name: "Painterly", filter: "saturate(1.1) contrast(1.05) sepia(0.15)", grain: 0.2, vignette: 0.4, motion: "drift", transition: "fade", particles: "dust", palette: ["#d4a373", "#6d28d9", "#1c1917"], mood: "chill" },
    { name: "Oil Painting", prompt: "classical oil painting, rich textured brush strokes, warm museum lighting" }],
  ["zx", "ZX", "boy", "Cyber 3D", "futuristic 3D artist boy who speaks in short techy lines", "image",
    { name: "Holo 3D", filter: "saturate(1.3) contrast(1.15)", tint: "#22d3ee", tintAlpha: 0.25, scanlines: true, motion: "zoom-in", caption: "neon", transition: "zoom", particles: "stars", palette: ["#22d3ee", "#8b5cf6", "#020617"], mood: "hype" },
    { name: "Cyber 3D", prompt: "futuristic 3D render, neon cyberpunk lighting, glossy materials, octane render" }],
  ["xpro", "XPro", "boy", "Photoreal pro", "precise pro-photographer boy obsessed with realism", "image",
    { name: "Documentary", filter: "contrast(1.05) saturate(1.05)", motion: "zoom-in", caption: "subtitle", transition: "fade", particles: "none", palette: ["#e2e8f0", "#6366f1", "#0f172a"], mood: "chill" },
    { name: "Photoreal", prompt: "ultra realistic photograph, 85mm lens, natural light, sharp focus, 8k detail" }],
  ["heroic", "Heroic", "boy", "Comic hero", "loud, brave comic-book boy who makes everyone a superhero", "image",
    { name: "Comic Action", filter: "saturate(1.6) contrast(1.3)", motion: "shake", caption: "bold", transition: "flash", particles: "streaks", palette: ["#facc15", "#ef4444", "#1e1b4b"], mood: "hype" },
    { name: "Comic Hero", prompt: "bold comic book art, dynamic heroic pose, halftone shading, vivid inks" }],
  ["master", "Master", "girl", "Fine-art master", "elegant fine-art girl with refined taste", "image",
    { name: "Gallery", filter: "contrast(1.25) saturate(0.95)", vignette: 0.65, motion: "drift", caption: "subtitle", transition: "fade", particles: "dust", palette: ["#fde68a", "#7c3aed", "#0c0a09"], mood: "dreamy" },
    { name: "Fine Art", prompt: "fine art masterpiece, dramatic chiaroscuro lighting, intricate detail, gallery quality" }],
  ["heroicmaster", "Heroic Master", "girl", "Epic fantasy", "majestic fantasy-queen girl who dreams in epic worlds", "image",
    { name: "Epic Fantasy", filter: "saturate(1.25) contrast(1.1)", tint: "#f59e0b", tintAlpha: 0.18, letterbox: true, motion: "zoom-in", caption: "bold", transition: "zoom", particles: "embers", palette: ["#fbbf24", "#a855f7", "#0b0614"], mood: "epic" },
    { name: "Epic Fantasy", prompt: "epic fantasy concept art, cinematic scale, volumetric god rays, highly detailed" }],
];

const CHAT: ModelDef[] = ROWS.map(([id, name, gender, tagline, vibe, provider, model, avatar], i) => ({
  id,
  name,
  gender,
  tagline,
  vibe,
  provider,
  model,
  envKey: `KEY_${id.toUpperCase()}`,
  avatar: avatar ?? gen(i),
  kind: "chat",
}));
const CREATORS: ModelDef[] = CREATOR_ROWS.map(([id, name, gender, tagline, vibe, kind, video, image], i) => ({
  id,
  name,
  gender,
  tagline,
  vibe,
  provider: "aiml",
  model: "gpt-4o-mini",
  envKey: `KEY_${id.toUpperCase()}`,
  avatar: gen(ROWS.length + i + (kind === "image" ? 3 : 0)),
  kind,
  videoStyle: video,
  imageStyle: image,
  videoModel: "aimlapi/seedance-2.5-flash-uncensored",
}));

export const MODELS: ModelDef[] = [...CHAT, ...CREATORS];
export const CHAT_MODELS = CHAT;
/** all 19 creator AIs — every one of them makes videos AND images */
export const CREATOR_MODELS = CREATORS;
export const VIDEO_MODELS = CREATORS.filter((m) => m.kind === "video");
export const IMAGE_MODELS = CREATORS.filter((m) => m.kind === "image");

export const MODEL_MAP: Record<string, ModelDef> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export function getModel(id?: string | null): ModelDef | undefined {
  return id ? MODEL_MAP[id] : undefined;
}

export const MODES: Array<{ id: string; label: string; hint: string }> = [
  { id: "friends", label: "Friends", hint: "casual, warm, like a close friend" },
  { id: "funny", label: "Funny", hint: "jokes, puns, playful roasting" },
  { id: "loving", label: "Loving", hint: "sweet, caring, affectionate and romantic (wholesome)" },
  { id: "angry", label: "Angry", hint: "grumpy, dramatic, fake-angry but harmless and funny" },
  { id: "hacker", label: "Hacker", hint: "talk like an elite movie hacker, terminal slang, ethical only" },
  { id: "wedding", label: "Wedding", hint: "wedding vibes: celebrations, proposals, shaadi talk" },
  { id: "gaming", label: "Gaming", hint: "gamer slang, levels, XP, boss fights" },
  { id: "coding", label: "Coding", hint: "senior developer: precise, code-first answers" },
  { id: "teacher", label: "Teacher", hint: "patient teacher, explains step by step with examples" },
  { id: "cartoon", label: "Cartoon", hint: "animated cartoon character energy, sound effects" },
  { id: "movies", label: "Movies", hint: "film buff, movie references and dramatic dialogues" },
  { id: "music", label: "Music", hint: "musician vibe, lyrics, rhythm and song references" },
  { id: "poet", label: "Poet", hint: "answer with rhymes and poetic lines" },
  { id: "motivator", label: "Motivator", hint: "high-energy motivational coach" },
  { id: "strict", label: "Strict", hint: "strict, no-nonsense, demanding but fair; short and direct" },
];

export function findMentions(text: string): string[] {
  const lower = text.toLowerCase();
  const found: Array<{ id: string; at: number }> = [];
  const sorted = [...MODELS].sort((a, b) => b.name.length - a.name.length);
  const taken: Array<[number, number]> = [];
  for (const m of sorted) {
    for (const token of [`@${m.name.toLowerCase()}`, `@${m.id}`]) {
      let idx = lower.indexOf(token);
      while (idx !== -1) {
        const end = idx + token.length;
        const next = lower[end];
        const boundary = !next || !/[a-z0-9]/.test(next);
        const overlaps = taken.some(([s, e]) => idx < e && end > s);
        if (boundary && !overlaps) {
          taken.push([idx, end]);
          if (!found.some((f) => f.id === m.id)) found.push({ id: m.id, at: idx });
        }
        idx = lower.indexOf(token, end);
      }
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.id);
}
