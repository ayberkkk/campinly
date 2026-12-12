import nodemailer, { type Transporter } from "nodemailer"
import { SUPPORT_EMAIL } from "@/lib/contact"
import { getEnv } from "@/lib/env"
import { LOGO_CID, LOGO_PNG_BASE64 } from "./logo"
import type { MailContent } from "./templates"

export * from "./templates"

const globalForMail = globalThis as unknown as { mailer?: Transporter }

function getTransport(): Transporter {
  if (!globalForMail.mailer) {
    globalForMail.mailer = nodemailer.createTransport(getEnv().SMTP_URL)
  }
  return globalForMail.mailer
}

/** Deneme üyelerinin var olamayacak adresleri (`@campinly.local`): gerçek sağlayıcıya gönderilirse geri döner ve gönderen itibarını düşürür. */
export function isUndeliverable(to: string, smtpUrl: string): boolean {
  return /\.(local|test|example|invalid|localhost)$/i.test(to) && !["localhost", "127.0.0.1", "mailpit"].includes(new URL(smtpUrl).hostname)
}

/** E-posta gönderir; hata fırlatır (çağıran yakalamaktan sorumlu). Yanıtlar destek adresine gider. */
export async function sendMail(to: string, content: MailContent): Promise<void> {
  if (isUndeliverable(to, getEnv().SMTP_URL)) return console.info("[mail] deneme adresi, gönderilmedi")
  await getTransport().sendMail({
    from: getEnv().MAIL_FROM,
    replyTo: SUPPORT_EMAIL,
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
    ...(content.html.includes(`cid:${LOGO_CID}`)
      ? { attachments: [{ filename: "campinly.png", content: LOGO_PNG_BASE64, encoding: "base64", contentType: "image/png", cid: LOGO_CID }] }
      : {}),
  })
}

/** Hata yutan sürüm: false dönerse gönderilemedi (loglanır, e-posta adresi loga yazılmaz). */
export async function sendMailSafe(to: string, content: MailContent, label: string): Promise<boolean> {
  try {
    await sendMail(to, content)
    return true
  } catch (err) {
    console.error(`[mail] "${label}" gönderilemedi:`, err instanceof Error ? err.message : err)
    return false
  }
}
