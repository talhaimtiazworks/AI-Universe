"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#07040f", color: "#f5f0ff", fontFamily: "Inter, system-ui, sans-serif" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={64} height={64} />
          <h1 style={{ fontSize: 20, margin: "16px 0 6px" }}>Oggling AI needs a quick refresh</h1>
          <p style={{ color: "#a99cc8", fontSize: 14, margin: 0 }}>Your chats are safe.</p>
          <button
            onClick={() => (reset ? reset() : window.location.reload())}
            style={{ marginTop: 18, padding: "12px 22px", borderRadius: 999, border: 0, color: "#fff", fontWeight: 600, background: "linear-gradient(120deg,#6366f1,#a855f7,#ec4899)", cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
