"use client";

import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    console.error("[Oggling] app error:", error);
    if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(String(error?.message ?? ""))) {
      try {
        if (!sessionStorage.getItem("og_rl")) {
          sessionStorage.setItem("og_rl", "1");
          window.location.reload();
        }
      } catch {
        /* ignore */
      }
    }
  }, [error]);
  return (
    <div className="fixed inset-0 flex items-center justify-center p-6">
      <div className="og-backdrop" />
      <div className="og-card relative z-10 flex w-full max-w-sm flex-col items-center gap-4 p-7 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="h-16 w-16" />
        <div>
          <h1 className="text-lg font-bold">
            <span className="og-text-grad">Oggling AI</span> needs a quick refresh
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">Something unexpected happened. Your chats are safe.</p>
        </div>
        <div className="flex w-full gap-2">
          <button className="og-primary h-11 flex-1" onClick={() => (reset ? reset() : window.location.reload())}>
            Try again
          </button>
          <button className="og-btn h-11 flex-1 border border-[var(--border)]" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    </div>
  );
}
