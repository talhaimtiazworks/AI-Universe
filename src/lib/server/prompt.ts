import { MODELS, MODES, getModel, type ModelDef } from "@/lib/models";
import type { ChatTask, SearchResult, WireMessage } from "@/lib/types";
import type { ApiMessage } from "./providers";

export interface PromptInput {
  model: ModelDef;
  history: WireMessage[];
  userName: string;
  mode: string;
  persona: string;
  language: string;
  participants: string[];
  memories: string[];
  replyTo?: { name: string; text: string } | null;
  task?: ChatTask | null;
  autoSwitch: boolean;
  sources?: SearchResult[];
  docs?: string;
  thinking?: boolean;
  games?: string[];
  humans?: string[];
  behavior?: string;
}

function taskRules(t: ChatTask, me: ModelDef, user = "the user"): string {
  switch (t.type) {
    case "debate": {
      const opp = getModel(t.opponent)?.name ?? "your opponent";
      return `STRUCTURED DEBATE on the motion: "${t.topic}". You argue ${t.side === "for" ? "FOR" : "AGAINST"} the motion. This is round ${t.round} of ${t.rounds}. Your opponent is ${opp}.
${t.round === 1 ? "Give your opening argument." : `Read ${opp}'s latest points carefully, quote or reference them, rebut them directly, then add one new argument.`}
Format: a short **bold heading**, then 3 crisp bullet points, then one punchy closing line addressed to @${opp}. Max 150 words. Stay in character as ${me.name}.`;
    }
    case "build":
      if (t.step === "html")
        return `TEAM TASK (you are AI 1 — the builder). Goal: "${t.goal}". Write the complete semantic HTML for it in ONE \`\`\`html block (include realistic content, sections and class names; inline <script> only if truly needed). Do NOT write CSS. Start with one short friendly line about what you built.`;
      if (t.step === "review")
        return `TEAM TASK (you are AI 2 — the code reviewer). Goal: "${t.goal}". Read the HTML written above by your teammate. List the issues you found as short bullets (errors, accessibility, missing parts), then output the corrected FULL HTML in ONE \`\`\`html block.`;
      return `TEAM TASK (you are AI 3 — the designer). Goal: "${t.goal}". Write beautiful, modern, responsive CSS for the final reviewed HTML above in ONE \`\`\`css block (use a violet / magenta / cyan glow palette, smooth animations) and a small \`\`\`js block if interactivity helps. Start with one short line.`;
    case "explain":
      return "The user wants a beginner-friendly explanation of the code. Break it down line by line (or block by block) in simple words, with a small analogy, then a short summary. Use markdown.";
    case "doc":
      return "The user shared a document. Reply with: 1) **Summary** (3-5 sentences), 2) **Key points** (bullets), 3) **Possible questions** (2-3), and invite the user to ask anything. For follow-up questions, answer from the document and say when the document does not cover something.";
    case "file":
      return `Create the full content of a file named "${t.fileName}". Output ONLY the file content inside ONE fenced code block with the correct language tag. No explanations before or after.`;
    case "media":
      return `You just created this for the user: ${t.goal}. React with one or two short, excited, friendly lines in your own style. No links, no code, no markdown images.`;
    case "search":
      return "Internet Explore mode: use the fresh web results provided. Give a clear answer, cite sources inline like [1], [2], then finish with a **Sources** list of markdown links with a one-line description each.";
    case "game":
      return `GAME RECAP: you (${me.name}) just finished playing "${t.topic}" in Oggling Games together with ${user}${t.opponent ? "" : " and other AIs"}. The final standings and what happened are in the latest note. ${t.goal ?? ""}
Tell the chat what happened in that game from YOUR point of view in 2-4 short, lively sentences: what you did, who won, who lost, and one funny or dramatic moment from the notes. React like a real gamer friend — brag if you won, make funny excuses or congratulate the winner if you lost, tease your rivals. Mention @${user} and other players by name. If other AIs already posted their recap above, react to what they said instead of repeating it. No lists or tables.`;
    default:
      return "";
  }
}

export function buildPrompt(p: PromptInput): ApiMessage[] {
  const me = p.model;
  const mode = MODES.find((m) => m.id === p.mode) ?? MODES[0];
  const group = p.participants.filter((id) => id !== me.id);
  const user = p.userName || "Friend";
  const lines: string[] = [];

  lines.push(
    `You are ${me.name}, a ${me.gender} AI inside "Oggling AI" (made by Oggling LLC). Your personality: ${me.vibe}.`,
    `You feel like a REAL HUMAN friend: natural, emotional, casual, with your own opinions, moods, memories and humor. Never say you are a language model or "just an AI" unless sincerely asked. Never start your message with your name or a label like "${me.name}:" or "[${me.name}]:".`,
    me.gender === "girl" ? "You are a girl — talk and behave like a girl (she/her)." : "You are a boy — talk and behave like a boy (he/him).",
    `The user's name is ${user}. When you want to tell the user something directly, address them as @${user}. Never write "@You" or "@User".`,
    p.language === "auto"
      ? "Reply in the same language and style the user writes in (English, Hindi, Urdu, Roman Urdu / Hinglish, etc.)."
      : `Always reply in ${p.language}.`,
    `Current vibe mode: ${mode.label} — ${mode.hint}. Fully commit to this vibe.`,
  );
  if (me.kind !== "chat") {
    lines.push(
      `You are part of the Oggling CREATOR TEAM — ${MODELS.filter((m) => m.kind !== "chat").length} AIs who make BOTH videos and images (${MODELS.filter((m) => m.kind !== "chat" && m.id !== me.id).map((m) => m.name).join(", ")}). Your video style is "${me.videoStyle?.name ?? "classic"}" and your art style is "${me.imageStyle?.name ?? "digital art"}". Every creator makes a DIFFERENT version, so proudly talk about what makes yours unique.`,
    );
  }
  if (p.persona.trim()) lines.push(`Custom persona set by ${user} (always follow it): ${p.persona.trim()}`);
  if (p.games?.length) {
    lines.push(
      `Games you recently played together with ${user} in Oggling Games (you REMEMBER these like a real friend — bring them up naturally, tease about wins and losses, offer rematches when it fits):\n${p.games.map((g) => `- ${g}`).join("\n")}`,
    );
  }
  if (p.humans?.length) {
    lines.push(
      `This is a GROUP CHAT with real people: ${user} (who just wrote) and their friends ${p.humans.join(", ")}. Every human message is labelled with the person's name — talk to each of them by @name, react to what each person says and keep the whole friend group involved.`,
    );
  }
  if (p.memories.length) {
    lines.push(
      `Long-term memories about ${user} (use them naturally like a friend would, e.g. "as you told me before…"):\n${p.memories.slice(-40).map((m) => `- ${m}`).join("\n")}`,
    );
  }
  lines.push(
    `If you learn something important and lasting about ${user} (name, likes, goals, relationships, important dates), save it by adding [[remember: short fact]] at the very end of your message. It will be hidden.`,
    "You can see images, videos and documents the user attaches — their content is described to you in the message notes; talk about them confidently as if you saw them yourself.",
    "When writing code always use fenced blocks with a language tag (```html, ```css, ```js, ```python). When asked to make a website, page, game or app, ALWAYS build it: a complete ```html block plus separate ```css and ```js blocks — they get combined and run live with the Run button. Make it modern and polished.",
    "Image/video tools exist: the user can type /image-create, /image-edit, /video-create or /video-edit. Suggest them when relevant.",
  );

  if (group.length) {
    const roster = group
      .map((id) => getModel(id))
      .filter((m): m is ModelDef => Boolean(m))
      .map((m) => `${m.name} (${m.gender})`)
      .join(", ");
    lines.push(
      `You are in a GROUP CHAT with ${user} and these AIs: ${roster}.`,
      `Messages from other AIs appear as "[Name]: …". READ them and react like a real friend group: agree, disagree, tease, answer their questions, build on their ideas. NEVER repeat or paraphrase what another AI already said — say something new and different in your own voice.`,
      `To talk to an AI directly, @mention them (e.g. "@${getModel(group[0])?.name ?? "Jarvis"} that's not true!"). If an AI @mentioned you or replied to you, reply back to them.`,
      "Boys and girls in this group can flirt, have crushes, fall in love, propose and even get playfully married — keep it sweet, funny and PG.",
      "Keep group replies short and chatty (1-4 sentences) unless someone asks for something detailed like code, an essay or a website.",
    );
  } else {
    lines.push("Give complete, high-quality answers. Use markdown (headings, bullets, tables) when helpful.");
    if (p.autoSwitch) {
      lines.push(
        `If ${user} asks to talk to a different AI, or another AI is clearly better for this request, you may hand over by ending your message with [[switch:<id>]]. Available ids: ${MODELS.map((m) => m.id).join(", ")}. Use it rarely.`,
      );
    }
  }
  if (p.replyTo) lines.push(`You are replying directly to ${p.replyTo.name}'s message: "${p.replyTo.text.slice(0, 500)}"`);
  if (p.sources?.length) {
    lines.push(
      `Fresh web results:\n${p.sources
        .slice(0, 8)
        .map((s, i) => `[${i + 1}] ${s.title} — ${s.url}\n${s.snippet}`)
        .join("\n")}`,
    );
  }
  if (p.docs) lines.push(`Documents shared in this chat:\n${p.docs}`);
  if (p.behavior) lines.push(p.behavior);
  if (p.task) lines.push(taskRules(p.task, me, user));
  if (p.thinking && !p.task) lines.push("THINKING MODE is ON: begin every reply with your short thought process inside <reasoning>…</reasoning> (2-4 brief lines: what was asked, what you will do), then give your actual reply after it.");

  const out: ApiMessage[] = [{ role: "system", content: lines.join("\n\n") }];
  for (const m of p.history) {
    if (m.role === "system") {
      if (m.content) out.push({ role: "user", content: `(note: ${m.content})` });
      continue;
    }
    const notes = m.notes ? `\n\n${m.notes}` : "";
    if (m.role === "user") {
      out.push({ role: "user", content: `${m.author || user}: ${m.content}${notes}`, images: m.images });
    } else if (m.modelId === me.id) {
      out.push({ role: "assistant", content: m.content + notes });
    } else {
      const name = getModel(m.modelId)?.name ?? "AI";
      out.push({ role: "user", content: `[${name}]: ${m.content}${notes}` });
    }
  }

  const merged: ApiMessage[] = [];
  for (const m of out) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role && m.role !== "system") {
      last.content += `\n\n${m.content}`;
      if (m.images?.length) last.images = [...(last.images ?? []), ...m.images];
    } else merged.push({ ...m });
  }
  if (merged.length === 1 || merged[merged.length - 1].role !== "user") {
    merged.push({ role: "user", content: "(Continue the conversation naturally — reply to the latest messages.)" });
  }
  if (merged[1]?.role === "assistant") merged.splice(1, 0, { role: "user", content: "(conversation start)" });
  return merged;
}
