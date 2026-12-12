"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import QRCode from "qrcode";
import {
  Archive,
  Database,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Pin,
  QrCode,
  RotateCcw,
  Smartphone,
  Star,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { ModelAvatar, UserAvatar } from "../Avatars";
import { Modal } from "../Modals";
import JarvisAuth, { type AuthStart } from "../JarvisAuth";
import { SectionError } from "../ErrorBoundary";
import { AtSign, BadgeCheck, Calendar, LogIn, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { MODELS, getModel } from "@/lib/models";
import { compressImage, downloadBlob } from "@/lib/client";
import type { AppUser, ChatSummary, Settings, TrashItem } from "@/lib/types";

/* ---------------- shared UI ---------------- */
export function Card({ icon, title, children, desc }: { icon: ReactNode; title: string; desc?: string; children: ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }} className="og-card px-4 py-4">
      <div className="mb-3 flex items-center gap-3">
        <span className="og-ico h-9 w-9 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white shadow-[0_0_18px_-6px_var(--a1)]">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-tight">{title}</h3>
          {desc && <p className="mt-0.5 text-[11px] leading-snug text-[var(--faint)]">{desc}</p>}
        </div>
      </div>
      <div className="grid gap-3">{children}</div>
    </motion.section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-[11px] leading-snug text-[var(--faint)]">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="og-toggle" data-on={on} onClick={() => onChange(!on)} aria-pressed={on}>
      <span />
    </button>
  );
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap rounded-xl bg-[var(--hover)] p-1">
      {options.map(([v, label]) => (
        <button key={String(v)} onClick={() => onChange(v)} className={`relative rounded-lg px-2.5 py-1 text-xs transition ${value === v ? "text-white" : "text-[var(--muted)]"}`}>
          {value === v && <motion.span layoutId={`seg-${options.map((o) => o[0]).join("")}`} className="absolute inset-0 rounded-lg bg-gradient-to-r from-[var(--a1)] to-[var(--a2)]" />}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}

const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

/* ---------------- Profile ---------------- */
export function ProfileSection({
  user,
  settings,
  update,
  onUser,
  onDeleteAccount,
  onLogout,
  toast,
  onAccountDone,
}: {
  user: AppUser | null;
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  onUser: (u: AppUser) => void;
  onDeleteAccount: () => void;
  onLogout: () => void;
  toast: (t: string) => void;
  onAccountDone: (u: AppUser, settings: Record<string, unknown>, mode: "register" | "login") => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [authMode, setAuthMode] = useState<AuthStart | null>(null);
  const [busy, setBusy] = useState("");
  const [qr, setQr] = useState<{ img: string; token: string; url: string } | null>(null);
  const [status, setStatus] = useState("");
  const [removeHere, setRemoveHere] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const isGuest = !user || user.provider === "guest";

  const patch = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json()) as { user?: AppUser };
    if (j.user) onUser(j.user);
  };

  useEffect(() => {
    if (!qr) return;
    const iv = setInterval(async () => {
      const j = (await fetch(`/api/transfer?token=${qr.token}`).then((r) => r.json()).catch(() => ({ status: "waiting" }))) as { status: string };
      setStatus(j.status);
      if (j.status === "claimed") {
        clearInterval(iv);
        toast("Transferred! Your account is now on the other device.");
        if (removeHere) setTimeout(onLogout, 1200);
      } else if (j.status === "expired") clearInterval(iv);
    }, 2500);
    return () => clearInterval(iv);
  }, [qr, removeHere, onLogout, toast]);

  const makeQr = async () => {
    setBusy("qr");
    try {
      const j = (await fetch("/api/transfer", { method: "POST" }).then((r) => r.json())) as { token: string; url: string };
      const img = await QRCode.toDataURL(j.url, { width: 260, margin: 1, color: { dark: "#120a24", light: "#ffffff" } });
      setQr({ img, token: j.token, url: j.url });
      setStatus("waiting");
    } catch {
      toast("Couldn't create a transfer code.");
    }
    setBusy("");
  };

  return (
    <div className="grid gap-4">
      <Card icon={<UserRound className="h-4 w-4" />} title="Profile" desc="Change your name and profile icon">
        <div className="flex items-center gap-4">
          <button onClick={() => fileRef.current?.click()} className="group relative rounded-full" title="Change profile icon">
            <UserAvatar name={settings.userName || user?.name || "U"} src={user?.avatar} size={64} />
            <span className="og-ico absolute inset-0 rounded-full bg-black/50 text-white opacity-0 transition group-hover:opacity-100">
              <Upload className="h-5 w-5" />
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const url = await compressImage(f, 256, 0.85).catch(() => "");
              if (url) {
                await patch({ avatar: url });
                toast("Profile icon updated");
              }
            }}
          />
          <div className="grid flex-1 gap-1.5">
            <input
              className="og-input h-10 w-full px-3 text-sm"
              value={settings.userName}
              onChange={(e) => update({ userName: e.target.value.replace(/\s+/g, " ").slice(0, 24) })}
              onBlur={() => settings.userName && patch({ name: settings.userName })}
              placeholder="Your name"
            />
            <div className="flex gap-2">
              {user?.avatar && (
                <button className="text-[11px] text-[var(--faint)] hover:text-rose-400" onClick={() => patch({ avatar: null })}>
                  Remove icon
                </button>
              )}
              <span className="text-[11px] text-[var(--faint)]">{isGuest ? "Guest mode" : `@${user?.username ?? ""} · ${user?.email ?? ""}`}</span>
            </div>
          </div>
        </div>
      </Card>

      {isGuest ? (
        <Card icon={<UserPlus className="h-4 w-4" />} title="Create your account" desc="Jarvis saves it on his server — then log in on any device with username, email & password">
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--hover)] p-3">
            <ModelAvatar id="jarvis" size={38} />
            <p className="text-xs leading-relaxed text-[var(--muted)]">Jarvis will ask your name, email (with a code to confirm it), password, username and date of birth. Your guest chats, memories and settings stay with you.</p>
          </div>
          {user?.username && (
            <div className="flex items-center gap-2.5 rounded-xl bg-[var(--hover)] px-3 py-2 text-sm">
              <AtSign className="h-4 w-4 text-[var(--a3)]" />
              <span className="min-w-0 flex-1 truncate">
                Your username: <b>@{user.username}</b> <span className="text-[11px] text-[var(--faint)]">— friends can find you with it</span>
              </span>
              <button className="og-chip h-8 px-2.5 text-[11px] !text-[var(--text)]" onClick={() => setAuthMode("edit-username")}>
                <Pencil className="h-3.5 w-3.5" /> Change
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="og-primary h-11 flex-1 text-sm" onClick={() => setAuthMode("register")}>
              <UserPlus className="h-4 w-4" /> Create account with Jarvis
            </button>
            <button className="og-chip h-11 flex-1 justify-center text-sm font-semibold !text-[var(--text)]" onClick={() => setAuthMode("login")}>
              <LogIn className="h-4 w-4" /> Log in
            </button>
          </div>
        </Card>
      ) : (
        <Card icon={<ShieldCheck className="h-4 w-4" />} title="Your account" desc="Saved on Jarvis's server · log in on other devices with username, email & password">
          <div className="grid gap-1.5 text-sm">
            {(
              [
                [<UserRound key="n" className="h-4 w-4" />, "Name", user?.name],
                [<AtSign key="u" className="h-4 w-4" />, "Username", user?.username ? `@${user.username}` : "—"],
                [<Mail key="e" className="h-4 w-4" />, "Email", user?.email ? `${user.email}${user.emailVerified ? " ✓ verified" : ""}` : "—"],
                [<Calendar key="d" className="h-4 w-4" />, "Date of birth", user?.dob ? new Date(`${user.dob}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "—"],
              ] as Array<[React.ReactNode, string, string | null | undefined]>
            ).map(([icon, k, v]) => (
              <div key={k} className="flex items-center gap-2.5 rounded-xl bg-[var(--hover)] px-3 py-2">
                <span className="text-[var(--a3)]">{icon}</span>
                <span className="w-24 text-xs text-[var(--faint)]">{k}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{v}</span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-[var(--border)] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
              <ModelAvatar id="jarvis" size={22} still /> Ask Jarvis to change your details
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["edit-name", "Change name", <UserRound key="n" className="h-3.5 w-3.5" />],
                  ["edit-username", "Change username", <AtSign key="u" className="h-3.5 w-3.5" />],
                  ["edit-email", "Change email", <Mail key="e" className="h-3.5 w-3.5" />],
                  ["edit-password", "Change password", <KeyRound key="p" className="h-3.5 w-3.5" />],
                ] as Array<[AuthStart, string, React.ReactNode]>
              ).map(([start, label, icon]) => (
                <button key={start} className="og-chip h-10 justify-center text-xs font-semibold !text-[var(--text)]" onClick={() => setAuthMode(start)}>
                  {icon} {label}
                </button>
              ))}
            </div>
            {user?.emailVerified && (
              <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-400">
                <BadgeCheck className="h-3.5 w-3.5" /> Email verified with a code
              </p>
            )}
          </div>
          <button className="og-chip h-10 justify-center text-sm !text-[var(--text)]" onClick={() => setAuthMode("login")}>
            <LogIn className="h-4 w-4" /> Log in to a different account
          </button>
        </Card>
      )}
      <Modal
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        title={authMode === "login" ? "Log in with Jarvis" : authMode === "register" ? "Create account with Jarvis" : "Jarvis · account desk"}
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        {authMode && (
          <JarvisAuth
            key={authMode}
            embedded
            start={authMode}
            user={user}
            onDone={(u, st, how) => {
              setAuthMode(null);
              onAccountDone(u, st, how === "login" || how === "reset" ? "login" : "register");
            }}
            onUpdated={(u, f) => {
              onUser(u);
              if (f === "name") update({ userName: u.name });
              toast(f === "password" ? "Password changed" : f === "email" ? "Email changed" : f === "username" ? `Username is now @${u.username}` : "Name updated");
            }}
          />
        )}
      </Modal>

      <Card icon={<Smartphone className="h-4 w-4" />} title="Move to another device" desc="Scan the QR code on the other phone's login screen — all chats, name and settings transfer">
        {!qr ? (
          <button className="og-primary h-11 text-sm" onClick={makeQr} disabled={busy === "qr"}>
            {busy === "qr" ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />} Generate QR code
          </button>
        ) : (
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.img} alt="Transfer QR code" className="h-44 w-44 rounded-2xl bg-white p-2 shadow-[0_0_30px_-8px_var(--a1)]" />
            <div className="grid flex-1 gap-2 text-sm">
              <p className="text-[var(--muted)]">
                On the other device open Oggling AI → tap <b>Scan QR</b> on the login screen. Or open this link there:
              </p>
              <code className="break-all rounded-lg bg-[var(--hover)] px-2 py-1 text-[11px]">{qr.url}</code>
              <div className="flex items-center gap-2 text-xs">
                {status === "claimed" ? <span className="text-emerald-400">Transferred ✓</span> : status === "expired" ? <span className="text-rose-400">Expired — generate a new one</span> : <span className="flex items-center gap-1 text-[var(--a3)]"><Loader2 className="h-3 w-3 animate-spin" /> Waiting for scan… (10 min)</span>}
              </div>
              <Row label="Remove my account from this device" hint="Signs this device out after the transfer">
                <Toggle on={removeHere} onChange={setRemoveHere} />
              </Row>
              <button className="text-left text-xs text-[var(--faint)]" onClick={() => setQr(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Card>

      <Card icon={<Download className="h-4 w-4" />} title="Your data & account">
        <button
          className="og-btn h-10 justify-start px-3 text-sm"
          onClick={async () => {
            const b = await fetch("/api/export").then((r) => r.blob());
            downloadBlob("oggling-ai-data.json", b);
          }}
        >
          <Download className="h-4 w-4" /> Download my data (JSON)
        </button>
        <button className="og-btn h-10 justify-start px-3 text-sm" onClick={onLogout}>
          <ExternalLink className="h-4 w-4" /> Log out
        </button>
        {!confirm ? (
          <button className="flex h-10 items-center gap-2 rounded-xl border border-rose-500/40 px-3 text-sm text-rose-400 transition hover:bg-rose-500/10" onClick={() => setConfirm(true)}>
            <Trash2 className="h-4 w-4" /> Delete account
          </button>
        ) : (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm">
            <p className="mb-2 text-rose-300">This permanently deletes your account, chats and memories.</p>
            <div className="flex gap-2">
              <button className="h-9 flex-1 rounded-lg bg-rose-600 font-semibold text-white" onClick={onDeleteAccount}>
                Yes, delete
              </button>
              <button className="og-btn h-9 flex-1" onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Database & Keys ---------------- */
interface Stats {
  messages: number;
  mine: number;
  ai: number;
  bytes: number;
  files: number;
  images: number;
  chats: number;
  memories: number;
  perModel: Array<{ id: string; n: number }>;
  keys: Array<{ id: string; name: string; kind: string; provider: string; key: string | null }>;
  website: string;
}

export function DataSection() {
  const [s, setS] = useState<Stats | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [err, setErr] = useState("");
  const load = () => {
    setErr("");
    setS(null);
    fetch("/api/stats")
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as (Stats & { error?: string }) | null;
        if (!r.ok || !j || !Array.isArray(j.perModel) || !Array.isArray(j.keys)) throw new Error(j?.error === "Not signed in" ? "Your session expired — log in again from Settings → Profile." : j?.error || `Server answered ${r.status}`);
        setS(j);
      })
      .catch((e: Error) => setErr(e.message || "Couldn't load your data."));
  };
  useEffect(load, []);
  if (err) return <SectionError title="Couldn't load your database" message={err} onRetry={load} />;
  if (!s) return <div className="og-ico py-16 text-[var(--muted)]"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  const tiles: Array<[string, string | number]> = [
    ["Messages", s.messages],
    ["Your messages", s.mine],
    ["AI messages", s.ai],
    ["Chats", s.chats],
    ["Files shared", s.files],
    ["AI images", s.images],
    ["Memories", s.memories],
    ["Storage used", fmtBytes(s.bytes)],
  ];
  const top = [...s.perModel].sort((a, b) => b.n - a.n).slice(0, 8);
  const max = Math.max(1, ...top.map((x) => x.n));
  return (
    <div className="grid gap-4">
      <Card icon={<Database className="h-4 w-4" />} title="Database" desc="Everything you and your AIs have shared">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map(([k, v], i) => (
            <motion.div key={k} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }} className="rounded-2xl border border-[var(--border)] bg-[var(--hover)] p-3">
              <div className="og-text-grad text-xl font-bold">{v}</div>
              <div className="text-[11px] text-[var(--faint)]">{k}</div>
            </motion.div>
          ))}
        </div>
        {top.length > 0 && (
          <div className="grid gap-1.5">
            <div className="text-xs text-[var(--muted)]">Most active AIs</div>
            {top.map((x) => (
              <div key={x.id} className="flex items-center gap-2 text-xs">
                <ModelAvatar id={x.id} size={22} />
                <span className="w-24 truncate">{getModel(x.id)?.name ?? x.id}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--hover)]">
                  <motion.span initial={{ width: 0 }} animate={{ width: `${(x.n / max) * 100}%` }} className="block h-full rounded-full bg-gradient-to-r from-[var(--a1)] to-[var(--a3)]" />
                </span>
                <span className="w-8 text-right text-[var(--faint)]">{x.n}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card icon={<Globe className="h-4 w-4" />} title="Website link">
        <a href={s.website} target="_blank" rel="noreferrer" className="flex items-center gap-2 break-all rounded-xl bg-[var(--hover)] px-3 py-2 text-sm text-[var(--a3)]">
          <Link2 className="h-4 w-4 shrink-0" /> {s.website}
        </a>
      </Card>
      <Card icon={<KeyRound className="h-4 w-4" />} title={`API keys shared (${s.keys.filter((k) => k.key).length}/${s.keys.length})`} desc="Keys stay on the server — only a masked preview is shown here">
        {s.keys.length > 12 && (
          <button className="og-chip w-fit px-3 py-1 text-xs" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer" : `Show all ${s.keys.length} keys`}
          </button>
        )}
        <div className="grid max-h-72 gap-1 overflow-y-auto pr-1">
          {(showAll ? s.keys : s.keys.slice(0, 12)).map((k) => (
            <div key={k.id} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2 py-1.5 text-xs">
              <ModelAvatar id={k.id} size={22} />
              <span className="w-24 truncate font-medium">{k.name}</span>
              <span className="hidden w-24 truncate text-[var(--faint)] sm:block">{k.provider}</span>
              <code className="flex-1 truncate text-[var(--muted)]">{k.key ?? "—"}</code>
              <span className={`rounded-full px-1.5 text-[10px] ${k.key ? "bg-emerald-500/15 text-emerald-400" : "bg-[var(--border)] text-[var(--faint)]"}`}>{k.key ? "saved" : "none"}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------------- History ---------------- */
interface HistoryItems {
  files: Array<{ name: string; kind: string; size: number; chatId: string; chat: string; at: string }>;
  projects: Array<{ name: string; chatId: string; chat: string; at: string; size: number }>;
  links: Array<{ title: string; url: string; chatId: string; chat: string }>;
}

export function HistorySection({
  trash,
  onRestore,
  onEmptyTrash,
  onOpenChat,
  onClear,
}: {
  trash: TrashItem[];
  onRestore: (t: TrashItem) => void;
  onEmptyTrash: () => void;
  onOpenChat: (id: string) => void;
  onClear: () => void;
}) {
  const [d, setD] = useState<HistoryItems | null>(null);
  const [tab, setTab] = useState<"files" | "trash" | "projects" | "links">("files");
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/export?items=1")
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as (HistoryItems & { error?: string }) | null;
        if (!r.ok || !j || !Array.isArray(j.files) || !Array.isArray(j.projects) || !Array.isArray(j.links)) throw new Error(j?.error || `Server answered ${r.status}`);
        setD(j);
      })
      .catch((e: Error) => {
        setErr(e.message);
        setD({ files: [], projects: [], links: [] });
      });
  }, []);
  const tabs: Array<[typeof tab, string, number]> = [
    ["files", "Uploaded files", d?.files?.length ?? 0],
    ["trash", "Deleted (Trash)", (trash ?? []).length],
    ["projects", "Projects", d?.projects?.length ?? 0],
    ["links", "Shared links", d?.links?.length ?? 0],
  ];
  const empty = <p className="py-6 text-center text-xs text-[var(--faint)]">Nothing here yet.</p>;
  return (
    <div className="grid gap-4">
      <Card icon={<FileText className="h-4 w-4" />} title="History" desc="Uploaded files, deleted messages, attached projects and shared links">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map(([id, label, n]) => (
            <button key={id} data-active={tab === id} className="og-chip px-3 py-1 text-xs" onClick={() => setTab(id)}>
              {label} <span className="text-[var(--faint)]">{n}</span>
            </button>
          ))}
        </div>
        {err && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-300">Couldn&apos;t load files & links ({err}). Trash still works.</p>}
        <div className="grid max-h-80 gap-1 overflow-y-auto pr-1">
          {!d && tab !== "trash" ? (
            <div className="og-ico py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : tab === "files" ? (
            d?.files.length ? d.files.map((f, i) => (
              <button key={i} onClick={() => onOpenChat(f.chatId)} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-left text-xs">
                <FileText className="h-4 w-4 shrink-0 text-[var(--a1)]" />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="text-[var(--faint)]">{f.kind} · {fmtBytes(f.size)}</span>
              </button>
            )) : empty
          ) : tab === "projects" ? (
            d?.projects.length ? d.projects.map((f, i) => (
              <button key={i} onClick={() => onOpenChat(f.chatId)} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-left text-xs">
                <FolderGit2 className="h-4 w-4 shrink-0 text-[var(--a1)]" />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="text-[var(--faint)]">{fmtBytes(f.size)}</span>
              </button>
            )) : empty
          ) : tab === "links" ? (
            d?.links.length ? d.links.map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-xs">
                <Link2 className="h-4 w-4 shrink-0 text-[var(--a3)]" />
                <span className="flex-1 truncate">{l.title}</span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--faint)]" />
              </a>
            )) : empty
          ) : trash.length ? (
            trash.map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-xs">
                {t.message.role === "assistant" ? <ModelAvatar id={t.message.modelId} size={20} /> : <MessageSquare className="h-4 w-4 text-[var(--a2)]" />}
                <span className="flex-1 truncate">{t.message.content || "(media)"}</span>
                <button title="Restore" onClick={() => onRestore(t)} className="og-btn h-7 w-7">
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          ) : (
            empty
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "trash" && trash.length > 0 && (
            <button className="og-btn h-9 px-3 text-xs" onClick={onEmptyTrash}>
              <Trash2 className="h-3.5 w-3.5" /> Empty trash
            </button>
          )}
          <button className="og-btn h-9 px-3 text-xs" onClick={onClear}>
            <Trash2 className="h-3.5 w-3.5" /> Clear chat history
          </button>
          <button
            className="og-btn h-9 px-3 text-xs"
            onClick={async () => downloadBlob("oggling-ai-data.json", await fetch("/api/export").then((r) => r.blob()))}
          >
            <Download className="h-3.5 w-3.5" /> Export data
          </button>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Favorite ---------------- */
export function FavoriteSection({
  settings,
  update,
  chats,
  onOpenChat,
  onJump,
}: {
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  chats: ChatSummary[];
  onOpenChat: (id: string) => void;
  onJump: (chatId: string | null) => void;
}) {
  const favs = Array.isArray(settings.favorites) ? settings.favorites : [];
  const stars = favs.filter((f) => f.type === "star");
  const pins = favs.filter((f) => f.type === "pin");
  const archived = Array.isArray(settings.archived) ? settings.archived : [];
  const titleOf = (id: string) => chats.find((c) => c.id === id)?.title ?? "Archived chat";
  const list = (items: typeof stars, icon: ReactNode) =>
    items.length ? (
      items.map((f) => (
        <div key={f.id + f.type} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-xs">
          {icon}
          <button className="min-w-0 flex-1 text-left" onClick={() => onJump(f.chatId)}>
            <span className="font-semibold">{f.by}</span> <span className="line-clamp-1 text-[var(--muted)]">{f.text}</span>
          </button>
          <button title="Remove" onClick={() => update({ favorites: settings.favorites.filter((x) => !(x.id === f.id && x.type === f.type)) })} className="og-btn h-7 w-7">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))
    ) : (
      <p className="text-xs text-[var(--faint)]">None yet — use a gesture or the message menu.</p>
    );
  return (
    <div className="grid gap-4">
      <Card icon={<Star className="h-4 w-4" />} title={`Starred messages (${stars.length})`}>
        <div className="grid max-h-60 gap-1 overflow-y-auto">{list(stars, <Star className="h-4 w-4 shrink-0 fill-amber-300 text-amber-300" />)}</div>
      </Card>
      <Card icon={<Pin className="h-4 w-4" />} title={`Pinned messages (${pins.length})`}>
        <div className="grid max-h-60 gap-1 overflow-y-auto">{list(pins, <Pin className="h-4 w-4 shrink-0 text-[var(--a3)]" />)}</div>
      </Card>
      <Card icon={<Archive className="h-4 w-4" />} title={`Archived chats (${archived.length})`}>
        {archived.length ? (
          archived.map((id) => (
            <div key={id} className="flex items-center gap-2 rounded-lg bg-[var(--hover)] px-2.5 py-2 text-xs">
              <Archive className="h-4 w-4 shrink-0 text-[var(--a1)]" />
              <button className="flex-1 truncate text-left" onClick={() => onOpenChat(id)}>
                {titleOf(id)}
              </button>
              <button className="og-chip px-2 py-0.5 text-[10px]" onClick={() => update({ archived: archived.filter((x) => x !== id) })}>
                Unarchive
              </button>
            </div>
          ))
        ) : (
          <p className="text-xs text-[var(--faint)]">Archive chats from the sidebar to keep them here.</p>
        )}
      </Card>
      <Card icon={<Star className="h-4 w-4" />} title="Favorite AI models" desc="Favorites appear at the top of the model switcher">
        <div className="flex flex-wrap gap-1.5">
          {MODELS.map((m) => {
            const on = settings.favoriteModels.includes(m.id);
            return (
              <button
                key={m.id}
                title={m.name}
                onClick={() => update({ favoriteModels: on ? settings.favoriteModels.filter((x) => x !== m.id) : [...settings.favoriteModels, m.id] })}
                className={`relative rounded-full transition ${on ? "ring-2 ring-amber-300" : "opacity-50 hover:opacity-100"}`}
              >
                <ModelAvatar id={m.id} size={32} />
                {on && <Star className="absolute -right-1 -top-1 h-3.5 w-3.5 fill-amber-300 text-amber-300" />}
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
