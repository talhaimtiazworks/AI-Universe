"use client";

import { Component, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
  /** when this value changes, the boundary resets automatically */
  resetKey?: unknown;
  fallback?: (error: Error, reset: () => void) => ReactNode;
  label?: string;
}

/** Catches render/effect errors in a subtree so one broken screen never takes down the whole app. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[Oggling] ${this.props.label ?? "section"} crashed:`, error);
    if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(error.message)) {
      try {
        if (!sessionStorage.getItem("og_rl")) {
          sessionStorage.setItem("og_rl", "1");
          window.location.reload();
        }
      } catch {
        /* ignore */
      }
    }
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);
    return <SectionError message={error.message} onRetry={this.reset} />;
  }
}

export function SectionError({ message, onRetry, title = "This part hit a snag" }: { message?: string; onRetry?: () => void; title?: string }) {
  return (
    <div className="og-card flex flex-col items-center gap-3 px-5 py-8 text-center">
      <span className="og-ico h-11 w-11 rounded-2xl bg-gradient-to-br from-[var(--a2)] to-[var(--a1)] text-white">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div>
        <div className="font-semibold">{title}</div>
        <p className="mt-1 max-w-sm text-xs text-[var(--muted)]">{message || "Something went wrong while loading this section."} The rest of the app still works.</p>
      </div>
      {onRetry && (
        <button className="og-primary h-10 px-5 text-sm" onClick={onRetry}>
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}
