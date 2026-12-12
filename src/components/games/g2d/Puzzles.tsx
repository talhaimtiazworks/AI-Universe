"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Lightbulb, Loader2, Timer } from "lucide-react";
import { ModelAvatar } from "../../Avatars";
import { useGame, Chip, GameShell, Results, aiPlayer, beep, type GameProps, type ResultRow } from "../kit";
import { BUBBLE_COLORS, OBJECTS, TRIVIA_BANK, bubbleAiPick, bubbleCluster, bubbleClusters, bubbleNew, bubblePop, bubbleScore, pick, rand, shuffle, sudoku, type BGrid, type Question } from "../logic";

type Level = "easy" | "medium" | "hard";
const OPPONENTS = ["jarvis", "sonnet", "solora", "nextra", "clexsa", "elina", "sparco", "ness"];
function OppPick({ v, set }: { v: string; set: (id: string) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto">
      {OPPONENTS.map((id) => (
        <button key={id} onClick={() => set(id)} className={`rounded-full transition ${v === id ? "ring-2 ring-[var(--a1)]" : "opacity-50 hover:opacity-100"}`} title={aiPlayer(id).name}>
          <ModelAvatar id={id} size={28} />
        </button>
      ))}
    </div>
  );
}
function LevelChips({ v, set }: { v: Level; set: (l: Level) => void }) {
  return (
    <div className="flex gap-1">
      {(["easy", "medium", "hard"] as Level[]).map((l) => (
        <Chip key={l} active={v === l} onClick={() => set(l)}>
          {l}
        </Chip>
      ))}
    </div>
  );
}
function ScoreBar({ me, ai, oppId, userName, turn }: { me: number; ai: number; oppId: string; userName: string; turn?: 0 | 1 }) {
  return (
    <div className="flex items-center justify-center gap-3 py-2">
      <span className={`rounded-full px-3 py-1 text-sm font-bold ${turn === 0 ? "bg-[var(--a1)] text-white" : "bg-[var(--hover)]"}`}>
        {userName || "You"} · {me}
      </span>
      <span className="text-xs text-[var(--faint)]">vs</span>
      <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${turn === 1 ? "bg-[var(--a2)] text-white" : "bg-[var(--hover)]"}`}>
        <ModelAvatar id={oppId} size={20} /> {aiPlayer(oppId).name} · {ai}
      </span>
    </div>
  );
}
const finalRows = (userName: string, me: number, oppId: string, ai: number, unit = "pts"): ResultRow[] =>
  [
    { name: userName || "You", isUser: true, color: "#fff", value: `${me} ${unit}` },
    { name: aiPlayer(oppId).name, color: aiPlayer(oppId).color, value: `${ai} ${unit}` },
  ].sort((a, b) => parseInt(b.value) - parseInt(a.value));

/* ======================= BUBBLE MATCH ======================= */
export function Bubble({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("solora");
  const [level, setLevel] = useState<Level>("medium");
  const [g, setG] = useState<BGrid>(() => bubbleNew(8, 9, 5));
  const [score, setScore] = useState([0, 0]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [hover, setHover] = useState<string[]>([]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const reset = () => {
    setG(bubbleNew(8, 9, 5));
    setScore([0, 0]);
    setTurn(0);
    setRows(null);
  };
  const popCells = (cells: Array<[number, number]>, who: 0 | 1, grid: BGrid, sc: number[]) => {
    const ng = bubblePop(grid, cells);
    const ns = [...sc];
    ns[who] += bubbleScore(cells.length);
    if (cells.length >= 6) gameApi.log(`${who === 0 ? userName || "The user" : aiPlayer(opp).name} popped a big group of ${cells.length} bubbles (+${bubbleScore(cells.length)})`);
    beep(400 + cells.length * 40, 0.1, "triangle");
    setG(ng);
    setScore(ns);
    setHover([]);
    if (!bubbleClusters(ng).length) {
      setTimeout(() => setRows(finalRows(userName, ns[0], opp, ns[1])), 500);
      return;
    }
    const nt: 0 | 1 = who === 0 ? 1 : 0;
    setTurn(nt);
    if (nt === 1) setTimeout(() => {
      const cl = bubbleAiPick(ng, level);
      if (cl) {
        setHover(cl.map(([r, c]) => `${r},${c}`));
        setTimeout(() => popCells(cl, 1, ng, ns), 650);
      }
    }, 700);
  };
  return (
    <GameShell title="Bubble Match" onExit={onExit} onRestart={reset}>
      <div className="flex h-full flex-col items-center overflow-y-auto p-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          <LevelChips v={level} set={setLevel} />
        </div>
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} turn={turn} />
        <p className="mb-2 text-xs text-[var(--muted)]">Pop groups of 2+ same-colour bubbles. Bigger groups = more points (n×(n−1)).</p>
        <div className="grid gap-1.5 rounded-3xl border border-[var(--border)] bg-[var(--hover)] p-3" style={{ gridTemplateColumns: `repeat(${g[0].length}, minmax(0, 1fr))`, width: "min(94vw, 520px)" }}>
          {g.map((row, r) =>
            row.map((v, c) => {
              const k = `${r},${c}`;
              return (
                <motion.button
                  key={k}
                  layout
                  disabled={v < 0 || turn !== 0}
                  onMouseEnter={() => turn === 0 && v >= 0 && setHover(bubbleCluster(g, r, c).map(([y, x]) => `${y},${x}`))}
                  onClick={() => {
                    const cl = bubbleCluster(g, r, c);
                    if (cl.length >= 2) popCells(cl, 0, g, score);
                  }}
                  className="aspect-square rounded-full transition"
                  style={{
                    background: v < 0 ? "transparent" : `radial-gradient(circle at 32% 30%, #fff8, ${BUBBLE_COLORS[v]} 45%, ${BUBBLE_COLORS[v]}aa)`,
                    boxShadow: v >= 0 && hover.includes(k) ? `0 0 16px ${BUBBLE_COLORS[v]}` : "none",
                    transform: hover.includes(k) ? "scale(1.12)" : undefined,
                  }}
                />
              );
            }),
          )}
        </div>
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "You win!" : `${aiPlayer(opp).name} wins`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= QUESTION MARKS (TRIVIA) ======================= */
export function Trivia({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("jarvis");
  const [level, setLevel] = useState<Level>("medium");
  const [qs, setQs] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [mine, setMine] = useState<number | null>(null);
  const [theirs, setTheirs] = useState<number | null>(null);
  const [score, setScore] = useState([0, 0]);
  const [time, setTime] = useState(12);
  const [reveal, setReveal] = useState(false);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [topic, setTopic] = useState("");
  const load = async () => {
    setQs(null);
    setI(0);
    setScore([0, 0]);
    setRows(null);
    try {
      const r = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "trivia", count: 8, topic }) });
      const j = (await r.json()) as { questions?: Question[] };
      setQs(j.questions && j.questions.length >= 4 ? j.questions : shuffle(TRIVIA_BANK).slice(0, 8));
    } catch {
      setQs(shuffle(TRIVIA_BANK).slice(0, 8));
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const q = qs?.[i];
  useEffect(() => {
    if (!q) return;
    setMine(null);
    setTheirs(null);
    setReveal(false);
    setTime(12);
    const p = level === "easy" ? 0.5 : level === "medium" ? 0.72 : 0.9;
    const aiT = setTimeout(() => setTheirs(Math.random() < p ? q.c : pick([0, 1, 2, 3].filter((x) => x !== q.c))), rand(2500, level === "hard" ? 5000 : 8000));
    const iv = setInterval(() => setTime((t) => Math.max(0, t - 1)), 1000);
    return () => {
      clearTimeout(aiT);
      clearInterval(iv);
    };
  }, [q, level]);
  useEffect(() => {
    if (!q || reveal) return;
    if ((mine !== null && theirs !== null) || time === 0) {
      setReveal(true);
      const ns = [...score];
      if (mine === q.c) ns[0] += 10 + time;
      if (theirs === q.c) ns[1] += 10 + Math.max(0, time - 2);
      gameApi.log(`Q${i + 1} "${q.q.slice(0, 70)}" (answer: ${q.a[q.c]}) — ${userName || "user"} ${mine === q.c ? "right" : "wrong"}, ${aiPlayer(opp).name} ${theirs === q.c ? "right" : "wrong"}`);
      setScore(ns);
      beep(mine === q.c ? 880 : 200, 0.2, "triangle");
      setTimeout(() => {
        if (qs && i + 1 >= qs.length) setRows(finalRows(userName, ns[0], opp, ns[1]));
        else setI((x) => x + 1);
      }, 2200);
    }
  }, [mine, theirs, time, q, reveal, score, qs, i, opp, userName]);
  return (
    <GameShell title="Question Marks · Trivia" onExit={onExit} onRestart={load}>
      <div className="mx-auto flex h-full max-w-xl flex-col gap-3 overflow-y-auto p-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          <LevelChips v={level} set={setLevel} />
        </div>
        <div className="flex gap-2">
          <input className="og-input h-9 flex-1 px-3 text-sm" placeholder="Topic (optional) e.g. cricket, space, movies" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <button className="og-primary h-9 px-4 text-sm" onClick={load}>
            New quiz
          </button>
        </div>
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} />
        {!q ? (
          <div className="og-ico flex-1 text-[var(--muted)]">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
        ) : (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="og-card p-5">
            <div className="mb-2 flex items-center justify-between text-xs text-[var(--muted)]">
              <span>
                Question {i + 1}/{qs?.length}
              </span>
              <span className="flex items-center gap-1">
                <Timer className="h-3.5 w-3.5" /> {time}s
              </span>
            </div>
            <h3 className="mb-4 text-lg font-bold">{q.q}</h3>
            <div className="grid gap-2">
              {q.a.map((a, k) => {
                const right = reveal && k === q.c;
                const wrong = reveal && mine === k && k !== q.c;
                return (
                  <button
                    key={k}
                    disabled={mine !== null || reveal}
                    onClick={() => setMine(k)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${right ? "border-emerald-400 bg-emerald-500/20" : wrong ? "border-rose-400 bg-rose-500/20" : mine === k ? "border-[var(--a1)] bg-[var(--hover)]" : "border-[var(--border)] hover:border-[var(--border-strong)]"}`}
                  >
                    <span>{a}</span>
                    <span className="flex items-center gap-1">
                      {mine === k && <span className="rounded-full bg-white px-1.5 text-[10px] font-bold text-black">YOU</span>}
                      {reveal && theirs === k && <ModelAvatar id={opp} size={20} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-xs text-[var(--muted)]">{theirs !== null && !reveal ? `${aiPlayer(opp).name} has locked an answer!` : reveal ? (theirs === null ? `${aiPlayer(opp).name} ran out of time` : "") : `${aiPlayer(opp).name} is thinking…`}</p>
          </motion.div>
        )}
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Quiz champion!" : `${aiPlayer(opp).name} wins the quiz`} rows={rows ?? []} onAgain={load} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= HIDDEN SPY ======================= */
export function HiddenSpy({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const N = 7;
  const SPIES = 8;
  const [opp, setOpp] = useState("ness");
  const [cells, setCells] = useState<Array<{ spy: boolean; open: number }>>([]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [score, setScore] = useState([0, 0]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const reset = () => {
    const spies = new Set(shuffle(Array.from({ length: N * N }, (_, i) => i)).slice(0, SPIES));
    setCells(Array.from({ length: N * N }, (_, i) => ({ spy: spies.has(i), open: -1 })));
    setTurn(0);
    setScore([0, 0]);
    setRows(null);
  };
  useEffect(reset, []);
  const near = (cs: typeof cells, i: number) => {
    const r = Math.floor(i / N);
    const c = i % N;
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && cs[(r + dr) * N + (c + dc)]?.spy && r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N) n++;
    return n;
  };
  const flip = (i: number, who: 0 | 1, cs = cells, sc = score) => {
    if (cs[i].open >= 0) return;
    const nc = cs.map((x, k) => (k === i ? { ...x, open: who } : x));
    const ns = [...sc];
    if (nc[i].spy) {
      ns[who]++;
      gameApi.log(`${who === 0 ? userName || "The user" : aiPlayer(opp).name} uncovered a hidden spy (${ns[0]}–${ns[1]})`);
      beep(900, 0.15, "triangle");
    } else beep(300, 0.05);
    setCells(nc);
    setScore(ns);
    const found = nc.filter((x) => x.spy && x.open >= 0).length;
    if (found >= SPIES) {
      setTimeout(() => setRows(finalRows(userName, ns[0], opp, ns[1], "spies")), 400);
      return;
    }
    const nt: 0 | 1 = nc[i].spy ? who : who === 0 ? 1 : 0;
    setTurn(nt);
    if (nt === 1) setTimeout(() => aiMove(nc, ns), 800);
  };
  const aiMove = (cs: typeof cells, sc: number[]) => {
    const closed = cs.map((x, i) => (x.open < 0 ? i : -1)).filter((i) => i >= 0);
    const weight = (i: number) => {
      const r = Math.floor(i / N);
      const c = i % N;
      let w = 0.1;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const k = (r + dr) * N + (c + dc);
          if ((dr || dc) && r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N && cs[k].open >= 0 && !cs[k].spy) w += near(cs, k);
        }
      return w + Math.random() * 0.8;
    };
    const best = closed.sort((a, b) => weight(b) - weight(a))[0];
    flip(best, 1, cs, sc);
  };
  return (
    <GameShell title="Hidden Spy" onExit={onExit} onRestart={reset}>
      <div className="flex h-full flex-col items-center overflow-y-auto p-3">
        <OppPick v={opp} set={setOpp} />
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} turn={turn} />
        <p className="mb-2 max-w-md text-center text-xs text-[var(--muted)]">Take turns uncovering tiles. Find a spy = point + extra turn. Numbers show how many spies are hidden next to that tile.</p>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`, width: "min(92vw, 460px)" }}>
          {cells.map((x, i) => (
            <motion.button
              key={i}
              whileTap={{ scale: 0.9 }}
              disabled={x.open >= 0 || turn !== 0}
              onClick={() => flip(i, 0)}
              className={`og-ico aspect-square rounded-xl border text-lg font-bold transition ${x.open < 0 ? "border-[var(--border)] bg-gradient-to-br from-[#2a1550] to-[#150a2c] hover:border-[var(--a1)]" : x.spy ? (x.open === 0 ? "border-[var(--a1)] bg-[color-mix(in_oklab,var(--a1)_30%,transparent)]" : "border-[var(--a2)] bg-[color-mix(in_oklab,var(--a2)_30%,transparent)]") : "border-transparent bg-[var(--hover)]"}`}
            >
              {x.open >= 0 ? x.spy ? <span>🕵️</span> : <span className="text-sm text-[var(--a3)]">{near(cells, i) || ""}</span> : null}
            </motion.button>
          ))}
        </div>
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Master spy hunter!" : `${aiPlayer(opp).name} found more spies`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= FINDER ======================= */
export function Finder({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("solora");
  const [round, setRound] = useState(0);
  const [items, setItems] = useState<Array<{ e: string; name: string; x: number; y: number; r: number; s: number }>>([]);
  const [target, setTarget] = useState<(typeof OBJECTS)[number] | null>(null);
  const [clue, setClue] = useState("");
  const [score, setScore] = useState([0, 0]);
  const [flash, setFlash] = useState("");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const aiTimer = useRef<number | undefined>(undefined);
  const ROUNDS = 6;
  const newRound = (r: number, sc: number[]) => {
    window.clearTimeout(aiTimer.current);
    if (r >= ROUNDS) {
      setRows(finalRows(userName, sc[0], opp, sc[1], "found"));
      return;
    }
    const objs = shuffle(OBJECTS).slice(0, 26);
    const t = pick(objs);
    setItems(objs.map((o) => ({ ...o, x: rand(4, 92), y: rand(6, 90), r: rand(-30, 30), s: rand(0.9, 1.6) })));
    setTarget(t);
    setClue(t.hint);
    setRound(r);
    fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "clue", modelId: opp, target: t.name }) })
      .then((x) => x.json())
      .then((j: { clue?: string }) => j.clue && setClue(j.clue))
      .catch(() => {});
    aiTimer.current = window.setTimeout(() => {
      setFlash(`${aiPlayer(opp).name} found the ${t.name} first!`);
      gameApi.log(`${aiPlayer(opp).name} found the ${t.name} before ${userName || "the user"}`);
      const ns = [sc[0], sc[1] + 1];
      setScore(ns);
      beep(200, 0.2);
      setTimeout(() => {
        setFlash("");
        newRound(r + 1, ns);
      }, 1500);
    }, rand(9000, 15000));
  };
  useEffect(() => {
    newRound(0, [0, 0]);
    return () => window.clearTimeout(aiTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <GameShell title="Finder" onExit={onExit} onRestart={() => { setScore([0, 0]); setRows(null); newRound(0, [0, 0]); }}>
      <div className="flex h-full flex-col p-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
        </div>
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} />
        <div className="og-card mx-auto mb-2 flex max-w-xl items-center gap-3 px-4 py-2">
          <ModelAvatar id={opp} size={30} />
          <p className="text-sm">
            <b>Clue {round + 1}/{ROUNDS}:</b> {clue}
          </p>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-[var(--border)] bg-[radial-gradient(circle_at_30%_20%,#2a1550,#0b0614)]">
          {items.map((o) => (
            <button
              key={o.name}
              onClick={() => {
                if (!target) return;
                if (o.name === target.name) {
                  window.clearTimeout(aiTimer.current);
                  const ns = [score[0] + 1, score[1]];
                  setScore(ns);
                  setFlash("Found it!");
                  gameApi.log(`${userName || "The user"} found the ${target.name} from ${aiPlayer(opp).name}'s clue`);
                  beep(880, 0.2, "triangle");
                  setTimeout(() => {
                    setFlash("");
                    newRound(round + 1, ns);
                  }, 900);
                } else beep(160, 0.05);
              }}
              className="absolute select-none transition hover:scale-125"
              style={{ left: `${o.x}%`, top: `${o.y}%`, transform: `rotate(${o.r}deg) scale(${o.s})`, fontSize: 30 }}
              aria-label="hidden object"
            >
              {o.e}
            </button>
          ))}
          {flash && <div className="og-ico absolute inset-0 bg-black/40 text-2xl font-black text-white">{flash}</div>}
        </div>
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Sharp eyes!" : `${aiPlayer(opp).name} found more`} rows={rows ?? []} onAgain={() => { setScore([0, 0]); setRows(null); newRound(0, [0, 0]); }} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= BRAIN BOOST (SUDOKU) ======================= */
export function BrainBoost({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("clexsa");
  const [mode, setMode] = useState<"guide" | "race">("guide");
  const [game, setGame] = useState(() => sudoku(42));
  const [board, setBoard] = useState<number[][]>(() => game.puzzle.map((r) => [...r]));
  const [owner, setOwner] = useState<number[][]>(() => game.puzzle.map((r) => r.map((v) => (v ? 9 : 0))));
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [bad, setBad] = useState<string>("");
  const [tip, setTip] = useState("Pick a cell, then a number. Stuck? Ask the AI guide for a hint.");
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const reset = (m = mode) => {
    const g = sudoku(m === "race" ? 36 : 42);
    setGame(g);
    setBoard(g.puzzle.map((r) => [...r]));
    setOwner(g.puzzle.map((r) => r.map((v) => (v ? 9 : 0))));
    setRows(null);
    setTip(m === "race" ? `Race! ${aiPlayer(opp).name} is solving too — fill more correct cells than ${aiPlayer(opp).name}.` : "Pick a cell, then a number. Stuck? Ask the AI guide for a hint.");
  };
  const counts = useMemo(() => [owner.flat().filter((x) => x === 1).length, owner.flat().filter((x) => x === 2).length], [owner]);
  const done = board.every((r, i) => r.every((v, j) => v === game.solution[i][j]));
  useEffect(() => {
    if (done && !rows) setRows(mode === "race" ? finalRows(userName, counts[0], opp, counts[1], "cells") : [{ name: userName || "You", isUser: true, color: "#fff", value: `${counts[0]} cells` }]);
  }, [done, rows, mode, counts, userName, opp]);
  useEffect(() => {
    if (mode !== "race" || done) return;
    const iv = setInterval(() => {
      setBoard((b) => {
        const empty: Array<[number, number]> = [];
        b.forEach((r, i) => r.forEach((v, j) => !v && empty.push([i, j])));
        if (!empty.length) return b;
        const [i, j] = pick(empty);
        const nb = b.map((r) => [...r]);
        nb[i][j] = game.solution[i][j];
        setOwner((o) => o.map((r, a) => r.map((v, c) => (a === i && c === j ? 2 : v))));
        return nb;
      });
    }, 4200);
    return () => clearInterval(iv);
  }, [mode, game, done]);
  const put = (n: number) => {
    if (!sel) return;
    const [i, j] = sel;
    if (owner[i][j] === 9 || owner[i][j] === 2) return;
    if (n === game.solution[i][j]) {
      setBoard((b) => b.map((r, a) => r.map((v, c) => (a === i && c === j ? n : v))));
      setOwner((o) => o.map((r, a) => r.map((v, c) => (a === i && c === j ? 1 : v))));
      beep(700, 0.06);
    } else {
      setBad(`${i},${j}`);
      beep(150, 0.15);
      setTimeout(() => setBad(""), 500);
    }
  };
  const hint = () => {
    const empty: Array<[number, number]> = [];
    board.forEach((r, i) => r.forEach((v, j) => !v && empty.push([i, j])));
    if (!empty.length) return;
    const scored = empty.map(([i, j]) => {
      const used = new Set([...board[i], ...board.map((r) => r[j]), ...board.slice(Math.floor(i / 3) * 3, Math.floor(i / 3) * 3 + 3).flatMap((r) => r.slice(Math.floor(j / 3) * 3, Math.floor(j / 3) * 3 + 3))]);
      return { i, j, free: 9 - [...used].filter(Boolean).length };
    });
    const best = scored.sort((a, b) => a.free - b.free)[0];
    const v = game.solution[best.i][best.j];
    gameApi.log(`${aiPlayer(opp).name} gave ${userName || "the user"} a Sudoku hint (row ${best.i + 1}, column ${best.j + 1} is ${v})`);
    setSel([best.i, best.j]);
    setTip(`${aiPlayer(opp).name}: Look at row ${best.i + 1}, column ${best.j + 1} — only ${best.free === 1 ? "one number fits" : `${best.free} numbers fit`}. It's ${v}, because the row, column and box already use the others.`);
    setBoard((b) => b.map((r, a) => r.map((x, c) => (a === best.i && c === best.j ? v : x))));
    setOwner((o) => o.map((r, a) => r.map((x, c) => (a === best.i && c === best.j ? 2 : x))));
  };
  return (
    <GameShell title="Brain Boost · Sudoku" onExit={onExit} onRestart={() => reset()}>
      <div className="flex h-full flex-col items-center gap-2 overflow-y-auto p-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          <Chip active={mode === "guide"} onClick={() => { setMode("guide"); reset("guide"); }}>AI guide</Chip>
          <Chip active={mode === "race"} onClick={() => { setMode("race"); reset("race"); }}>Race vs AI</Chip>
        </div>
        {mode === "race" && <ScoreBar me={counts[0]} ai={counts[1]} oppId={opp} userName={userName} />}
        <div className="og-card flex max-w-md items-start gap-2 px-3 py-2 text-xs">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--a3)]" /> {tip}
        </div>
        <div className="grid grid-cols-9 overflow-hidden rounded-xl border-2 border-[var(--a1)]" style={{ width: "min(94vw, 430px)" }}>
          {board.map((r, i) =>
            r.map((v, j) => {
              const isSel = sel?.[0] === i && sel?.[1] === j;
              const o = owner[i][j];
              return (
                <button
                  key={`${i}${j}`}
                  onClick={() => setSel([i, j])}
                  className={`og-ico aspect-square text-base font-bold sm:text-lg ${(j + 1) % 3 === 0 && j < 8 ? "border-r-2 border-r-[var(--a1)]" : "border-r border-r-[var(--border)]"} ${(i + 1) % 3 === 0 && i < 8 ? "border-b-2 border-b-[var(--a1)]" : "border-b border-b-[var(--border)]"} ${isSel ? "bg-[color-mix(in_oklab,var(--a1)_35%,transparent)]" : sel && (sel[0] === i || sel[1] === j) ? "bg-[var(--hover)]" : ""} ${bad === `${i},${j}` ? "bg-rose-500/40" : ""}`}
                  style={{ color: o === 9 ? "var(--text)" : o === 1 ? "var(--a3)" : "var(--a2)" }}
                >
                  {v || ""}
                </button>
              );
            }),
          )}
        </div>
        <div className="grid grid-cols-9 gap-1" style={{ width: "min(94vw, 430px)" }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} onClick={() => put(n)} className="og-chip og-ico aspect-square justify-center text-base font-bold">
              {n}
            </button>
          ))}
        </div>
        {mode === "guide" && (
          <button className="og-primary h-10 px-5 text-sm" onClick={hint}>
            <Lightbulb className="h-4 w-4" /> Ask {aiPlayer(opp).name} for a hint
          </button>
        )}
      </div>
      <Results open={!!rows} title="Puzzle solved!" rows={rows ?? []} onAgain={() => reset()} onExit={onExit} />
    </GameShell>
  );
}

/* ======================= TIC-TAC-TOE (minimax) ======================= */
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b: string[]) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d])?.map((i) => i) ?? null;
function minimax(b: string[], ai: boolean): { s: number; i: number } {
  const w = winner(b);
  if (w) return { s: b[w[0]] === "O" ? 10 : -10, i: -1 };
  if (b.every(Boolean)) return { s: 0, i: -1 };
  let best = { s: ai ? -99 : 99, i: -1 };
  b.forEach((v, i) => {
    if (v) return;
    const nb = [...b];
    nb[i] = ai ? "O" : "X";
    const r = minimax(nb, !ai);
    if (ai ? r.s > best.s : r.s < best.s) best = { s: r.s, i };
  });
  return best;
}
export function TicTacToe({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("jarvis");
  const [level, setLevel] = useState<Level>("hard");
  const [b, setB] = useState<string[]>(Array(9).fill(""));
  const [score, setScore] = useState([0, 0, 0]);
  const w = winner(b);
  const over = Boolean(w) || b.every(Boolean);
  const play = (i: number) => {
    if (b[i] || over) return;
    const nb = [...b];
    nb[i] = "X";
    beep(600, 0.05);
    setB(nb);
    if (winner(nb) || nb.every(Boolean)) return end(nb);
    setTimeout(() => {
      const free = nb.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0);
      const smart = level === "hard" || (level === "medium" && Math.random() < 0.7) || (level === "easy" && Math.random() < 0.3);
      const mv = smart ? minimax(nb, true).i : pick(free);
      const nb2 = [...nb];
      nb2[mv] = "O";
      beep(400, 0.05);
      setB(nb2);
      if (winner(nb2) || nb2.every(Boolean)) end(nb2);
    }, 450);
  };
  const end = (nb: string[]) => {
    const ww = winner(nb);
    gameApi.log(ww ? `${nb[ww[0]] === "X" ? userName || "The user" : aiPlayer(opp).name} won a round of Tic-Tac-Toe` : "A Tic-Tac-Toe round ended in a draw");
    setScore((s) => (ww ? (nb[ww[0]] === "X" ? [s[0] + 1, s[1], s[2]] : [s[0], s[1] + 1, s[2]]) : [s[0], s[1], s[2] + 1]));
  };
  const exitTtt = () => {
    if (score[0] + score[1] + score[2] > 0) {
      gameApi.finish({
        headline: score[0] > score[1] ? `${userName || "You"} beat ${aiPlayer(opp).name}` : score[1] > score[0] ? `${aiPlayer(opp).name} won the series` : "Series tied",
        subtitle: `${score[2]} draws`,
        rows: [
          { name: userName || "You", isUser: true, color: "#fff", value: `${score[0]} wins` },
          { name: aiPlayer(opp).name, id: opp, color: aiPlayer(opp).color, value: `${score[1]} wins` },
        ].sort((a, b) => parseInt(b.value) - parseInt(a.value)),
      });
    }
    onExit();
  };
  return (
    <GameShell title="Tic-Tac-Toe" onExit={exitTtt} onRestart={() => setB(Array(9).fill(""))}>
      <div className="flex h-full flex-col items-center gap-3 overflow-y-auto p-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          <LevelChips v={level} set={setLevel} />
        </div>
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} />
        <p className="text-xs text-[var(--muted)]">Draws: {score[2]} · {level === "hard" ? "Unbeatable minimax AI" : "AI makes some mistakes"}</p>
        <div className="grid grid-cols-3 gap-2" style={{ width: "min(86vw, 340px)" }}>
          {b.map((v, i) => (
            <motion.button key={i} whileTap={{ scale: 0.92 }} onClick={() => play(i)} className={`og-card og-ico aspect-square text-5xl font-black ${w?.includes(i) ? "ring-2 ring-[var(--a3)]" : ""}`}>
              <motion.span initial={v ? { scale: 0 } : false} animate={{ scale: 1 }} style={{ color: v === "X" ? "var(--a3)" : "var(--a2)" }}>
                {v}
              </motion.span>
            </motion.button>
          ))}
        </div>
        {over && (
          <div className="flex flex-col items-center gap-2">
            <div className="text-lg font-bold">{w ? (b[w[0]] === "X" ? "You win!" : `${aiPlayer(opp).name} wins!`) : "It's a draw!"}</div>
            <button className="og-primary h-10 px-6 text-sm" onClick={() => setB(Array(9).fill(""))}>
              Next round
            </button>
          </div>
        )}
      </div>
    </GameShell>
  );
}

/* ======================= MEMORY MATCH ======================= */
export function Memory({ userName, onExit }: GameProps) {
  const gameApi = useGame();
  const [opp, setOpp] = useState("elina");
  const [level, setLevel] = useState<Level>("medium");
  const deal = () => shuffle(shuffle(OBJECTS).slice(0, 8).flatMap((o) => [o.e, o.e])).map((e) => ({ e, open: false, owner: -1 }));
  const [cards, setCards] = useState(deal);
  const [up, setUp] = useState<number[]>([]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [score, setScore] = useState([0, 0]);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const seen = useRef(new Map<number, string>());
  const reset = () => {
    setCards(deal());
    setUp([]);
    setTurn(0);
    setScore([0, 0]);
    setRows(null);
    seen.current.clear();
  };
  const reveal = (i: number, who: 0 | 1, cs = cards, u = up, sc = score) => {
    if (cs[i].open || u.includes(i) || u.length >= 2) return;
    const nu = [...u, i];
    setUp(nu);
    if (Math.random() < (level === "easy" ? 0.35 : level === "medium" ? 0.65 : 0.92)) seen.current.set(i, cs[i].e);
    beep(500, 0.04);
    if (nu.length === 2) {
      setTimeout(() => {
        const [a, b] = nu;
        const match = cs[a].e === cs[b].e;
        const nc = cs.map((c, k) => (match && (k === a || k === b) ? { ...c, open: true, owner: who } : c));
        const ns = [...sc];
        if (match) {
          ns[who]++;
          gameApi.log(`${who === 0 ? userName || "The user" : aiPlayer(opp).name} matched a pair of ${cs[a].e} (${ns[0]}–${ns[1]})`);
          seen.current.delete(a);
          seen.current.delete(b);
          beep(880, 0.15, "triangle");
        }
        setCards(nc);
        setScore(ns);
        setUp([]);
        if (nc.every((c) => c.open)) {
          setRows(finalRows(userName, ns[0], opp, ns[1], "pairs"));
          return;
        }
        const nt: 0 | 1 = match ? who : who === 0 ? 1 : 0;
        setTurn(nt);
        if (nt === 1) setTimeout(() => aiTurn(nc, ns), 700);
      }, 850);
    } else if (who === 1) {
      setTimeout(() => {
        const first = cs[i].e;
        const known = [...seen.current.entries()].find(([k, e]) => k !== i && e === first && !cs[k].open);
        const closed = cs.map((c, k) => (!c.open && k !== i ? k : -1)).filter((k) => k >= 0);
        reveal(known ? known[0] : pick(closed), 1, cs, nu, sc);
      }, 650);
    }
  };
  const aiTurn = (cs: typeof cards, sc: number[]) => {
    const entries = [...seen.current.entries()].filter(([k]) => !cs[k].open);
    const pair = entries.find(([k, e]) => entries.some(([k2, e2]) => k2 !== k && e2 === e));
    const closed = cs.map((c, k) => (!c.open ? k : -1)).filter((k) => k >= 0);
    reveal(pair ? pair[0] : pick(closed), 1, cs, [], sc);
  };
  return (
    <GameShell title="Memory Match" onExit={onExit} onRestart={reset}>
      <div className="flex h-full flex-col items-center gap-2 overflow-y-auto p-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <OppPick v={opp} set={setOpp} />
          <LevelChips v={level} set={setLevel} />
        </div>
        <ScoreBar me={score[0]} ai={score[1]} oppId={opp} userName={userName} turn={turn} />
        <div className="grid grid-cols-4 gap-2" style={{ width: "min(92vw, 420px)" }}>
          {cards.map((c, i) => {
            const show = c.open || up.includes(i);
            return (
              <motion.button
                key={i}
                onClick={() => turn === 0 && reveal(i, 0)}
                animate={{ rotateY: show ? 0 : 180 }}
                transition={{ duration: 0.35 }}
                className={`og-ico aspect-square rounded-2xl border text-4xl ${show ? (c.owner === 1 ? "border-[var(--a2)] bg-[var(--hover)]" : "border-[var(--a1)] bg-[var(--hover)]") : "border-[var(--border)] bg-gradient-to-br from-[var(--a1)] to-[var(--a2)]"}`}
              >
                {show ? c.e : ""}
              </motion.button>
            );
          })}
        </div>
      </div>
      <Results open={!!rows} title={rows?.[0]?.isUser ? "Great memory!" : `${aiPlayer(opp).name} remembered more`} rows={rows ?? []} onAgain={reset} onExit={onExit} />
    </GameShell>
  );
}
