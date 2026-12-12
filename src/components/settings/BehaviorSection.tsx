"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Award, Briefcase, Clock, Drama, Footprints, Gamepad2, Globe, GraduationCap, HeartPulse, House, PartyPopper, Search, ShoppingBag, Sparkles, Users, X } from "lucide-react";
import { ModelAvatar } from "../Avatars";
import { CHAT_MODELS, getModel } from "@/lib/models";
import { BEHAVIORS, BEHAVIOR_CATS, MAX_BEHAVIORS, behaviorFor, behaviorSummary, clockLabel, getBehavior, type BehaviorCat } from "@/lib/behaviors";
import type { Settings } from "@/lib/types";
import { Card, Row, Seg, Toggle } from "./sections";

const CAT_ICON: Record<BehaviorCat, ReactNode> = {
  daily: <House className="h-3.5 w-3.5" />,
  study: <GraduationCap className="h-3.5 w-3.5" />,
  work: <Briefcase className="h-3.5 w-3.5" />,
  health: <HeartPulse className="h-3.5 w-3.5" />,
  fun: <Gamepad2 className="h-3.5 w-3.5" />,
  outing: <ShoppingBag className="h-3.5 w-3.5" />,
  social: <Users className="h-3.5 w-3.5" />,
  online: <Globe className="h-3.5 w-3.5" />,
  mood: <Drama className="h-3.5 w-3.5" />,
  roles: <Award className="h-3.5 w-3.5" />,
  special: <PartyPopper className="h-3.5 w-3.5" />,
};

export function BehaviorSection({ settings: s, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<BehaviorCat | "all">("all");
  const [custom, setCustom] = useState(typeof s.behaviorCustom === "string" ? s.behaviorCustom : "");
  const selected = (Array.isArray(s.behaviors) ? s.behaviors : []).filter((id) => getBehavior(id));
  const targets = (Array.isArray(s.behaviorTargets) ? s.behaviorTargets : []).filter((id) => getModel(id));
  const [scope, setScope] = useState<"all" | "some">(targets.length ? "some" : "all");
  const needle = q.trim().toLowerCase();
  const list = useMemo(() => BEHAVIORS.filter((b) => (cat === "all" || b.cat === cat) && (!needle || `${b.name} ${b.status} ${b.cat}`.toLowerCase().includes(needle))), [cat, needle]);

  const toggle = (id: string) => update({ behaviors: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id].slice(-MAX_BEHAVIORS) });
  const now = new Date();
  const anyActive = selected.length > 0 || Boolean(s.behaviorCustom?.trim()) || s.behaviorRoutine;
  const previewIds = [...(scope === "some" && targets.length ? targets : []), ...CHAT_MODELS.map((m) => m.id)].filter((id, i, a) => a.indexOf(id) === i).slice(0, 6);

  return (
    <div className="grid gap-4">
      <Card icon={<Footprints className="h-4 w-4" />} title="Human Behavior" desc={`${BEHAVIORS.length} real-life behaviors — pick what your AIs are doing and they act like real humans`}>
        <Row label="Daily life mode" hint="Each AI lives its own day by your clock — sleeps at night, school or work in the morning, games in the evening">
          <Toggle on={Boolean(s.behaviorRoutine)} onChange={(v) => update({ behaviorRoutine: v })} />
        </Row>
        <Row label="Realistic replies" hint="Sleeping, busy or driving AIs take a moment longer and answer shorter">
          <Toggle on={s.behaviorRealism !== false} onChange={(v) => update({ behaviorRealism: v })} />
        </Row>
        {anyActive && (
          <div className="rounded-2xl bg-[var(--hover)] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
              <Clock className="h-3.5 w-3.5 text-[var(--a3)]" /> Right now · {clockLabel(now)}
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {previewIds.map((id) => {
                const sum = behaviorSummary(behaviorFor(s, id, now));
                return (
                  <div key={id} className="flex items-center gap-2 text-xs">
                    <ModelAvatar id={id} size={24} still />
                    <span className="w-20 truncate font-semibold">{getModel(id)?.name}</span>
                    <span className="min-w-0 flex-1 truncate text-[var(--muted)]">{sum ? `${sum.status}${sum.routine ? " (routine)" : ""}` : "normal"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <Card icon={<Users className="h-4 w-4" />} title="Apply to">
        <Seg
          value={scope}
          options={[
            ["all", "All AIs"],
            ["some", "Choose AIs"],
          ]}
          onChange={(v) => {
            setScope(v);
            if (v === "all") update({ behaviorTargets: [] });
          }}
        />
        {scope === "some" && (
          <>
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
              {CHAT_MODELS.map((m) => {
                const on = targets.includes(m.id);
                return (
                  <button key={m.id} title={m.name} onClick={() => update({ behaviorTargets: on ? targets.filter((x) => x !== m.id) : [...targets, m.id] })} className={`rounded-full ${on ? "ring-2 ring-[var(--a1)]" : "opacity-40"}`}>
                    <ModelAvatar id={m.id} size={30} still />
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--faint)]">{targets.length ? `Your picks apply to ${targets.map((id) => getModel(id)?.name).join(", ")}` : "Tap the AIs these behaviors should apply to"}</p>
          </>
        )}
      </Card>

      <Card icon={<Sparkles className="h-4 w-4" />} title={`Behaviors (${BEHAVIORS.length})`} desc={`Pick up to ${MAX_BEHAVIORS} at once — they override daily life mode`}>
        <div className="flex min-h-9 flex-wrap items-center gap-1.5">
          {selected.length === 0 ? (
            <span className="text-xs text-[var(--faint)]">No behavior selected{s.behaviorRoutine ? " — daily life mode is running" : ""}</span>
          ) : (
            <>
              {selected.map((id) => (
                <button key={id} onClick={() => toggle(id)} className="flex items-center gap-1 rounded-full bg-gradient-to-r from-[var(--a1)] to-[var(--a2)] px-2.5 py-1 text-xs font-semibold text-white">
                  {getBehavior(id)?.name} <X className="h-3 w-3" />
                </button>
              ))}
              <button className="text-xs text-[var(--faint)] underline" onClick={() => update({ behaviors: [] })}>
                Clear
              </button>
            </>
          )}
        </div>
        <div className="og-input flex h-10 items-center gap-2 px-3">
          <Search className="h-4 w-4 text-[var(--faint)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search behaviors — sleeping, school, doctor…" className="h-full min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none" />
          {q && (
            <button onClick={() => setQ("")} aria-label="Clear search">
              <X className="h-4 w-4 text-[var(--faint)]" />
            </button>
          )}
        </div>
        <div className="flex gap-1 overflow-x-auto pb-1">
          <button data-active={cat === "all"} className="og-chip shrink-0 px-2.5 py-1 text-[11px]" onClick={() => setCat("all")}>
            All
          </button>
          {BEHAVIOR_CATS.map((c) => (
            <button key={c.id} data-active={cat === c.id} className="og-chip shrink-0 px-2.5 py-1 text-[11px]" onClick={() => setCat(c.id)}>
              {CAT_ICON[c.id]} {c.name}
            </button>
          ))}
        </div>
        <div className="grid max-h-[46dvh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
          {list.length === 0 && <p className="text-xs text-[var(--faint)]">No behavior matches “{q}”.</p>}
          {list.map((b) => {
            const on = selected.includes(b.id);
            return (
              <button key={b.id} onClick={() => toggle(b.id)} className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${on ? "border-[var(--a1)] bg-[color-mix(in_oklab,var(--a1)_18%,transparent)]" : "border-[var(--border)] hover:border-[var(--border-strong)]"}`}>
                <span className={`og-ico h-7 w-7 shrink-0 rounded-lg ${on ? "bg-gradient-to-br from-[var(--a1)] to-[var(--a2)] text-white" : "bg-[var(--hover)] text-[var(--a3)]"}`}>{CAT_ICON[b.cat]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{b.name}</span>
                  <span className="block truncate text-[11px] text-[var(--faint)]">AI {b.status}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card icon={<Footprints className="h-4 w-4" />} title="Custom behavior" desc="Describe anything — e.g. “visiting grandma in the village”">
        <textarea className="og-input min-h-[70px] w-full resize-y p-3 text-sm" maxLength={300} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Write what the AIs are doing right now…" />
        <div className="flex gap-2">
          <button className="og-primary h-9 flex-1 text-sm" onClick={() => update({ behaviorCustom: custom.trim() })}>
            Apply custom behavior
          </button>
          {s.behaviorCustom && (
            <button
              className="og-btn h-9 px-3 text-sm"
              onClick={() => {
                setCustom("");
                update({ behaviorCustom: "" });
              }}
            >
              Remove
            </button>
          )}
        </div>
      </Card>
    </div>
  );
}
