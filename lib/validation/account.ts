import { z } from "zod"
import { passwordSchema } from "@/lib/validation/auth"

/** Avatar yükleme sınırı (istemci ve sunucu ortak). */
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024
export const AVATAR_MAX_MB = 5
export const AVATAR_SIZE = 256
export const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp"

/** Hesap silindikten sonra gidilecek yol (ana sayfada "Hesabın silindi" bildirimi için). */
export const ACCOUNT_DELETED_PATH = "/?hesap-silindi=1"

export const CONTENT_MODES = ["anonymize", "delete"] as const
export type ContentMode = (typeof CONTENT_MODES)[number]

export const CONTENT_MODE_LABEL: Record<ContentMode, { title: string; description: string }> = {
  anonymize: {
    title: "İçeriğim kalsın, adım “Silinmiş üye” olsun",
    description: "Yorumların ve forum iletilerin yayında kalır, yazar olarak “Silinmiş üye” görünür. Puan ortalamaları değişmez.",
  },
  delete: {
    title: "İçeriklerimi de sil",
    description: "Yorumların ve forum iletilerin kaldırılır; kamp puan ortalamaları yeniden hesaplanır. Başkalarının yanıt verdiği ilk ileti “Bu ileti kaldırıldı” olarak kalır.",
  },
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string({ error: "Mevcut şifre gerekli." }).min(1, "Mevcut şifre gerekli.").max(128, "Şifre en fazla 128 karakter olabilir."),
    password: passwordSchema,
    passwordConfirm: z.string({ error: "Şifre tekrarı gerekli." }).min(1, "Şifre tekrarı gerekli."),
  })
  .refine((v) => v.password === v.passwordConfirm, { path: ["passwordConfirm"], error: "Şifreler eşleşmiyor." })
  .refine((v) => v.password !== v.currentPassword, { path: ["password"], error: "Yeni şifre mevcut şifrenden farklı olmalı." })

export const deleteAccountSchema = z.object({
  confirmUsername: z.string({ error: "Kullanıcı adını yaz." }).trim().min(1, "Onay için kullanıcı adını yaz.").max(64),
  /** Şifresi olmayan (yalnızca Google) üyeler için boş olabilir; varlığı action'da zorunlu kılınır. */
  password: z.string().max(128, "Şifre en fazla 128 karakter olabilir.").optional(),
  contentMode: z.enum(CONTENT_MODES, { error: "İçerikleri ne yapacağımızı seç." }),
})

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>

/** Kullanıcı adı karşılaştırması: büyük/küçük harf ve baştaki "@" yok sayılır. */
export function usernameMatches(typed: string, actual: string): boolean {
  return typed.trim().replace(/^@/, "").toLowerCase() === actual.toLowerCase()
}
