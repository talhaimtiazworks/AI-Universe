export const LANGUAGES: Array<{ code: string; name: string; native: string; ai: string }> = [
  { code: "en", name: "English", native: "English", ai: "English" },
  { code: "ur", name: "Urdu", native: "اردو", ai: "Urdu" },
  { code: "ru", name: "Roman Urdu", native: "Roman Urdu", ai: "Roman Urdu" },
  { code: "hi", name: "Hindi", native: "हिन्दी", ai: "Hindi" },
  { code: "hn", name: "Hinglish", native: "Hinglish", ai: "Hinglish" },
  { code: "ar", name: "Arabic", native: "العربية", ai: "Arabic" },
  { code: "es", name: "Spanish", native: "Español", ai: "Spanish" },
  { code: "fr", name: "French", native: "Français", ai: "French" },
  { code: "de", name: "German", native: "Deutsch", ai: "German" },
  { code: "tr", name: "Turkish", native: "Türkçe", ai: "Turkish" },
  { code: "pt", name: "Portuguese", native: "Português", ai: "Portuguese" },
  { code: "id", name: "Indonesian", native: "Bahasa", ai: "Indonesian" },
  { code: "zh", name: "Chinese", native: "中文", ai: "Chinese" },
  { code: "ja", name: "Japanese", native: "日本語", ai: "Japanese" },
  { code: "bn", name: "Bengali", native: "বাংলা", ai: "Bengali" },
  { code: "auto", name: "Auto", native: "Match me", ai: "auto" },
];

type Key = "newChat" | "search" | "settings" | "games" | "placeholder" | "hey" | "today" | "history" | "prompts" | "agents" | "allModels";

const T: Record<string, Partial<Record<Key, string>>> = {
  en: { newChat: "New chat", search: "Search chat history…", settings: "Settings", games: "Games", placeholder: "Message your AI friends…  @ to mention · / for commands", hey: "Hey", today: "what are we doing today?", history: "History", prompts: "Prompts", agents: "Agents", allModels: "All Models Selected" },
  ur: { newChat: "نئی چیٹ", search: "چیٹ ہسٹری تلاش کریں…", settings: "ترتیبات", games: "گیمز", placeholder: "اپنے AI دوستوں کو پیغام بھیجیں…", hey: "ہیلو", today: "آج کیا کرنا ہے؟", history: "ہسٹری", prompts: "پرامپٹس", agents: "ایجنٹس", allModels: "تمام ماڈلز منتخب" },
  ru: { newChat: "Nayi chat", search: "Chat history search karo…", settings: "Settings", games: "Games", placeholder: "Apne AI doston ko message karo…  @ mention · / commands", hey: "Hello", today: "aaj kya karna hai?", history: "History", prompts: "Prompts", agents: "Agents", allModels: "Sab Models Selected" },
  hn: { newChat: "Nayi chat", search: "Chat history search karo…", placeholder: "Apne AI friends ko message karo…", hey: "Hey", today: "aaj kya plan hai?", allModels: "Saare Models Selected" },
  hi: { newChat: "नई चैट", search: "चैट हिस्ट्री खोजें…", settings: "सेटिंग्स", games: "गेम्स", placeholder: "अपने AI दोस्तों को संदेश भेजें…", hey: "नमस्ते", today: "आज क्या करें?", history: "हिस्ट्री", prompts: "प्रॉम्प्ट", agents: "एजेंट", allModels: "सभी मॉडल चुने गए" },
  ar: { newChat: "محادثة جديدة", search: "ابحث في السجل…", settings: "الإعدادات", games: "الألعاب", placeholder: "راسل أصدقاءك من الذكاء الاصطناعي…", hey: "مرحبًا", today: "ماذا سنفعل اليوم؟", history: "السجل", prompts: "قوالب", agents: "الوكلاء", allModels: "كل النماذج" },
  es: { newChat: "Nuevo chat", search: "Buscar en el historial…", settings: "Ajustes", games: "Juegos", placeholder: "Escribe a tus amigos IA…  @ para mencionar", hey: "Hola", today: "¿qué hacemos hoy?", history: "Historial", prompts: "Plantillas", agents: "Agentes", allModels: "Todos los modelos" },
  fr: { newChat: "Nouveau chat", search: "Rechercher l'historique…", settings: "Paramètres", games: "Jeux", placeholder: "Écris à tes amis IA…", hey: "Salut", today: "on fait quoi aujourd'hui ?", history: "Historique", prompts: "Modèles", agents: "Agents", allModels: "Tous les modèles" },
  de: { newChat: "Neuer Chat", search: "Verlauf durchsuchen…", settings: "Einstellungen", games: "Spiele", placeholder: "Schreib deinen KI-Freunden…", hey: "Hey", today: "was machen wir heute?", history: "Verlauf", allModels: "Alle Modelle" },
  tr: { newChat: "Yeni sohbet", search: "Geçmişte ara…", settings: "Ayarlar", games: "Oyunlar", placeholder: "Yapay zeka arkadaşlarına yaz…", hey: "Selam", today: "bugün ne yapıyoruz?", allModels: "Tüm modeller" },
  pt: { newChat: "Novo chat", search: "Pesquisar histórico…", settings: "Configurações", games: "Jogos", placeholder: "Mande mensagem aos amigos IA…", hey: "Oi", today: "o que vamos fazer hoje?", allModels: "Todos os modelos" },
  id: { newChat: "Obrolan baru", search: "Cari riwayat…", settings: "Pengaturan", games: "Game", placeholder: "Kirim pesan ke teman AI…", hey: "Hai", today: "mau ngapain hari ini?" },
  zh: { newChat: "新聊天", search: "搜索聊天记录…", settings: "设置", games: "游戏", placeholder: "给你的 AI 朋友发消息…", hey: "嗨", today: "今天做什么？", allModels: "全部模型" },
  ja: { newChat: "新しいチャット", search: "履歴を検索…", settings: "設定", games: "ゲーム", placeholder: "AIの友達にメッセージ…", hey: "やあ", today: "今日は何をする？", allModels: "全モデル" },
  bn: { newChat: "নতুন চ্যাট", search: "ইতিহাস খুঁজুন…", settings: "সেটিংস", games: "গেম", placeholder: "আপনার AI বন্ধুদের বার্তা দিন…", hey: "হ্যালো", today: "আজ কী করব?" },
};

export function t(lang: string, key: Key): string {
  return T[lang]?.[key] ?? T.en[key] ?? key;
}

export function aiLanguage(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.ai ?? "auto";
}
