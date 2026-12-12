"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, FilePlus, Film, Image as ImageIcon, Search, Swords, Users, Workflow, X } from "lucide-react";
import { CHAT_MODELS, CREATOR_MODELS, MODELS, getModel, type ModelDef } from "@/lib/models";
import { ModelAvatar, StackedAvatars } from "./Avatars";

/* ---------- generic modal ---------- */
export function Modal({ open, onClose, title, icon, children }: { open: boolean; onClose: () => void; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="og-card relative max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5"
          >
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_20px_-4px_var(--a1)]">{icon}</span>
              <h2 className="flex-1 text-lg font-bold">{title}</h2>
              <button className="og-btn h-9 w-9" onClick={onClose} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- avatar strip picker ---------- */
export function ModelStrip({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2 text-sm">
        {label}: <b className="og-text-grad">{getModel(value)?.name}</b>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {MODELS.map((m) => (
          <button key={m.id} title={m.name} onClick={() => onChange(m.id)} className={`shrink-0 rounded-full transition ${value === m.id ? "scale-110 ring-2 ring-[var(--a1)]" : "opacity-60 hover:opacity-100"}`}>
            <ModelAvatar id={m.id} size={34} />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- model picker (header) ---------- */
export function ModelPicker({ selected, allModels, squad, onSelect, favorites = [], blocked = [], allLabel = "All Models Selected" }: { selected: string; allModels: boolean; squad: string[]; onSelect: (id: string | "all") => void; favorites?: string[]; blocked?: string[]; allLabel?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => MODELS.filter((m) => !blocked.includes(m.id) && `${m.name} ${m.tagline}`.toLowerCase().includes(q.toLowerCase())), [q, blocked]);
  const m = getModel(selected);
  const groups: Array<[string, ModelDef[]]> = [
    ["Favorites", list.filter((x) => favorites.includes(x.id))],
    ["Chat AIs", list.filter((x) => x.kind === "chat")],
    ["Creators · video", list.filter((x) => x.kind === "video")],
    ["Creators · image", list.filter((x) => x.kind === "image")],
  ];
  const ids = squad.length ? squad : CHAT_MODELS.map((x) => x.id);
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex h-10 items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card2)] py-1 pl-1.5 pr-2.5 transition hover:border-[var(--border-strong)]">
        {allModels ? <StackedAvatars ids={ids.slice(0, 3)} size={26} /> : <ModelAvatar id={selected} size={28} />}
        <span className="max-w-[40vw] truncate text-sm font-semibold sm:max-w-none">{allModels ? allLabel : m?.name}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="flex">
          <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, scale: 0.95, filter: "blur(6px)" }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              style={{ transformOrigin: "top center" }}
              className="og-panel fixed left-1/2 top-16 z-40 flex max-h-[70dvh] w-[min(94vw,400px)] -translate-x-1/2 flex-col rounded-3xl p-2 shadow-2xl"
            >
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--faint)]" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Switch model…" className="og-input h-10 w-full pl-9 pr-3 text-sm" />
              </div>
              <div className="min-h-0 overflow-y-auto">
                <button
                  onClick={() => {
                    onSelect("all");
                    setOpen(false);
                  }}
                  className={`mb-1 flex w-full items-center gap-3 rounded-2xl p-2 text-left transition ${allModels ? "bg-[var(--hover)]" : "hover:bg-[var(--hover)]"}`}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                    <Users className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">All Models</span>
                    <span className="block text-[11px] text-[var(--faint)]">Everyone answers in one chat · {ids.length} AIs</span>
                  </span>
                  {allModels && <Check className="h-4 w-4 text-[var(--a1)]" />}
                </button>
                {groups.map(([label, items]) =>
                  items.length ? (
                    <div key={label}>
                      <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">
                        {label} · {items.length}
                      </div>
                {items.map((x) => (
                  <button
                    key={x.id}
                    onClick={() => {
                      onSelect(x.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition ${!allModels && x.id === selected ? "bg-[var(--hover)]" : "hover:bg-[var(--hover)]"}`}
                  >
                    <ModelAvatar id={x.id} size={38} still />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-semibold">
                        {x.name}
                        <span className={`rounded-full px-1.5 text-[9px] ${x.gender === "girl" ? "bg-pink-500/15 text-pink-400" : "bg-sky-500/15 text-sky-400"}`}>{x.gender}</span>
                      </span>
                      <span className="block truncate text-[11px] text-[var(--faint)]">{x.tagline}</span>
                    </span>
                    {!allModels && x.id === selected && <Check className="h-4 w-4 text-[var(--a1)]" />}
                  </button>
                ))}
                    </div>
                  ) : null,
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- debate ---------- */
export function DebateModal({ open, onClose, onStart, initialTopic }: { open: boolean; onClose: () => void; onStart: (a: string, b: string, topic: string, rounds: number) => void; initialTopic: string }) {
  const [a, setA] = useState("nextra");
  const [b, setB] = useState("sonnet");
  const [topic, setTopic] = useState(initialTopic);
  const [rounds, setRounds] = useState(3);
  useEffect(() => {
    if (open && initialTopic) setTopic(initialTopic);
  }, [open, initialTopic]);
  return (
    <Modal open={open} onClose={onClose} title="AI-to-AI Debate" icon={<Swords className="h-5 w-5" />}>
      <div className="grid gap-4">
        <input className="og-input h-11 px-4 text-sm" placeholder="Debate topic, e.g. Homework should be banned" value={topic} onChange={(e) => setTopic(e.target.value)} />
        <ModelStrip label="For the motion" value={a} onChange={setA} />
        <ModelStrip label="Against the motion" value={b} onChange={setB} />
        <div className="flex items-center gap-2 text-sm">
          Rounds:
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} data-active={rounds === n} className="og-chip h-8 w-8 justify-center" onClick={() => setRounds(n)}>
              {n}
            </button>
          ))}
        </div>
        <button disabled={!topic.trim() || a === b} className="og-primary h-11" onClick={() => onStart(a, b, topic.trim(), rounds)}>
          <Swords className="h-5 w-5" /> Start debate
        </button>
      </div>
    </Modal>
  );
}

/* ---------- task automation ---------- */
export function TaskModal({ open, onClose, onStart, initialGoal }: { open: boolean; onClose: () => void; onStart: (goal: string, team: [string, string, string]) => void; initialGoal: string }) {
  const [goal, setGoal] = useState(initialGoal);
  const [t1, setT1] = useState("sparco");
  const [t2, setT2] = useState("jarvis");
  const [t3, setT3] = useState("solora");
  useEffect(() => {
    if (open && initialGoal) setGoal(initialGoal);
  }, [open, initialGoal]);
  return (
    <Modal open={open} onClose={onClose} title="Auto-Complete Task" icon={<Workflow className="h-5 w-5" />}>
      <div className="grid gap-4">
        <textarea className="og-input min-h-[80px] p-3 text-sm" placeholder="Your goal, e.g. Build a website for my bakery" value={goal} onChange={(e) => setGoal(e.target.value)} />
        <ModelStrip label="AI 1 · writes HTML" value={t1} onChange={setT1} />
        <ModelStrip label="AI 2 · checks for errors" value={t2} onChange={setT2} />
        <ModelStrip label="AI 3 · writes CSS & JS" value={t3} onChange={setT3} />
        <button disabled={!goal.trim()} className="og-primary h-11" onClick={() => onStart(goal.trim(), [t1, t2, t3])}>
          <Workflow className="h-5 w-5" /> Start the team
        </button>
      </div>
    </Modal>
  );
}

/* ---------- creator ---------- */
export type CreatorKind = "image" | "video" | "file";
export function CreatorModal({ open, kind, setKind, onClose, onCreate }: { open: boolean; kind: CreatorKind; setKind: (k: CreatorKind) => void; onClose: () => void; onCreate: (kind: CreatorKind, prompt: string, extra: { size?: string; fileName?: string; single?: string }) => void }) {
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState("square");
  const [team, setTeam] = useState(true);
  const [single, setSingle] = useState("");
  const pool = CREATOR_MODELS;
  const pick = pool.some((x) => x.id === single) ? single : pool[0].id;
  const [fileName, setFileName] = useState("notes.md");
  const tabs: Array<[CreatorKind, string, ReactNode]> = [
    ["image", "Image", <ImageIcon key="i" className="h-4 w-4" />],
    ["video", "Video", <Film key="v" className="h-4 w-4" />],
    ["file", "File", <FilePlus key="f" className="h-4 w-4" />],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Creator Studio" icon={kind === "image" ? <ImageIcon className="h-5 w-5" /> : kind === "video" ? <Film className="h-5 w-5" /> : <FilePlus className="h-5 w-5" />}>
      <div className="grid gap-4">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--hover)] p-1">
          {tabs.map(([k, label, icon]) => (
            <button key={k} onClick={() => setKind(k)} className={`relative flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm ${kind === k ? "text-white" : "text-[var(--muted)]"}`}>
              {kind === k && <motion.span layoutId="creator-tab" className="absolute inset-0 rounded-lg bg-gradient-to-r from-[var(--a1)] to-[var(--a2)]" />}
              <span className="relative flex items-center gap-1.5">
                {icon}
                {label}
              </span>
            </button>
          ))}
        </div>
        {kind === "file" && <input className="og-input h-10 px-3 text-sm" value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="File name, e.g. resume.md" />}
        <textarea
          className="og-input min-h-[100px] p-3 text-sm"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={kind === "image" ? "Describe the image… e.g. a cute purple robot DJ on a neon stage" : kind === "video" ? "Describe the video… e.g. a rocket launching from a futuristic city at sunset" : "What should the file contain? e.g. a study timetable for exams"}
        />
        {kind === "image" && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(["square", "landscape", "portrait"] as const).map((s) => (
              <button key={s} data-active={size === s} className="og-chip px-3 py-1 text-xs capitalize" onClick={() => setSize(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {kind !== "file" && (
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <button data-active={team} className="og-chip px-3 py-1 text-xs" onClick={() => setTeam(true)}>
                Whole {kind} team ({pool.length} AIs)
              </button>
              <button data-active={!team} className="og-chip px-3 py-1 text-xs" onClick={() => setTeam(false)}>
                Just one AI
              </button>
            </div>
            {!team && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {pool.map((x) => (
                  <button key={x.id} title={`${x.name} · ${x.videoStyle?.name ?? x.imageStyle?.name ?? ""}`} onClick={() => setSingle(x.id)} className={`shrink-0 rounded-full transition ${pick === x.id ? "scale-110 ring-2 ring-[var(--a1)]" : "opacity-60 hover:opacity-100"}`}>
                    <ModelAvatar id={x.id} size={34} />
                  </button>
                ))}
              </div>
            )}
            <p className="text-xs text-[var(--muted)]">
              {kind === "video"
                ? "Every creator AI writes its OWN storyboard, paints its own key visual, adds real photos and its own music, then renders a different video with the Oggling AI watermark."
                : "Every creator AI paints its own different idea in its signature art style."}
            </p>
          </div>
        )}
        <button
          disabled={!prompt.trim()}
          className="og-primary h-11"
          onClick={() => {
            onCreate(kind, prompt.trim(), { size, fileName, single: team || kind === "file" ? undefined : pick });
            setPrompt("");
          }}
        >
          Create {kind}
        </button>
      </div>
    </Modal>
  );
}
