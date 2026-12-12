"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AtSign, Calendar, Eye, EyeOff, Hash, KeyRound, Loader2, LogIn, Mail, Pencil, RotateCcw, ScanLine, Send, ShieldCheck, UserPlus, UserRound } from "lucide-react";
import { ModelAvatar, UserAvatar } from "./Avatars";
import { QrScanner } from "./Overlays";
import { setToken } from "@/lib/client";
import type { AppUser } from "@/lib/types";

export type AuthStart = "choose" | "register" | "login" | "edit" | "edit-name" | "edit-username" | "edit-email" | "edit-password";
export type AuthHow = "auto" | "register" | "login" | "guest" | "qr" | "reset";
export type EditField = "name" | "username" | "email" | "password";

type Step =
  | "choose"
  | "r_name"
  | "r_email"
  | "r_otp"
  | "r_password"
  | "r_username"
  | "r_dob"
  | "l_username"
  | "l_email"
  | "l_password"
  | "l_otp"
  | "f_username"
  | "f_email"
  | "f_otp"
  | "f_new"
  | "f_new2"
  | "e_menu"
  | "e_name"
  | "e_username"
  | "e_user_pass"
  | "e_email"
  | "e_email_pass"
  | "e_email_otp"
  | "e_cur"
  | "e_re_otp"
  | "e_new"
  | "e_new2"
  | "e_done"
  | "busy"
  | "done";

interface Line {
  id: number;
  from: "jarvis" | "user";
  text: string;
  typing?: boolean;
}
interface Props {
  start?: AuthStart;
  existing?: AppUser | null;
  /** inside Settings / a dialog: hides guest & QR options */
  embedded?: boolean;
  /** the signed-in user (needed for edit flows) */
  user?: AppUser | null;
  onDone: (user: AppUser, settings: Record<string, unknown>, how: AuthHow) => void;
  onUpdated?: (user: AppUser, field: EditField, settings?: Record<string, unknown>) => void;
}
interface Res {
  user?: AppUser;
  settings?: Record<string, unknown>;
  token?: string;
  error?: string;
  field?: string;
  available?: boolean;
  invalid?: boolean;
  challengeId?: string | null;
  delivery?: "email" | "demo";
  demoCode?: string;
  to?: string;
  verified?: boolean;
  ok?: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-z0-9_.]{3,20}$/;
let lineSeq = 0;

async function account(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: Res }> {
  try {
    const r = await fetch("/api/account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await r.json().catch(() => ({}))) as Res;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}
function validDob(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1900 && d.getTime() <= Date.now();
}
const prettyDate = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const first = (n: string) => n.split(" ")[0] || n;
const codeText = (r: Res) =>
  r.delivery === "demo"
    ? `Demo mode: email isn't connected on this server yet, so here's your code instead: ${r.demoCode}. Type it below.`
    : `I've emailed a 6-digit code to ${r.to}. Check your inbox (and spam), then type the code here.`;

function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    const step = Math.max(1, Math.ceil(text.length / 55));
    const iv = setInterval(() => {
      i += step;
      setN(Math.min(text.length, i));
      if (i >= text.length) clearInterval(iv);
    }, 16);
    return () => clearInterval(iv);
  }, [text]);
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span className="og-caret" />}
    </>
  );
}

export default function JarvisAuth({ start = "choose", existing, embedded = false, user, onDone, onUpdated }: Props) {
  const [lines, setLines] = useState<Line[]>([]);
  const [step, setStep] = useState<Step>("choose");
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [hint, setHint] = useState<"email-taken" | "login-failed" | null>(null);
  const [scan, setScan] = useState(false);
  const data = useRef({ name: "", email: "", password: "", username: "", dob: "", challengeId: "", curPass: "", newPass: "", newEmail: "", newUsername: "" });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const started = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const isEdit = start.startsWith("edit");

  const say = (text: string, think = 520) => {
    queue.current = queue.current.then(
      () =>
        new Promise<void>((resolve) => {
          const id = ++lineSeq;
          setTyping(true);
          setLines((l) => [...l, { id, from: "jarvis", text: "", typing: true }]);
          window.setTimeout(() => {
            setLines((l) => l.map((x) => (x.id === id ? { ...x, text, typing: false } : x)));
            setTyping(false);
            window.setTimeout(resolve, Math.min(700, 80 + text.length * 9));
          }, think + Math.min(450, text.length * 5));
        }),
    );
    return queue.current;
  };
  const me = (text: string) => setLines((l) => [...l, { id: ++lineSeq, from: "user", text }]);
  const call = async (body: Record<string, unknown>) => {
    setTyping(true);
    const r = await account(body);
    setTyping(false);
    return r;
  };

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [lines]);
  useEffect(() => {
    if (!typing && !["choose", "busy", "done", "e_menu", "e_done"].includes(step)) field.current?.focus({ preventScroll: true });
  }, [step, typing]);

  const reset = () => {
    data.current = { name: "", email: "", password: "", username: "", dob: "", challengeId: "", curPass: "", newPass: "", newEmail: "", newUsername: "" };
    setHint(null);
    setValue("");
    setShow(false);
  };
  const beginRegister = (intro: string) => {
    reset();
    setStep("r_name");
    void say(intro);
  };
  const beginLogin = () => {
    reset();
    setStep("l_username");
    void say("Welcome back! I'll check your account on my server. First — what's your username?");
  };
  const beginForgot = () => {
    const keep = { username: data.current.username, email: data.current.email };
    reset();
    data.current.username = keep.username;
    data.current.email = keep.email;
    setStep("f_username");
    void say("No problem — I'll email you a code to reset it. What's your username?");
  };
  const beginEdit = (f: EditField | null, greet = false) => {
    reset();
    if (greet) void say(`Hi ${first(user?.name ?? "there")}! I'm Jarvis — I'll update your account safely on my server.`);
    if (!f) {
      setStep("e_menu");
      void say("What would you like to change — your name, username, email or password?");
      return;
    }
    if ((f === "email" || f === "password") && !user?.hasPassword) {
      void say(`You're in guest mode, so you don't have ${f === "email" ? "an email" : "a password"} yet. Let's create your full account — your chats and settings stay with you.`);
      beginRegister("First — what's your name?");
      return;
    }
    if (f === "name") {
      setStep("e_name");
      void say(`Right now I call you ${user?.name ?? "friend"}. What should your new name be?`);
    } else if (f === "username") {
      setStep("e_username");
      void say(`Your username is ${user?.username ? `@${user.username}` : "not set yet"}. What new username would you like? It must be different from everyone else's.`);
    } else if (f === "email") {
      setStep("e_email");
      void say(`Your email is ${user?.email ?? "not set"}. What's your new email address?`);
    } else {
      setStep("e_cur");
      void say("Sure! First, type your current password.");
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (isEdit) {
      beginEdit(start === "edit" ? null : (start.slice(5) as EditField), true);
    } else if (start === "register") {
      void say("Hello! I'm Jarvis — I keep Oggling accounts safe on my server.");
      beginRegister("Let's create your account. First things first — what's your name?");
    } else if (start === "login") {
      void say("Hello! I'm Jarvis.");
      beginLogin();
    } else {
      void say("Hello! I'm Jarvis — I keep Oggling accounts safe on my server.");
      void say("Shall I create a new account for you, or log you in to an account you already have?");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishWith = (r: Res, message: string, how: AuthHow) => {
    setToken(r.token);
    if (!embedded) localStorage.setItem("og_remember", "1");
    setStep("done");
    void say(message).then(() => window.setTimeout(() => r.user && onDone(r.user, r.settings ?? {}, how), 650));
  };
  const saved = (r: Res, f: EditField, message: string) => {
    if (r.user) onUpdated?.(r.user, f, r.settings);
    setStep("e_done");
    void say(message);
  };
  const resend = async () => {
    me("Send a new code");
    const r = await call({ action: "resend", challengeId: data.current.challengeId });
    void say(r.ok ? codeText(r.data) : r.data.error ?? "I couldn't send a new code — please try again.");
  };

  const submit = async () => {
    if (typing) return;
    const raw = value.trim();
    const d = data.current;
    const otp = raw.replace(/\D/g, "");
    switch (step) {
      /* ======================= sign up ======================= */
      case "r_name": {
        const name = raw.replace(/\s+/g, " ");
        if (name.length < 2 || name.length > 40) return void say("I'll need your real name — between 2 and 40 characters, please.", 250);
        me(name);
        setValue("");
        d.name = name;
        setStep("r_email");
        return void say(`Lovely to meet you, ${first(name)}! What's your email address? I'll send a code there to confirm it's really yours.`);
      }
      case "r_email": {
        const email = raw.toLowerCase();
        if (!EMAIL.test(email)) return void say("That doesn't look like an email address. Something like name@gmail.com, please.", 250);
        me(email);
        setValue("");
        const r = await call({ action: "send-code", purpose: "register", email, name: d.name });
        if (!r.ok) {
          if (r.data.field === "email" && r.status === 409) setHint("email-taken");
          return void say(r.data.error ?? "I couldn't send the code. Let's try again — your email?");
        }
        d.email = email;
        d.challengeId = r.data.challengeId ?? "";
        setHint(null);
        setStep("r_otp");
        return void say(codeText(r.data));
      }
      case "r_otp": {
        if (otp.length !== 6) return void say("The code has 6 digits — please type all of them.", 250);
        me("••••••");
        setValue("");
        const r = await call({ action: "verify-code", purpose: "register", challengeId: d.challengeId, code: otp });
        if (!r.ok) return void say(r.data.error ?? "That code isn't right.");
        setStep("r_password");
        return void say("Email confirmed! Now choose a password — at least 6 characters. I store it encrypted, so not even I can read it.");
      }
      case "r_password": {
        if (raw.length < 6) return void say("A little longer please — at least 6 characters.", 250);
        if (raw.length > 100) return void say("That's too long — keep it under 100 characters.", 250);
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        d.password = raw;
        setStep("r_username");
        return void say("Perfect. Next, pick a username — friends will find you with it, and it must be different from everyone else's.");
      }
      case "r_username": {
        const username = raw.toLowerCase().replace(/^@/, "");
        if (!USERNAME.test(username)) return void say("Usernames need 3–20 characters: letters, numbers, dots or underscores.", 250);
        me(`@${username}`);
        setValue("");
        const r = await call({ action: "check", field: "username", value: username });
        if (r.ok && r.data.available === false) return void say(`Sorry, @${username} is already taken. Try another one?`);
        d.username = username;
        setStep("r_dob");
        return void say("Last question — what's your date of birth?");
      }
      case "r_dob": {
        if (!validDob(raw)) return void say("Please choose a valid date of birth from the calendar.", 250);
        me(prettyDate(raw));
        setValue("");
        d.dob = raw;
        setStep("busy");
        await say("Thank you! Saving your account to my server…", 250);
        const r = await call({ action: "register", name: d.name, email: d.email, password: d.password, username: d.username, dob: d.dob, challengeId: d.challengeId });
        if (r.ok && r.data.user && r.data.token) return finishWith(r.data, `All done, ${first(d.name)}! Account @${d.username} is saved on my server — you'll stay signed in on this device.`, "register");
        if (r.data.field === "username") {
          setStep("r_username");
          return void say(r.data.error ?? "That username was just taken — please pick another.");
        }
        if (r.data.field === "otp" || r.data.field === "email") {
          setStep("r_email");
          return void say(r.data.error ?? "Let's confirm your email again — what's your email address?");
        }
        setStep("r_dob");
        setValue(d.dob);
        return void say(r.data.error ?? "My server hiccuped for a second. Press send to try again.");
      }

      /* ======================= log in ======================= */
      case "l_username": {
        const username = raw.toLowerCase().replace(/^@/, "");
        if (!USERNAME.test(username)) return void say("That isn't a valid username — 3–20 letters, numbers, dots or underscores.", 250);
        me(`@${username}`);
        setValue("");
        d.username = username;
        setStep("l_email");
        return void say("Thanks. And the email address on that account?");
      }
      case "l_email": {
        const email = raw.toLowerCase();
        if (!EMAIL.test(email)) return void say("That doesn't look like an email address — try again.", 250);
        me(email);
        setValue("");
        d.email = email;
        setStep("l_password");
        return void say("Now your password.");
      }
      case "l_password": {
        if (!raw) return;
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        setStep("busy");
        await say("Finding your account…", 250);
        const r = await call({ action: "login", username: d.username, email: d.email, password: raw });
        if (r.ok && r.data.challengeId) {
          d.challengeId = r.data.challengeId;
          setStep("l_otp");
          return void say(`Found you! ${codeText(r.data)}`);
        }
        if (r.status === 429 || r.status >= 500) {
          setStep("l_password");
          return void say(r.data.error ?? "Something went wrong — please try your password again.");
        }
        reset();
        setStep("l_username");
        setHint("login-failed");
        return void say(r.status === 0 ? "I couldn't reach my server. Let's try again — your username?" : "Hmm, those details don't match my records. Let's start again — what's your username?");
      }
      case "l_otp": {
        if (otp.length !== 6) return void say("The code has 6 digits — please type all of them.", 250);
        me("••••••");
        setValue("");
        const r = await call({ action: "login-verify", challengeId: d.challengeId, code: otp });
        if (r.ok && r.data.user && r.data.token) return finishWith(r.data, `Confirmed — welcome back, ${first(r.data.user.name)}! Restoring all your chats and settings…`, "login");
        return void say(r.data.error ?? "That code isn't right.");
      }

      /* ======================= forgot password ======================= */
      case "f_username": {
        const username = raw.toLowerCase().replace(/^@/, "");
        if (!USERNAME.test(username)) return void say("That isn't a valid username.", 250);
        me(`@${username}`);
        setValue("");
        d.username = username;
        setStep("f_email");
        return void say("And the email address on that account?");
      }
      case "f_email": {
        const email = raw.toLowerCase();
        if (!EMAIL.test(email)) return void say("That doesn't look like an email address.", 250);
        me(email);
        setValue("");
        d.email = email;
        const r = await call({ action: "send-code", purpose: "reset", username: d.username, email });
        if (!r.ok) {
          setStep("l_password");
          return void say(r.data.error ?? "I couldn't send the code right now.");
        }
        d.challengeId = r.data.challengeId ?? "";
        setStep("f_otp");
        return void say(`If those details match my records, I've emailed a 6-digit code to ${r.data.to}. Type it here.`);
      }
      case "f_otp": {
        if (otp.length !== 6) return void say("The code has 6 digits.", 250);
        me("••••••");
        setValue("");
        const r = await call({ action: "verify-code", purpose: "reset", challengeId: d.challengeId, code: otp });
        if (!r.ok) return void say(r.data.error ?? "That code isn't right.");
        setStep("f_new");
        return void say("Verified! Choose a new password — at least 6 characters.");
      }
      case "f_new": {
        if (raw.length < 6 || raw.length > 100) return void say("Passwords need 6 to 100 characters.", 250);
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        d.newPass = raw;
        setStep("f_new2");
        return void say("Type it once more to confirm.");
      }
      case "f_new2": {
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        if (raw !== d.newPass) {
          setStep("f_new");
          return void say("Those didn't match — let's try again. Your new password?");
        }
        const r = await call({ action: "reset-password", challengeId: d.challengeId, newPassword: raw });
        if (r.ok && r.data.user && r.data.token) return finishWith(r.data, "Password changed and you're logged in! Restoring your chats…", "reset");
        setStep("f_new");
        return void say(r.data.error ?? "That didn't work — let's try a new password again.");
      }

      /* ======================= change account details ======================= */
      case "e_name": {
        const name = raw.replace(/\s+/g, " ");
        if (name.length < 2 || name.length > 40) return void say("Names need 2 to 40 characters.", 250);
        me(name);
        setValue("");
        const r = await call({ action: "update", field: "name", value: name });
        if (!r.ok) return void say(r.data.error ?? "I couldn't save that — try again?");
        return saved(r.data, "name", `Saved on my server! I'll call you ${first(name)} from now on.`);
      }
      case "e_username": {
        const username = raw.toLowerCase().replace(/^@/, "");
        if (!USERNAME.test(username)) return void say("Usernames need 3–20 characters: letters, numbers, dots or underscores.", 250);
        me(`@${username}`);
        setValue("");
        if (username === user?.username) return void say("That's already your username — pick a different one?");
        const c = await call({ action: "check", field: "username", value: username });
        if (c.ok && c.data.available === false) return void say(`Sorry, @${username} is already taken. Try another one?`);
        d.newUsername = username;
        if (user?.hasPassword) {
          setStep("e_user_pass");
          return void say(`@${username} is available! Please confirm with your current password.`);
        }
        const r = await call({ action: "update", field: "username", value: username });
        if (!r.ok) return void say(r.data.error ?? "I couldn't save that — try another username?");
        return saved(r.data, "username", `Done! Your new username is @${username} — friends can find you with it.`);
      }
      case "e_user_pass": {
        if (!raw) return;
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        const r = await call({ action: "update", field: "username", value: d.newUsername, currentPassword: raw });
        if (!r.ok) {
          if (r.data.field === "username") {
            setStep("e_username");
            return void say(r.data.error ?? "That username was just taken — pick another?");
          }
          return void say(r.data.error ?? "That password isn't right — try again.");
        }
        return saved(r.data, "username", `Done! Your new username is @${d.newUsername} — saved on my server.`);
      }
      case "e_email": {
        const email = raw.toLowerCase();
        if (!EMAIL.test(email)) return void say("That doesn't look like an email address.", 250);
        me(email);
        setValue("");
        if (email === (user?.email ?? "").toLowerCase()) return void say("That's already your email — type a different one?");
        const c = await call({ action: "check", field: "email", value: email });
        if (c.ok && c.data.available === false) return void say("That email is already used by another account. Try a different one?");
        d.newEmail = email;
        setStep("e_email_pass");
        return void say("Please confirm with your current password, then I'll send a code to the new email.");
      }
      case "e_email_pass": {
        if (!raw) return;
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        const r = await call({ action: "send-code", purpose: "change-email", email: d.newEmail, currentPassword: raw });
        if (!r.ok) {
          if (r.data.field === "email") {
            setStep("e_email");
            return void say(r.data.error ?? "Let's try a different email.");
          }
          return void say(r.data.error ?? "That password isn't right — try again.");
        }
        d.challengeId = r.data.challengeId ?? "";
        setStep("e_email_otp");
        return void say(codeText(r.data));
      }
      case "e_email_otp": {
        if (otp.length !== 6) return void say("The code has 6 digits.", 250);
        me("••••••");
        setValue("");
        const r = await call({ action: "verify-code", purpose: "change-email", challengeId: d.challengeId, code: otp });
        if (!r.ok) return void say(r.data.error ?? "That code isn't right.");
        return saved(r.data, "email", `Confirmed! Your email is now ${d.newEmail}.`);
      }
      case "e_cur": {
        if (!raw) return;
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        const r = await call({ action: "check-password", currentPassword: raw });
        if (!r.ok) return void say(r.data.error ?? "That password isn't right — try again.");
        d.curPass = raw;
        setStep("e_new");
        return void say("Thanks. Now choose your new password — at least 6 characters.");
      }
      case "e_re_otp": {
        if (otp.length !== 6) return void say("The code has 6 digits.", 250);
        me("••••••");
        setValue("");
        const r = await call({ action: "verify-code", purpose: "reauth", challengeId: d.challengeId, code: otp });
        if (!r.ok) return void say(r.data.error ?? "That code isn't right.");
        setStep("e_new");
        return void say("Verified! Now choose your new password — at least 6 characters.");
      }
      case "e_new": {
        if (raw.length < 6 || raw.length > 100) return void say("Passwords need 6 to 100 characters.", 250);
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        d.newPass = raw;
        setStep("e_new2");
        return void say("Type it once more to confirm.");
      }
      case "e_new2": {
        me("•".repeat(Math.min(12, raw.length)));
        setValue("");
        setShow(false);
        if (raw !== d.newPass) {
          setStep("e_new");
          return void say("Those didn't match — let's try again. Your new password?");
        }
        const r = await call({ action: "update", field: "password", value: raw, currentPassword: d.curPass || undefined, challengeId: d.challengeId || undefined });
        if (!r.ok) {
          setStep("e_cur");
          return void say(r.data.error ?? "That didn't work — type your current password again.");
        }
        return saved(r.data, "password", "Your new password is saved on my server. Use it next time you log in on another device.");
      }
      default:
        return;
    }
  };

  const guest = async () => {
    me("Continue as guest");
    setStep("busy");
    await say("No problem — I'll set you up as a guest with your own username. You can secure it with an email and password any time in Settings.", 250);
    try {
      const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      const j = (await r.json()) as Res;
      if (j.user) {
        setToken(j.token);
        localStorage.setItem("og_remember", "1");
        onDone(j.user, j.settings ?? {}, "guest");
        return;
      }
    } catch {
      /* handled below */
    }
    setStep("choose");
    void say("My server didn't answer. Try again in a moment?");
  };

  /* ---------------- quick-reply chips ---------------- */
  const chips: Array<{ label: string; icon: React.ReactNode; act: () => void; primary?: boolean }> = [];
  const isOtp = step === "r_otp" || step === "l_otp" || step === "f_otp" || step === "e_email_otp" || step === "e_re_otp";
  if (step === "choose") {
    chips.push({ label: "Create account", icon: <UserPlus className="h-4 w-4" />, primary: true, act: () => (me("Create a new account"), beginRegister("Splendid. First things first — what's your name?")) });
    chips.push({ label: "Log in", icon: <LogIn className="h-4 w-4" />, act: () => (me("Log in to my account"), beginLogin()) });
    if (existing && !embedded) chips.push({ label: `Continue as ${existing.name}`, icon: <UserRound className="h-4 w-4" />, act: () => onDone(existing, {}, "auto") });
    if (!embedded) chips.push({ label: "Continue as guest", icon: <UserRound className="h-4 w-4" />, act: () => void guest() });
    if (!embedded) chips.push({ label: "Scan QR", icon: <ScanLine className="h-4 w-4" />, act: () => setScan(true) });
  } else if (isOtp) {
    chips.push({ label: "Send a new code", icon: <RotateCcw className="h-4 w-4" />, act: () => void resend() });
    if (step === "r_otp") chips.push({ label: "Change email", icon: <Mail className="h-4 w-4" />, act: () => (setStep("r_email"), void say("Sure — what's the right email address?")) });
    if (step === "l_otp") chips.push({ label: "Start over", icon: <LogIn className="h-4 w-4" />, act: () => (me("Start over"), beginLogin()) });
    if (step === "e_email_otp") chips.push({ label: "Use another email", icon: <Mail className="h-4 w-4" />, act: () => (setStep("e_email"), void say("Okay — what's the new email address?")) });
  } else if (step === "e_menu" || step === "e_done") {
    const pick = (f: EditField, label: string) => ({ label, icon: <Pencil className="h-4 w-4" />, act: () => (me(`Change my ${f}`), beginEdit(f)) });
    if (step === "e_done") chips.push({ label: "Change something else", icon: <Pencil className="h-4 w-4" />, primary: true, act: () => (setStep("e_menu"), void say("What else would you like to change?")) });
    else chips.push(pick("name", "Name"), pick("username", "Username"), pick("email", "Email"), pick("password", "Password"));
  } else if (step.startsWith("r_")) {
    if (hint === "email-taken") chips.push({ label: "Log in instead", icon: <LogIn className="h-4 w-4" />, primary: true, act: () => (me("Log in instead"), beginLogin()) });
    chips.push({ label: "Start over", icon: <RotateCcw className="h-4 w-4" />, act: () => (embedded ? beginRegister("No problem — let's start again. What's your name?") : (reset(), setStep("choose"), void say("No problem. Create a new account or log in?"))) });
  } else if (step.startsWith("l_")) {
    if (step === "l_password") chips.push({ label: "Forgot password?", icon: <KeyRound className="h-4 w-4" />, act: () => (me("I forgot my password"), beginForgot()) });
    chips.push({ label: "Create account instead", icon: <UserPlus className="h-4 w-4" />, primary: hint === "login-failed", act: () => (me("Create a new account"), beginRegister("Sure! Let's make you a fresh account. What's your name?")) });
  } else if (step.startsWith("f_")) {
    chips.push({ label: "Back to login", icon: <LogIn className="h-4 w-4" />, act: () => (me("Back to login"), beginLogin()) });
  } else if (step === "e_cur" && user?.email) {
    chips.push({
      label: "Forgot current password?",
      icon: <Mail className="h-4 w-4" />,
      act: async () => {
        me("I forgot my current password");
        const r = await call({ action: "send-code", purpose: "reauth" });
        if (!r.ok) return void say(r.data.error ?? "I couldn't send a code right now.");
        data.current.challengeId = r.data.challengeId ?? "";
        setStep("e_re_otp");
        void say(codeText(r.data));
      },
    });
  }
  if (isEdit && step !== "e_menu" && step !== "e_done" && step.startsWith("e_")) {
    chips.push({ label: "Change something else", icon: <Pencil className="h-4 w-4" />, act: () => (setStep("e_menu"), void say("Okay — what would you like to change?")) });
  }

  /* ---------------- input box ---------------- */
  type Kind = { type: string; placeholder: string; icon: React.ReactNode; auto?: string; numeric?: boolean };
  const pw = (placeholder: string, auto = "current-password"): Kind => ({ type: "password", placeholder, icon: <KeyRound className="h-4 w-4" />, auto });
  const code: Kind = { type: "text", placeholder: "6-digit code", icon: <Hash className="h-4 w-4" />, auto: "one-time-code", numeric: true };
  const inputKind: Partial<Record<Step, Kind>> = {
    r_name: { type: "text", placeholder: "Your name", icon: <UserRound className="h-4 w-4" />, auto: "name" },
    r_email: { type: "email", placeholder: "you@gmail.com", icon: <Mail className="h-4 w-4" />, auto: "email" },
    r_otp: code,
    r_password: pw("Choose a password (6+ characters)", "new-password"),
    r_username: { type: "text", placeholder: "username", icon: <AtSign className="h-4 w-4" />, auto: "username" },
    r_dob: { type: "date", placeholder: "Date of birth", icon: <Calendar className="h-4 w-4" />, auto: "bday" },
    l_username: { type: "text", placeholder: "Your username", icon: <AtSign className="h-4 w-4" />, auto: "username" },
    l_email: { type: "email", placeholder: "Account email", icon: <Mail className="h-4 w-4" />, auto: "email" },
    l_password: pw("Password"),
    l_otp: code,
    f_username: { type: "text", placeholder: "Your username", icon: <AtSign className="h-4 w-4" />, auto: "username" },
    f_email: { type: "email", placeholder: "Account email", icon: <Mail className="h-4 w-4" />, auto: "email" },
    f_otp: code,
    f_new: pw("New password (6+ characters)", "new-password"),
    f_new2: pw("Type the new password again", "new-password"),
    e_name: { type: "text", placeholder: "Your new name", icon: <UserRound className="h-4 w-4" />, auto: "name" },
    e_username: { type: "text", placeholder: "new username", icon: <AtSign className="h-4 w-4" />, auto: "username" },
    e_user_pass: pw("Current password"),
    e_email: { type: "email", placeholder: "new@email.com", icon: <Mail className="h-4 w-4" />, auto: "email" },
    e_email_pass: pw("Current password"),
    e_email_otp: code,
    e_cur: pw("Current password"),
    e_re_otp: code,
    e_new: pw("New password (6+ characters)", "new-password"),
    e_new2: pw("Type the new password again", "new-password"),
  };
  const kind = inputKind[step];
  const flow = step.startsWith("r_") ? ["r_name", "r_email", "r_otp", "r_password", "r_username", "r_dob"] : step.startsWith("l_") ? ["l_username", "l_email", "l_password", "l_otp"] : step.startsWith("f_") ? ["f_username", "f_email", "f_otp", "f_new", "f_new2"] : [];
  const progress = flow.indexOf(step) + 1;

  return (
    <div className={`flex min-h-0 flex-col ${embedded ? "h-[min(70dvh,560px)]" : "h-full"}`}>
      <div className="flex items-center gap-3 border-b border-[var(--border)] pb-3">
        <ModelAvatar id="jarvis" size={46} ring={typing} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-bold">
            Jarvis <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">online</span>
          </div>
          <div className="text-[11px] text-[var(--faint)]">{isEdit ? "Account desk · changes are saved instantly" : "Oggling accounts · encrypted"}</div>
        </div>
        {flow.length > 0 && (
          <div className="flex gap-1" aria-label={`Step ${progress} of ${flow.length}`}>
            {flow.map((s, i) => (
              <span key={s} className={`h-1.5 w-3.5 rounded-full transition ${i < progress ? "bg-gradient-to-r from-[var(--a1)] to-[var(--a2)]" : "bg-[var(--border-strong)]"}`} />
            ))}
          </div>
        )}
      </div>

      <div ref={box} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto py-3 pr-1">
        <AnimatePresence initial={false}>
          {lines.map((l) =>
            l.from === "jarvis" ? (
              <motion.div key={l.id} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex items-end gap-2">
                <ModelAvatar id="jarvis" size={26} still />
                <div className="og-card max-w-[85%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm leading-relaxed">
                  {l.typing ? (
                    <span className="og-dots">
                      <span />
                      <span />
                      <span />
                    </span>
                  ) : (
                    <Typewriter text={l.text} />
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div key={l.id} initial={{ opacity: 0, x: 20, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} className="flex items-end justify-end gap-2">
                <div className="og-user max-w-[80%] px-3.5 py-2 text-sm">{l.text}</div>
                <UserAvatar name={data.current.name || user?.name || "U"} src={user?.avatar} size={24} />
              </motion.div>
            ),
          )}
        </AnimatePresence>
      </div>

      {chips.length > 0 && !typing && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap gap-2 pb-2">
          {chips.map((c) => (
            <button key={c.label} onClick={c.act} className={c.primary ? "og-primary h-10 px-4 text-sm" : "og-chip h-10 px-3.5 text-sm font-medium !text-[var(--text)]"}>
              {c.icon} {c.label}
            </button>
          ))}
        </motion.div>
      )}

      {kind ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="og-input flex h-12 flex-1 items-center gap-2 px-3">
            <span className="text-[var(--faint)]">{kind.icon}</span>
            <input
              ref={field}
              value={value}
              onChange={(e) => setValue(kind.numeric ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)}
              type={kind.type === "password" && show ? "text" : kind.type}
              inputMode={kind.numeric ? "numeric" : undefined}
              maxLength={kind.numeric ? 6 : undefined}
              placeholder={kind.placeholder}
              autoComplete={kind.auto}
              autoCapitalize={step === "r_name" || step === "e_name" ? "words" : "none"}
              spellCheck={false}
              max={kind.type === "date" ? new Date().toISOString().slice(0, 10) : undefined}
              min={kind.type === "date" ? "1900-01-01" : undefined}
              disabled={typing}
              className={`h-full min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text)] outline-none placeholder:text-[var(--faint)] [color-scheme:dark] disabled:opacity-60 ${kind.numeric ? "font-mono tracking-[0.4em]" : ""}`}
            />
            {kind.type === "password" && (
              <button type="button" onClick={() => setShow((v) => !v)} className="text-[var(--faint)] hover:text-[var(--text)]" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
          </div>
          <motion.button whileTap={{ scale: 0.88 }} type="submit" disabled={typing || !value.trim()} className="og-primary og-ico h-12 w-12 !rounded-2xl" aria-label="Send to Jarvis">
            <Send className="h-5 w-5" />
          </motion.button>
        </form>
      ) : step === "busy" ? (
        <div className="flex h-12 items-center justify-center gap-2 text-sm text-[var(--muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--a3)]" /> Finding your account…
        </div>
      ) : step === "done" ? (
        <div className="flex h-12 items-center justify-center gap-2 text-sm font-semibold text-emerald-400">
          <ShieldCheck className="h-5 w-5" /> Signed in
        </div>
      ) : null}

      {!embedded && <p className="mt-3 text-center text-[11px] text-[var(--faint)]">You stay signed in on this device — your account and chats are saved on Jarvis&apos;s server.</p>}
      {!embedded && (
        <QrScanner
          open={scan}
          onClose={() => setScan(false)}
          onDone={(u, st) => {
            setScan(false);
            onDone(u, st, "qr");
          }}
        />
      )}
    </div>
  );
}
