import { extractText, getDocumentProxy } from "unpdf";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "No file" }, { status: 400 });
    const buf = new Uint8Array(await file.arrayBuffer());
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pdf = await getDocumentProxy(buf);
      const { totalPages, text } = await extractText(pdf, { mergePages: true });
      const clean = (Array.isArray(text) ? text.join("\n") : text).replace(/\s+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
      return Response.json({ text: clean.slice(0, 120_000), pages: totalPages });
    }
    const text = new TextDecoder().decode(buf);
    return Response.json({ text: text.slice(0, 120_000), pages: 1 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Could not read file", text: "" }, { status: 200 });
  }
}
