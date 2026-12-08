/**
 * /giris?error=<kod> ile gelebilecek TÜM hata kodları (metin yok; arayüz kendi metnini eşler).
 *  - CredentialsSignin: e-posta/şifre girişi başarısız (ayrıntı `code` parametresinde:
 *    invalid_credentials | unverified | suspended | rate_limited)
 *  - google_email_unverified: Google e-postayı doğrulanmış bildirmedi
 *  - account_unavailable: hesap silinmiş
 *  - suspended: hesap askıda (Google girişi)
 *  - email_unverified: (şu an yayılmıyor; geriye dönük uyumluluk için birlikte tutulur)
 *  - google_disabled: Google girişi yapılandırılmamış
 *  - Configuration | AccessDenied | OAuthAccountNotLinked | Verification: Auth.js'in kendi kodları
 */
export const AUTH_ERROR_CODES = [
  "CredentialsSignin",
  "google_email_unverified",
  "account_unavailable",
  "suspended",
  "email_unverified",
  "google_disabled",
  "Configuration",
  "AccessDenied",
  "OAuthAccountNotLinked",
  "Verification",
] as const

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number]

/** CredentialsSignin ile birlikte `code` parametresinde gelen alt kodlar. */
export const CREDENTIALS_ERROR_CODES = ["invalid_credentials", "unverified", "suspended", "rate_limited"] as const
export type CredentialsErrorCode = (typeof CREDENTIALS_ERROR_CODES)[number]
