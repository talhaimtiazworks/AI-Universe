/**
 * Email delivery for Jarvis's one-time codes.
 * Configure ONE of these (in config/ai-keys.env or platform env vars):
 *   BREVO_API_KEY=...      + EMAIL_FROM=you@yourmail.com   (free 300/day, verify the sender in Brevo)
 *   RESEND_API_KEY=...     + EMAIL_FROM=Oggling AI <no-reply@yourdomain.com>
 *   SENDGRID_API_KEY=...   + EMAIL_FROM=you@yourdomain.com
 *   SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_USER=you@gmail.com SMTP_PASS=<gmail app password>
 */
export type MailResult = { ok: true; provider: string } | { ok: false; reason: "not-configured" | "failed"; detail?: string };

interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const env = (k: string) => (process.env[k] ?? "").trim();

export function mailProvider(): string | null {
  if (env("BREVO_API_KEY")) return "brevo";
  if (env("RESEND_API_KEY")) return "resend";
  if (env("SENDGRID_API_KEY")) return "sendgrid";
  if (env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS")) return "smtp";
  return null;
}

function fromParts() {
  const raw = env("EMAIL_FROM") || env("SMTP_USER") || "onboarding@resend.dev";
  const m = /^(.*)<([^>]+)>$/.exec(raw);
  return m ? { name: m[1].trim() || "Oggling AI", email: m[2].trim(), raw } : { name: "Oggling AI · Jarvis", email: raw, raw: `Oggling AI · Jarvis <${raw}>` };
}

export async function sendMail(mail: Mail): Promise<MailResult> {
  const provider = mailProvider();
  if (!provider) return { ok: false, reason: "not-configured" };
  const from = fromParts();
  try {
    if (provider === "brevo") {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender: { name: from.name, email: from.email }, to: [{ email: mail.to }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text }),
        signal: AbortSignal.timeout(15_000),
      });
      return r.ok ? { ok: true, provider } : { ok: false, reason: "failed", detail: `brevo ${r.status}` };
    }
    if (provider === "resend") {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: from.raw, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
        signal: AbortSignal.timeout(15_000),
      });
      return r.ok ? { ok: true, provider } : { ok: false, reason: "failed", detail: `resend ${r.status}` };
    }
    if (provider === "sendgrid") {
      const r = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${env("SENDGRID_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: mail.to }] }],
          from: { email: from.email, name: from.name },
          subject: mail.subject,
          content: [
            { type: "text/plain", value: mail.text },
            { type: "text/html", value: mail.html },
          ],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      return r.ok ? { ok: true, provider } : { ok: false, reason: "failed", detail: `sendgrid ${r.status}` };
    }
    const nodemailer = await import("nodemailer");
    const port = Number(env("SMTP_PORT") || 465);
    const transport = nodemailer.createTransport({ host: env("SMTP_HOST"), port, secure: port === 465, auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") } });
    await transport.sendMail({ from: from.raw, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
    return { ok: true, provider };
  } catch (e) {
    return { ok: false, reason: "failed", detail: e instanceof Error ? e.message.slice(0, 160) : "send failed" };
  }
}

const PURPOSE_LINE: Record<string, string> = {
  register: "to finish creating your Oggling AI account",
  login: "to confirm it's you logging in",
  "change-email": "to confirm your new email address",
  reset: "to reset your password",
  reauth: "to confirm a change to your account",
};

export function otpEmail(name: string, code: string, purpose: string): Mail {
  const why = PURPOSE_LINE[purpose] ?? "to verify your account";
  const hi = name ? `Hi ${name},` : "Hi,";
  const text = `${hi}\n\nJarvis here from Oggling AI. Your code ${why} is: ${code}\n\nIt expires in 10 minutes. If you didn't ask for this, you can ignore this email — your account is safe.\n\n— Jarvis, Oggling AI`;
  const digits = code
    .split("")
    .map((d) => `<span style="display:inline-block;width:42px;height:52px;line-height:52px;margin:0 4px;border-radius:12px;background:#1e1238;color:#fff;font-size:28px;font-weight:800;text-align:center">${d}</span>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#07040f;font-family:Inter,Segoe UI,Arial,sans-serif;color:#f5f0ff">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
  <div style="font-size:22px;font-weight:800"><span style="color:#c084fc">Oggling</span> AI</div>
  <div style="margin-top:24px;padding:26px 22px;border-radius:20px;background:#140b28;border:1px solid #3b2566">
    <p style="margin:0 0 6px;font-size:15px">${hi}</p>
    <p style="margin:0 0 20px;font-size:15px;color:#c9bfe6">Jarvis here. Your code ${why} is:</p>
    <div style="text-align:center;margin:8px 0 18px">${digits}</div>
    <p style="margin:0;font-size:13px;color:#a99cc8">This code expires in 10 minutes. If you didn't ask for it, just ignore this email — your account is safe.</p>
  </div>
  <p style="margin-top:18px;font-size:12px;color:#6f6390">— Jarvis · Oggling LLC</p>
</div></body></html>`;
  return { to: "", subject: `${code} is your Oggling AI code`, text, html };
}
