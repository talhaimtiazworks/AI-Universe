"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, CheckCheck, Loader2, MessageCircle, Search, ShieldCheck, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import { ModelAvatar, UserAvatar } from "./Avatars";
import type { AppUser } from "@/lib/types";

export type SocialTab = "search" | "friends" | "alerts";
interface Person {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
}
interface Link {
  id: number;
  status: string;
  createdAt: string;
  user?: Person;
}
interface Notif {
  id: number;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read: boolean;
  createdAt: string;
}
interface PersonHit {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  joined: string;
  guest: boolean;
  friends: number;
  relation: "self" | "friends" | "outgoing" | "incoming" | "none";
  friendshipId: number | null;
}
interface Found {
  found: boolean;
  invalid?: boolean;
  profile?: Person & { joined: string; friends: number };
  relation?: "self" | "friends" | "outgoing" | "incoming" | "none";
  friendshipId?: number | null;
}

async function call<T>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  try {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = (await r.json().catch(() => ({}))) as T;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as T };
  }
}
const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

interface Props {
  open: boolean;
  tab: SocialTab;
  setTab: (t: SocialTab) => void;
  onClose: () => void;
  user: AppUser | null;
  unread: number;
  onOpenChat: (chatId: string) => void;
  onNeedAccount: () => void;
  onChanged: () => void;
  toast: (t: string) => void;
}

export default function SocialPanel(p: Props) {
  const [q, setQ] = useState("");
  const [checking, setChecking] = useState(false);
  const [hits, setHits] = useState<PersonHit[] | null>(null);
  const [mode, setMode] = useState<"suggested" | "search" | "email">("suggested");
  const [lastQ, setLastQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const reqSeq = useRef(0);
  const [lists, setLists] = useState<{ friends: Link[]; incoming: Link[]; outgoing: Link[] } | null>(null);
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const registered = Boolean(p.user?.username);
  const changed = useRef(p.onChanged);
  changed.current = p.onChanged;
  const toastRef = useRef(p.toast);
  toastRef.current = p.toast;

  const loadLists = useCallback(async () => {
    const r = await call<{ friends?: Link[]; incoming?: Link[]; outgoing?: Link[] }>("/api/friends");
    setLists({ friends: Array.isArray(r.data.friends) ? r.data.friends : [], incoming: Array.isArray(r.data.incoming) ? r.data.incoming : [], outgoing: Array.isArray(r.data.outgoing) ? r.data.outgoing : [] });
  }, []);
  const loadNotifs = useCallback(async () => {
    const r = await call<{ items?: Notif[] }>("/api/notifications");
    setNotifs(r.ok && Array.isArray(r.data.items) ? r.data.items : []);
    if (r.ok) {
      await call("/api/notifications", "PATCH", { all: true });
      changed.current();
    }
  }, []);
  useEffect(() => {
    if (!p.open) return;
    void loadLists();
    if (p.tab === "alerts") void loadNotifs();
  }, [p.open, p.tab, loadLists, loadNotifs]);

  const runSearch = useCallback(async (raw: string) => {
    const term = raw.trim().toLowerCase();
    const seq = ++reqSeq.current;
    setChecking(true);
    setLastQ(term);
    const [r] = await Promise.all([
      call<{ results?: PersonHit[]; mode?: "suggested" | "search" | "email" }>(`/api/friends/search?q=${encodeURIComponent(term)}`),
      new Promise((res) => setTimeout(res, term ? 250 : 0)),
    ]);
    if (seq !== reqSeq.current) return;
    setChecking(false);
    setHits(r.ok && Array.isArray(r.data.results) ? r.data.results : []);
    setMode(r.data.mode ?? (term ? "search" : "suggested"));
  }, []);
  const search = () => void runSearch(q);
  useEffect(() => {
    if (!p.open || p.tab !== "search") return;
    const t = window.setTimeout(() => void runSearch(q), q.trim() ? 350 : 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, p.open, p.tab]);
  const patchHit = (id: string, patch: Partial<PersonHit>) => setHits((h) => (h ? h.map((x) => (x.id === id ? { ...x, ...patch } : x)) : h));
  const sendRequest = async (hit: PersonHit) => {
    setBusy(`send${hit.id}`);
    const r = await call<{ status?: string; error?: string; id?: number }>("/api/friends", "POST", { userId: hit.id });
    setBusy(null);
    if (!r.ok) return toastRef.current(r.data.error ?? "Couldn't send the request");
    toastRef.current(r.data.status === "friends" ? "You're friends now!" : `Friend request sent to ${hit.name}`);
    patchHit(hit.id, { relation: r.data.status === "friends" ? "friends" : "outgoing", friendshipId: r.data.id ?? hit.friendshipId });
    void loadLists();
  };
  const respond = async (id: number, action: "accept" | "decline" | "cancel" | "remove") => {
    setBusy(`${action}${id}`);
    const r = await call<{ status?: string; error?: string }>("/api/friends", "PATCH", { id, action });
    setBusy(null);
    if (!r.ok) toastRef.current(r.data.error ?? "That didn't work");
    else toastRef.current(action === "accept" ? "Friend added!" : action === "decline" ? "Request declined" : action === "cancel" ? "Request cancelled" : "Friend removed");
    setHits((h) => (h ? h.map((x) => (x.friendshipId === id ? { ...x, relation: action === "accept" ? "friends" : "none", friendshipId: action === "accept" ? id : null } : x)) : h));
    void loadLists();
    changed.current();
  };
  const startChat = async (ids: string[], title?: string) => {
    setBusy("group");
    const r = await call<{ chat?: { id: string }; error?: string }>("/api/chats/group", "POST", { memberIds: ids, title });
    setBusy(null);
    if (r.ok && r.data.chat) {
      setPicked([]);
      setGroupTitle("");
      p.onOpenChat(r.data.chat.id);
    } else toastRef.current(r.data.error ?? "Couldn't start the chat");
  };
  const clearAll = async () => {
    await call("/api/notifications", "DELETE");
    setNotifs([]);
    changed.current();
  };

  const tabs: Array<[SocialTab, string, React.ReactNode, number]> = [
    ["search", "Add friend", <UserPlus key="s" className="h-4 w-4" />, 0],
    ["friends", "Friends", <Users key="f" className="h-4 w-4" />, lists?.incoming.length ?? 0],
    ["alerts", "Notifications", <Bell key="b" className="h-4 w-4" />, p.unread],
  ];
  const needAccount = (
    <div className="og-card flex flex-col items-center gap-3 p-5 text-center">
      <ModelAvatar id="jarvis" size={48} />
      <div className="font-bold">Friends need an account</div>
      <p className="text-xs text-[var(--muted)]">Jarvis saves your username on his server so friends can find you. Your chats and settings stay with you.</p>
      <button className="og-primary h-10 px-5 text-sm" onClick={p.onNeedAccount}>
        <UserPlus className="h-4 w-4" /> Create account with Jarvis
      </button>
    </div>
  );
  const personRow = (u: Person, right: React.ReactNode, lead?: React.ReactNode) => (
    <div key={u.id} className="flex items-center gap-2.5 rounded-2xl bg-[var(--hover)] px-2.5 py-2">
      {lead}
      <UserAvatar name={u.name} src={u.avatar} size={36} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{u.name}</div>
        <div className="truncate text-[11px] text-[var(--faint)]">@{u.username}</div>
      </div>
      {right}
    </div>
  );

  return (
    <AnimatePresence>
      {p.open && (
        <motion.div className="fixed inset-0 z-[58]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60" onClick={p.onClose} />
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="og-solid og-lite absolute bottom-0 left-0 top-0 flex w-full max-w-md flex-col border-r border-[var(--border)]"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
              <span className="og-ico h-9 w-9 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                <Users className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-bold">
                  <span className="og-text-grad">Friends</span>
                </div>
                <div className="truncate text-[11px] text-[var(--faint)]">{registered ? `You are @${p.user?.username}` : "Guest mode"} · hosted on Jarvis&apos;s server</div>
              </div>
              <button className="og-btn og-ico h-9 w-9" onClick={p.onClose} aria-label="Close friends">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 border-b border-[var(--border)] p-2">
              {tabs.map(([id, label, icon, n]) => (
                <button key={id} onClick={() => p.setTab(id)} className={`relative flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold ${p.tab === id ? "bg-[var(--hover)] text-[var(--text)] ring-1 ring-[var(--a1)]" : "text-[var(--muted)]"}`}>
                  {icon}
                  {label}
                  {n > 0 && <span className="absolute right-2 top-1 min-w-4 rounded-full bg-[var(--a2)] px-1 text-[9px] text-white">{n}</span>}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {p.tab === "search" && (
                <>
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      search();
                    }}
                  >
                    <div className="og-input flex h-11 flex-1 items-center gap-2 px-3">
                      <Search className="h-4 w-4 shrink-0 text-[var(--faint)]" />
                      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, username or email" autoCapitalize="none" spellCheck={false} className="h-full min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none" />
                      {q && (
                        <button type="button" onClick={() => setQ("")} aria-label="Clear search">
                          <X className="h-4 w-4 text-[var(--faint)]" />
                        </button>
                      )}
                    </div>
                    <button className="og-primary h-11 px-4 text-sm" disabled={checking}>
                      {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {checking ? "Finding…" : "Find"}
                    </button>
                  </form>
                  <div className="flex items-center gap-2 px-1 text-[11px] text-[var(--faint)]">
                    <ModelAvatar id="jarvis" size={20} still ring={checking} />
                    {checking
                      ? `Finding ${lastQ ? (lastQ.includes("@") && lastQ.indexOf("@") > 0 ? lastQ : `“${lastQ}”`) : "people"}…`
                      : hits === null
                        ? "Finding people…"
                        : mode === "suggested"
                          ? `People on Oggling (${hits.length}) — or type a name, username or email`
                          : hits.length
                            ? `${hits.length} ${hits.length === 1 ? "account" : "accounts"} found for “${lastQ}”`
                            : `No account found for “${lastQ}” — check the spelling`}
                  </div>
                  <div className="space-y-1.5">
                    {(hits ?? []).map((h) => {
                      const open = openId === h.id;
                      const action =
                        h.relation === "self" ? (
                          <span className="og-chip h-8 px-2.5 text-[11px]">You</span>
                        ) : h.relation === "friends" ? (
                          <button className="og-chip h-8 px-2.5 text-[11px] font-semibold !text-[var(--text)]" onClick={() => void startChat([h.id], `${p.user?.name ?? "Me"} & ${h.name}`)}>
                            <MessageCircle className="h-3.5 w-3.5" /> Chat
                          </button>
                        ) : h.relation === "outgoing" ? (
                          <button className="og-chip h-8 px-2.5 text-[11px]" onClick={() => h.friendshipId && void respond(h.friendshipId, "cancel")} title="Cancel request">
                            <Check className="h-3.5 w-3.5" /> Requested
                          </button>
                        ) : h.relation === "incoming" ? (
                          <button className="og-primary h-8 px-2.5 text-[11px]" onClick={() => h.friendshipId && void respond(h.friendshipId, "accept")}>
                            <Check className="h-3.5 w-3.5" /> Accept
                          </button>
                        ) : (
                          <button className="og-primary h-8 px-2.5 text-[11px]" disabled={busy === `send${h.id}`} onClick={() => void sendRequest(h)}>
                            {busy === `send${h.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />} Add friend
                          </button>
                        );
                      return (
                        <div key={h.id} className={`rounded-2xl bg-[var(--hover)] ${open ? "ring-1 ring-[var(--a1)]" : ""}`}>
                          <div className="flex items-center gap-2.5 px-2.5 py-2">
                            <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => setOpenId(open ? null : h.id)}>
                              <UserAvatar name={h.name} src={h.avatar} size={38} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">{h.name}</span>
                                <span className="block truncate text-[11px] text-[var(--faint)]">
                                  @{h.username}
                                  {h.guest ? " · guest" : ""}
                                </span>
                              </span>
                            </button>
                            {action}
                          </div>
                          {open && (
                            <div className="flex items-center gap-3 border-t border-[var(--border)] px-3 py-2.5 text-[11px] text-[var(--muted)]">
                              <span>Joined {new Date(h.joined).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
                              <span>·</span>
                              <span>
                                {h.friends} friend{h.friends === 1 ? "" : "s"}
                              </span>
                              {h.relation === "incoming" && h.friendshipId && (
                                <button className="ml-auto text-[var(--faint)] underline" onClick={() => void respond(h.friendshipId as number, "decline")}>
                                  Decline
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {p.user?.username && (
                    <p className="text-center text-[11px] text-[var(--faint)]">
                      Your username is <b className="text-[var(--a3)]">@{p.user.username}</b> — share it so friends can find you.
                    </p>
                  )}
                </>
              )}

              {p.tab === "friends" &&
                (!registered ? (
                  needAccount
                ) : !lists ? (
                  <div className="og-ico py-10 text-[var(--muted)]">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : (
                  <>
                    {lists.incoming.length > 0 && (
                      <section className="space-y-1.5">
                        <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">Friend requests</div>
                        {lists.incoming.map((l) =>
                          l.user
                            ? personRow(
                                l.user,
                                <div className="flex gap-1">
                                  <button className="og-primary og-ico h-8 w-8" title="Accept" onClick={() => void respond(l.id, "accept")}>
                                    <Check className="h-4 w-4" />
                                  </button>
                                  <button className="og-btn og-ico h-8 w-8" title="Decline" onClick={() => void respond(l.id, "decline")}>
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>,
                              )
                            : null,
                        )}
                      </section>
                    )}
                    <section className="space-y-1.5">
                      <div className="flex items-center px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">
                        <span className="flex-1">Your friends ({lists.friends.length})</span>
                        {lists.friends.length > 1 && <span className="normal-case tracking-normal">tick friends for a group chat</span>}
                      </div>
                      {lists.friends.length === 0 && (
                        <div className="rounded-2xl bg-[var(--hover)] p-4 text-center text-xs text-[var(--muted)]">
                          No friends yet.{" "}
                          <button className="text-[var(--a3)] underline" onClick={() => p.setTab("search")}>
                            Search a username
                          </button>{" "}
                          to add one.
                        </div>
                      )}
                      {lists.friends.map((l) =>
                        l.user
                          ? personRow(
                              l.user,
                              <div className="flex gap-1">
                                <button className="og-chip h-8 px-2.5 text-[11px] font-semibold !text-[var(--text)]" onClick={() => void startChat([l.user?.id ?? ""], `${p.user?.name ?? "Me"} & ${l.user?.name}`)}>
                                  <MessageCircle className="h-3.5 w-3.5" /> Chat
                                </button>
                                <button className="og-btn og-ico h-8 w-8" title="Remove friend" onClick={() => void respond(l.id, "remove")}>
                                  <UserMinus className="h-4 w-4" />
                                </button>
                              </div>,
                              <input
                                type="checkbox"
                                checked={picked.includes(l.user.id)}
                                onChange={() => setPicked((x) => (x.includes(l.user?.id ?? "") ? x.filter((y) => y !== l.user?.id) : [...x, l.user?.id ?? ""]))}
                                className="h-4 w-4 accent-[var(--a1)]"
                                aria-label={`Select ${l.user.name}`}
                              />,
                            )
                          : null,
                      )}
                    </section>
                    {picked.length > 0 && (
                      <div className="og-card space-y-2 p-3">
                        <div className="text-xs font-semibold">Group chat with {picked.length} friend{picked.length > 1 ? "s" : ""} + the AIs</div>
                        <input className="og-input h-10 w-full px-3 text-sm" placeholder="Group name (optional)" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} />
                        <button className="og-primary h-10 w-full text-sm" disabled={busy === "group"} onClick={() => void startChat(picked, groupTitle.trim() || undefined)}>
                          {busy === "group" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />} Start group chat
                        </button>
                      </div>
                    )}
                    {lists.outgoing.length > 0 && (
                      <section className="space-y-1.5">
                        <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--faint)]">Sent requests</div>
                        {lists.outgoing.map((l) =>
                          l.user
                            ? personRow(
                                l.user,
                                <button className="og-btn h-8 px-2.5 text-[11px]" onClick={() => void respond(l.id, "cancel")}>
                                  Cancel
                                </button>,
                              )
                            : null,
                        )}
                      </section>
                    )}
                  </>
                ))}

              {p.tab === "alerts" && (
                <>
                  {!notifs ? (
                    <div className="og-ico py-10 text-[var(--muted)]">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  ) : notifs.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-10 text-center text-xs text-[var(--muted)]">
                      <Bell className="h-8 w-8 opacity-40" />
                      No notifications yet — friend requests and group invites show up here.
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-1">
                        <span className="flex items-center gap-1 text-[11px] text-[var(--faint)]">
                          <CheckCheck className="h-3.5 w-3.5" /> all caught up
                        </span>
                        <button className="flex items-center gap-1 text-[11px] text-[var(--faint)] hover:text-rose-400" onClick={() => void clearAll()}>
                          <Trash2 className="h-3.5 w-3.5" /> Clear
                        </button>
                      </div>
                      {notifs.map((n) => {
                        const d = n.data ?? {};
                        const fid = typeof d.friendshipId === "number" ? d.friendshipId : Number(d.friendshipId) || 0;
                        const pending = n.type === "friend_request" && lists?.incoming.some((l) => l.id === fid);
                        return (
                          <div key={n.id} className={`flex gap-2.5 rounded-2xl p-3 ${n.read ? "bg-[var(--hover)]" : "bg-[color-mix(in_oklab,var(--a1)_16%,transparent)] ring-1 ring-[var(--a1)]"}`}>
                            <span className="og-ico h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white">
                              {n.type === "friend_request" ? <UserPlus className="h-4 w-4" /> : n.type === "group_invite" ? <Users className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold">{n.title}</div>
                              <div className="text-xs text-[var(--muted)]">{n.body}</div>
                              <div className="mt-0.5 text-[10px] text-[var(--faint)]">{ago(n.createdAt)}</div>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {n.type === "friend_request" &&
                                  (pending ? (
                                    <>
                                      <button className="og-primary h-8 px-3 text-xs" onClick={() => void respond(fid, "accept")}>
                                        <Check className="h-3.5 w-3.5" /> Accept
                                      </button>
                                      <button className="og-btn h-8 border border-[var(--border)] px-3 text-xs" onClick={() => void respond(fid, "decline")}>
                                        Decline
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[11px] text-[var(--faint)]">Handled</span>
                                  ))}
                                {n.type === "group_invite" && typeof d.chatId === "string" && (
                                  <button className="og-primary h-8 px-3 text-xs" onClick={() => p.onOpenChat(d.chatId as string)}>
                                    <MessageCircle className="h-3.5 w-3.5" /> Open chat
                                  </button>
                                )}
                                {n.type === "friend_accepted" && typeof d.userId === "string" && (
                                  <button className="og-chip h-8 px-3 text-xs" onClick={() => void startChat([d.userId as string], `${p.user?.name ?? "Me"} & ${String(d.name ?? "friend")}`)}>
                                    <MessageCircle className="h-3.5 w-3.5" /> Say hi
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
