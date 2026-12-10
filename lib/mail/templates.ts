/** Sade, tek sütunlu Türkçe e-posta şablonları (HTML + düz metin). */

export type MailContent = { subject: string; html: string; text: string }

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function layout(opts: { preheader: string; title: string; paragraphs: string[]; cta?: { label: string; url: string }; footer: string }): string {
  const { preheader, title, paragraphs, cta, footer } = opts
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#27342b">${p}</p>`).join("")
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="display:inline-block;background:#2f6b3f;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px">${esc(cta.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5b6b60">Düğme çalışmazsa bu adresi tarayıcına yapıştır:<br><a href="${esc(cta.url)}" style="color:#2f6b3f;word-break:break-all">${esc(cta.url)}</a></p>`
    : ""
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td>
<p style="margin:0 0 24px;font-size:20px;font-weight:700;color:#2f6b3f">Campinly</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#1b251f">${esc(title)}</h1>
${body}${button}
<hr style="border:none;border-top:1px solid #e5e0d4;margin:24px 0">
<p style="margin:0;font-size:12px;line-height:1.5;color:#7a857d">${footer}</p>
</td></tr></table></td></tr></table></body></html>`
}

export function verifyEmailMail(p: { username: string; url: string }): MailContent {
  const subject = "Campinly e-posta adresini doğrula"
  const html = layout({
    preheader: "Hesabını etkinleştirmek için e-postanı doğrula.",
    title: "E-postanı doğrula",
    paragraphs: [
      `Merhaba ${esc(p.username)},`,
      "Campinly'e hoş geldin! Hesabını etkinleştirmek için e-posta adresini doğrulaman gerekiyor. Bağlantı 24 saat geçerlidir.",
    ],
    cta: { label: "E-postamı doğrula", url: p.url },
    footer: "Bu hesabı sen oluşturmadıysan bu e-postayı yok sayabilirsin; hesap doğrulanmazsa etkinleşmez.",
  })
  const text = `Merhaba ${p.username},

Campinly'e hoş geldin! Hesabını etkinleştirmek için e-posta adresini doğrula (bağlantı 24 saat geçerli):

${p.url}

Bu hesabı sen oluşturmadıysan bu e-postayı yok sayabilirsin.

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
    footer: `Şifreni unuttuysan: <a href="${esc(p.resetUrl)}" style="color:#2f6b3f">şifremi sıfırla</a>. Bu işlemi sen yapmadıysan hiçbir şey yapman gerekmez.`,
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
    paragraphs: p.excerpt ? [`<em style="color:#3b4a40">“${esc(p.excerpt)}”</em>`] : [],
    cta: { label: p.kind === "REVIEW_REPLY" ? "Yanıtı gör" : "İletiyi gör", url: p.url },
    footer: `Bu e-postayı bildirim tercihlerin nedeniyle aldın. <a href="${esc(p.prefsUrl)}" style="color:#2f6b3f">Bildirim tercihlerini değiştir</a>`,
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
    footer: "Bu işlemi sen yapmadıysan lütfen bizimle iletişime geç.",
  })
  const text = `Merhaba ${p.username},

Campinly hesabın ve kişisel verilerin (e-posta, şifre, profil bilgileri, fotoğraflar, favoriler) silindi. ${content}

Bu e-posta adresine bir daha ileti göndermeyeceğiz.

Bu işlemi sen yapmadıysan lütfen bizimle iletişime geç.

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
      `<em style="color:#3b4a40;white-space:pre-line">“${esc(p.message)}”</em>`,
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
      `<em style="color:#3b4a40;white-space:pre-line">Gerekçe: ${esc(p.reason)}</em>`,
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
