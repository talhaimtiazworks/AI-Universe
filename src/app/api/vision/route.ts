import { completeText } from "@/lib/server/providers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { images?: string[]; name?: string; kind?: string; prompt?: string };
  const images = (body.images ?? []).filter((s) => typeof s === "string" && s.startsWith("data:image")).slice(0, 6);
  if (!images.length) return Response.json({ description: "" });
  const isVideo = body.kind === "video";
  const text = await completeText({
    visionOnly: true,
    maxTokens: 400,
    temperature: 0.3,
    messages: [
      {
        role: "system",
        content:
          "You are the eyes of a chat app. Describe exactly what you see so other AIs can talk about it: subjects, people (no identity guesses), text visible (transcribe it), colors, setting, mood, notable details. 3-6 sentences, plain text.",
      },
      {
        role: "user",
        content: `${isVideo ? `These are frames sampled in order from a video named "${body.name ?? "video"}". Describe what happens in the video.` : `Image file: "${body.name ?? "image"}".`} ${body.prompt ?? ""}`,
        images,
      },
    ],
  });
  return Response.json({ description: text });
}
