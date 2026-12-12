"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BrandLogo } from "./Avatars";
import JarvisAuth, { type AuthHow } from "./JarvisAuth";
import type { AppUser } from "@/lib/types";

interface Props {
  existing: AppUser | null;
  remembered: boolean;
  onDone: (user: AppUser, settings: Record<string, unknown>, how?: AuthHow) => void;
}

export default function Intro({ existing, remembered, onDone }: Props) {
  const [phase, setPhase] = useState<"splash" | "auth">("splash");

  useEffect(() => {
    const t = setTimeout(
      () => {
        if (existing) onDone(existing, {}, "auto");
        else setPhase("auth");
      },
      existing ? 2300 : 3000,
    );
    return () => clearTimeout(t);
  }, [existing, remembered, onDone]);

  const word = "Oggling";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden p-3 sm:p-4">
      <div className="og-backdrop" />
      <div className="og-grid" />
      <AnimatePresence mode="wait">
        {phase === "splash" ? (
          <motion.div key="splash" className="relative z-10 flex flex-col items-center" exit={{ opacity: 0, scale: 0.92, filter: "blur(10px)" }} transition={{ duration: 0.5 }}>
            <motion.div initial={{ scale: 0.2, opacity: 0, rotate: -25 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 140, damping: 14 }} className="og-float">
              <BrandLogo size={148} glow />
            </motion.div>
            <div className="mt-8 flex items-baseline gap-3 [perspective:600px]">
              <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
                {word.split("").map((ch, i) => (
                  <span key={i} className="og-letter og-text-grad" style={{ animationDelay: `${0.55 + i * 0.07}s` }}>
                    {ch}
                  </span>
                ))}
              </h1>
              <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="rounded-md border border-[var(--border-strong)] px-2 py-0.5 text-sm font-semibold tracking-[0.25em] text-[var(--muted)]">
                LLC
              </motion.span>
            </div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mt-3 text-sm text-[var(--muted)]">
              AI friends that talk to you — and to each other
            </motion.p>
            <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.6, duration: 2.2, ease: "easeInOut" }} className="og-ring mt-6 h-[3px] w-44 origin-left rounded-full" />
          </motion.div>
        ) : (
          <motion.div
            key="auth"
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 160, damping: 20 }}
            className="og-card relative z-10 flex h-[min(92dvh,700px)] w-full max-w-md flex-col px-4 pb-4 pt-5 sm:px-6"
          >
            <div className="mb-3 flex items-center justify-center gap-2.5">
              <BrandLogo size={34} />
              <div className="leading-tight">
                <div className="text-lg font-bold">
                  <span className="og-text-grad">Oggling</span> AI
                </div>
                <div className="text-[9px] font-semibold tracking-[0.3em] text-[var(--faint)]">BY OGGLING LLC</div>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <JarvisAuth existing={existing} onDone={onDone} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
