import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oggling AI — by Oggling LLC",
  description: "Chat with 39 AI friends at once: group chats, debates, memory, voice, image & video creation, code runner and more.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#07040f",
};

const boot = `(function(){try{var s=JSON.parse(localStorage.getItem('og_settings')||'{}');var d=document.documentElement;d.classList.add(s.theme==='light'?'light':'dark');d.dataset.ui=s.uiTheme||'nebula';d.dataset.font=s.fontSize||'md';d.dataset.bubble=s.bubble||'glow';if(s.reduceMotion)d.dataset.motion='reduce';}catch(e){document.documentElement.classList.add('dark');}})();(function(){var r=function(m){m=String(m||'');if(/ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed/i.test(m)){try{if(sessionStorage.getItem('og_rl'))return;sessionStorage.setItem('og_rl','1');}catch(_){}location.reload();}};window.addEventListener('error',function(e){r(e&&e.message)});window.addEventListener('unhandledrejection',function(e){r(e&&e.reason&&(e.reason.message||e.reason))});setTimeout(function(){try{sessionStorage.removeItem('og_rl')}catch(_){}},20000);})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
