import nodemailer, { type Transporter } from "nodemailer"
import { getEnv } from "@/lib/env"
import type { MailContent } from "./templates"

export * from "./templates"

const globalForMail = globalThis as unknown as { mailer?: Transporter }

function getTransport(): Transporter {
  if (!globalForMail.mailer) {
    globalForMail.mailer = nodemailer.createTransport(getEnv().SMTP_URL)
  }
  return globalForMail.mailer
}

/** E-posta gönderir; hata fırlatır (çağıran yakalamaktan sorumlu). */
export async function sendMail(to: string, content: MailContent): Promise<void> {
  await getTransport().sendMail({
    from: getEnv().MAIL_FROM,
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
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
