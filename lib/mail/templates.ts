import { SUPPORT_EMAIL } from "@/lib/contact"
import { LOGO_CID, LOGO_HEIGHT, LOGO_WIDTH } from "./logo"

/** Sade, tek sütunlu Türkçe e-posta şablonları (HTML + düz metin). */

export type MailContent = { subject: string; html: string; text: string }

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * Tek düzen: yeşil başlık alanı, beyaz gövde, hap düğme (renkler app/globals.css ile aynı, e-posta istemcileri için hex).
 * Tablo + satır içi stil: Gmail ve Outlook'ta aynı görünsün. Tek görsel, e-postaya gömülü logo (bkz. ./index.ts); gösterilmezse "Campinly" yazar.
 */
const C = { green: "#0f5530", ember: "#f2bf2c", mist: "#f2f6f3", ink: "#16211b", soft: "#56645c" }
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

function layout(opts: { preheader: string; title: string; paragraphs: string[]; code?: string; cta?: { label: string; url: string }; footer: string }): string {
  const { preheader, title, paragraphs, code, cta, footer } = opts
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:17px;line-height:1.6;color:${C.ink}">${p}</p>`).join("")
  const codeBox = code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td align="center" bgcolor="${C.mist}" style="background:${C.mist};border-radius:18px;padding:26px 8px 26px 18px;font-size:40px;line-height:1;font-weight:700;letter-spacing:10px;color:${C.green};white-space:nowrap">${esc(code)}</td></tr></table>`
    : ""
  const button = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td bgcolor="${C.ember}" style="border-radius:999px"><a href="${esc(cta.url)}" style="display:inline-block;padding:16px 32px;border-radius:999px;font-size:17px;font-weight:700;color:${C.ink};text-decoration:none">${esc(cta.label)}</a></td></tr></table>
<p style="margin:0;font-size:14px;line-height:1.5;color:${C.soft}">Düğme çalışmazsa bu adresi tarayıcına yapıştır:<br><a href="${esc(cta.url)}" style="color:${C.green};word-break:break-all">${esc(cta.url)}</a></p>`
    : ""
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.mist};${FONT}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.mist}" style="background:${C.mist}"><tr><td align="center" style="padding:28px 12px;${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td bgcolor="${C.green}" style="background:${C.green};border-radius:24px 24px 0 0;padding:30px 32px 34px">
<img src="cid:${LOGO_CID}" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" alt="Campinly" style="display:block;margin:0 0 30px;border:0;font-size:21px;font-weight:700;color:#ffffff">
<h1 style="margin:0;font-size:30px;line-height:1.15;font-weight:700;letter-spacing:-0.02em;color:#ffffff">${esc(title)}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:0 0 24px 24px;padding:30px 32px 32px">
${body}${codeBox}${button}
</td></tr>
<tr><td style="padding:22px 32px 0">
<p style="margin:0;font-size:13px;line-height:1.55;color:${C.soft}">${footer}</p>
</td></tr></table></td></tr></table></body></html>`
}

export function verifyEmailMail(p: { username: string; code: string }): MailContent {
  const subject = `${p.code} Campinly doğrulama kodun`
  const html = layout({
    preheader: "Kodu 5 dakika içinde gir, hesabın açılsın.",
    title: "E-postanı doğrula",
    paragraphs: [`Merhaba ${esc(p.username)},`, "Campinly'e hoş geldin! Hesabını açmak için bu kodu doğrulama sayfasına yaz. Kod 5 dakika geçerlidir."],
    code: p.code,
    footer: "Bu hesabı sen oluşturmadıysan bu e-postayı yok say. Kodu kimseyle paylaşma; Campinly ekibi senden kod istemez.",
  })
  const text = `Merhaba ${p.username},

Campinly'e hoş geldin! Doğrulama kodun (5 dakika geçerli):

${p.code}

Bu hesabı sen oluşturmadıysan bu e-postayı yok say. Kodu kimseyle paylaşma.

Campinly`
  return { subject, html, text }
}

export function resetPasswordMail(p: { username: string; url: string }): MailContent {
  const subject = "Campinly şifre sıfırlama"
  const html = layout({
    preheader: "Şifreni sıfırlamak için bağlantıya tıkla.",
    title: "Şifreni sıfırla",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Hesabın için bir şifre sıfırlama isteği aldık. Yeni şifre belirlemek için aşağıdaki düğmeyi kullan. Bağlantı 1 saat geçerlidir ve yalnızca bir kez kullanılabilir.",
    ],
    cta: { label: "Şifremi sıfırla", url: p.url },
    footer: "Bu isteği sen yapmadıysan bu e-postayı yok say; şifren değişmez.",
  })
  const text = `Merhaba ${p.username},

Hesabın için şifre sıfırlama isteği aldık. Yeni şifre belirlemek için (1 saat geçerli, tek kullanımlık):

${p.url}

Bu isteği sen yapmadıysan bu e-postayı yok say; şifren değişmez.

Campinly`
  return { subject, html, text }
}

/** Zaten kayıtlı e-posta ile yeniden kayıt denemesinde (hesap varlığı ekranda sızdırılmaz). */
export function alreadyRegisteredMail(p: { username: string; loginUrl: string; resetUrl: string }): MailContent {
  const subject = "Campinly: bu e-posta ile zaten bir hesap var"
  const html = layout({
    preheader: "Bu e-posta adresiyle kayıtlı bir hesabın var.",
    title: "Zaten bir hesabın var",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Bu e-posta adresiyle Campinly'de yeniden kayıt olunmaya çalışıldı, ancak adresle zaten bir hesap var. Giriş yapabilir veya şifreni unuttuysan sıfırlayabilirsin.",
    ],
    cta: { label: "Giriş yap", url: p.loginUrl },
    footer: `Şifreni unuttuysan: <a href="${esc(p.resetUrl)}" style="color:${C.green}">şifremi sıfırla</a>. Bu işlemi sen yapmadıysan hiçbir şey yapman gerekmez.`,
  })
  const text = `Merhaba ${p.username},

Bu e-posta adresiyle Campinly'de yeniden kayıt olunmaya çalışıldı, ancak adresle zaten bir hesap var.

Giriş: ${p.loginUrl}
Şifremi unuttum: ${p.resetUrl}

Bu işlemi sen yapmadıysan hiçbir şey yapman gerekmez.

Campinly`
  return { subject, html, text }
}

export type NotificationMailKind = "TOPIC_REPLY" | "QUOTE" | "REVIEW_REPLY"

/** Bildirim e-postası: kim, nerede, kısa düz metin alıntı, bağlantı, tercih bağlantısı. `url`/`prefsUrl` mutlak olmalı. */
export function notificationMail(p: { kind: NotificationMailKind; actor: string; subject: string; excerpt: string; url: string; prefsUrl: string }): MailContent {
  const headline =
    p.kind === "TOPIC_REPLY"
      ? `${p.actor}, takip ettiğin “${p.subject}” konusuna yanıt yazdı`
      : p.kind === "QUOTE"
        ? `${p.actor} iletini “${p.subject}” konusunda alıntıladı`
        : `${p.actor}, “${p.subject}” yorumuna yanıt yazdı`
  const subject = `Campinly: ${headline}`.replace(/\s+/g, " ").slice(0, 200)
  const html = layout({
    preheader: p.excerpt || headline,
    title: headline,
    paragraphs: p.excerpt ? [`<em style="color:${C.soft}">“${esc(p.excerpt)}”</em>`] : [],
    cta: { label: p.kind === "REVIEW_REPLY" ? "Yanıtı gör" : "İletiyi gör", url: p.url },
    footer: `Bu e-postayı bildirim tercihlerin nedeniyle aldın. <a href="${esc(p.prefsUrl)}" style="color:${C.green}">Bildirim tercihlerini değiştir</a>`,
  })
  const text = `${headline}

${p.excerpt ? `“${p.excerpt}”\n\n` : ""}${p.url}

Bildirim tercihlerini değiştir: ${p.prefsUrl}

Campinly`
  return { subject, html, text }
}

/** Şifre değişince bilgilendirme (hesap güvenliği; kullanıcı tercihine bağlı değil). `resetUrl` mutlak olmalı. */
export function passwordChangedMail(p: { username: string; resetUrl: string }): MailContent {
  const subject = "Campinly şifren değişti"
  const html = layout({
    preheader: "Hesabının şifresi az önce değiştirildi.",
    title: "Şifren değişti",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Campinly hesabının şifresi az önce değiştirildi. Diğer cihazlardaki oturumların en geç birkaç dakika içinde kapanır.",
      "Bunu sen yaptıysan başka bir şey yapman gerekmez. Sen yapmadıysan hemen şifreni sıfırla.",
    ],
    cta: { label: "Şifremi sıfırla", url: p.resetUrl },
    footer: "Bu e-posta hesap güvenliğin için gönderildi; kapatılamaz.",
  })
  const text = `Merhaba ${p.username},

Campinly hesabının şifresi az önce değiştirildi. Diğer cihazlardaki oturumların en geç birkaç dakika içinde kapanır.

Bunu sen yaptıysan başka bir şey yapman gerekmez. Sen yapmadıysan hemen şifreni sıfırla:

${p.resetUrl}

Campinly`
  return { subject, html, text }
}

/** Yalnızca Google ile giren üye için "şifre belirle" bağlantısı (e-posta sahipliği kanıtı; jeton 1 saat geçerli). */
export function setPasswordMail(p: { username: string; url: string }): MailContent {
  const subject = "Campinly şifre belirle"
  const html = layout({
    preheader: "Hesabına e-posta ile giriş için şifre belirle.",
    title: "Şifre belirle",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Hesabına Google'ın yanında e-posta ve şifreyle de girebilmek için aşağıdaki düğmeyle şifre belirleyebilirsin. Bağlantı 1 saat geçerlidir ve yalnızca bir kez kullanılabilir.",
    ],
    cta: { label: "Şifre belirle", url: p.url },
    footer: "Bu isteği sen yapmadıysan bu e-postayı yok say; hesabında bir şey değişmez.",
  })
  const text = `Merhaba ${p.username},

Hesabına Google'ın yanında e-posta ve şifreyle de girebilmek için şifre belirleyebilirsin (1 saat geçerli, tek kullanımlık):

${p.url}

Bu isteği sen yapmadıysan bu e-postayı yok say.

Campinly`
  return { subject, html, text }
}

/** Hesap silindikten sonra eski adrese tek seferlik onay (başka e-posta gönderilmez). */
export function accountDeletedMail(p: { username: string; contentDeleted: boolean }): MailContent {
  const subject = "Campinly hesabın silindi"
  const content = p.contentDeleted
    ? "Yorumların ve forum iletilerin de kaldırıldı."
    : "Yorumların ve forum iletilerin “Silinmiş üye” adıyla yayında kalmaya devam ediyor."
  const html = layout({
    preheader: "Hesabın ve kişisel verilerin silindi.",
    title: "Hesabın silindi",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      `Campinly hesabın ve kişisel verilerin (e-posta, şifre, profil bilgileri, fotoğraflar, favoriler) silindi. ${esc(content)}`,
      "Bu e-posta adresine bir daha ileti göndermeyeceğiz.",
    ],
    footer: `Bu işlemi sen yapmadıysan <a href="mailto:${SUPPORT_EMAIL}" style="color:${C.green}">${SUPPORT_EMAIL}</a> adresine yaz.`,
  })
  const text = `Merhaba ${p.username},

Campinly hesabın ve kişisel verilerin (e-posta, şifre, profil bilgileri, fotoğraflar, favoriler) silindi. ${content}

Bu e-posta adresine bir daha ileti göndermeyeceğiz.

Bu işlemi sen yapmadıysan ${SUPPORT_EMAIL} adresine yaz.

Campinly`
  return { subject, html, text }
}

/** Moderatör uyarısı (hizmet iletisi; bildirim tercihinden bağımsız). `message` moderatörün yazdığı düz metin. */
export function modWarningMail(p: { username: string; message: string; guidelinesUrl: string }): MailContent {
  const subject = "Campinly: hesabın için bir uyarı aldın"
  const html = layout({
    preheader: "Bir moderatör hesabın için uyarı gönderdi.",
    title: "Bir uyarı aldın",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Campinly moderatörleri hesabınla ilgili şu uyarıyı gönderdi:",
      `<em style="color:${C.soft};white-space:pre-line">“${esc(p.message)}”</em>`,
      "Topluluğumuzu herkes için güvenli ve yararlı tutmak istiyoruz. Tekrarlanan ihlallerde hesabın askıya alınabilir.",
    ],
    cta: { label: "Topluluk kuralları", url: p.guidelinesUrl },
    footer: "Bu e-posta hesabının güvenliği ve topluluk düzeni için gönderildi; kapatılamaz.",
  })
  const text = `Merhaba ${p.username},

Campinly moderatörleri hesabınla ilgili şu uyarıyı gönderdi:

“${p.message}”

Topluluğumuzu herkes için güvenli ve yararlı tutmak istiyoruz. Tekrarlanan ihlallerde hesabın askıya alınabilir.

Topluluk kuralları: ${p.guidelinesUrl}

Campinly`
  return { subject, html, text }
}

/** Hesap askıya alındığında: süre (`until` null = süresiz) ve moderatörün gerekçesi. */
export function accountSuspendedMail(p: { username: string; until: Date | null; reason: string }): MailContent {
  const subject = "Campinly hesabın askıya alındı"
  const when = p.until
    ? `Askı ${p.until.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" })} tarihine kadar sürecek.`
    : "Askı süresizdir."
  const html = layout({
    preheader: "Hesabın askıya alındı.",
    title: "Hesabın askıya alındı",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      `Campinly hesabın askıya alındı. ${esc(when)}`,
      `<em style="color:${C.soft};white-space:pre-line">Gerekçe: ${esc(p.reason)}</em>`,
      "Askı süresince siteyi okuyabilir ve hesap ayarlarına girebilirsin; yorum, forum iletisi ve fotoğraf ekleyemezsin.",
    ],
    footer: "Bu karara itirazın varsa bu e-postayı yanıtlayarak bize ulaşabilirsin.",
  })
  const text = `Merhaba ${p.username},

Campinly hesabın askıya alındı. ${when}

Gerekçe: ${p.reason}

Askı süresince siteyi okuyabilir ve hesap ayarlarına girebilirsin; yorum, forum iletisi ve fotoğraf ekleyemezsin.

Bu karara itirazın varsa bu e-postayı yanıtlayarak bize ulaşabilirsin.

Campinly`
  return { subject, html, text }
}
