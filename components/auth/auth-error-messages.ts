import type { AuthErrorCode } from "@/lib/auth/error-codes"
import { SUPPORT_EMAIL } from "@/lib/contact"

export type AuthErrorMessage = {
  text: string
  action?: { href: string; label: string }
}

const GENERIC: AuthErrorMessage = { text: "Giriş yapılamadı. Tekrar dene." }

/** /giris?error=<kod> → Türkçe metin. Bilinmeyen kodlar genel mesaja düşer. */
const MESSAGES = {
  CredentialsSignin: { text: "E-posta veya şifre hatalı." },
  google_email_unverified: {
    text: "Google hesabındaki e-posta adresi doğrulanmamış. Doğrulanmış bir Google hesabıyla dene ya da e-postanla giriş yap.",
  },
  account_unavailable: { text: "Bu hesap şu anda kullanılamıyor." },
  suspended: { text: `Hesabın askıya alındı. Giriş yapamazsın. Bir hata olduğunu düşünüyorsan ${SUPPORT_EMAIL} adresine yaz.` },
  email_unverified: {
    text: "E-postanı henüz doğrulamadın.",
    action: { href: "/dogrulama-bekleniyor", label: "Doğrulama kodunu gir" },
  },
  google_disabled: { text: "Google ile giriş şu anda kapalı. E-postanla giriş yap." },
  Configuration: { text: "Giriş sırasında bir sorun oluştu. Biraz sonra tekrar dene." },
  AccessDenied: { text: "Giriş izni verilmedi. Tekrar dene ya da e-postanla giriş yap." },
  OAuthAccountNotLinked: {
    text: "Bu e-posta adresiyle başka bir yöntemle kayıt olmuşsun. Önce e-postanla giriş yap.",
  },
  Verification: { text: "Bağlantı geçersiz ya da süresi dolmuş. Tekrar dene." },
} satisfies Record<AuthErrorCode, AuthErrorMessage>

export function getAuthErrorMessage(code: string): AuthErrorMessage {
  return Object.hasOwn(MESSAGES, code) ? MESSAGES[code as AuthErrorCode] : GENERIC
}
