import { z } from "zod"

export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "moderator", "mod", "campinly", "destek", "support", "root", "system",
  "sistem", "forum", "hesap", "giris", "kayit", "api", "yonetim", "silinmis_uye", "silinmis-uye", "anonim", "null", "undefined",
])

/** Ayrılmış adlar ve "silinmis-" öneki (silinmiş üyeler için üretilen kullanıcı adları; ayrıca "silinmis_" biçimi). */
export const isReservedUsername = (v: string) => RESERVED_USERNAMES.has(v) || v.startsWith("silinmis-") || v.startsWith("silinmis_")

export const emailSchema = z
  .string({ error: "E-posta adresi gerekli." })
  .trim()
  .toLowerCase()
  .min(1, "E-posta adresi gerekli.")
  .max(254, "E-posta adresi çok uzun.")
  .pipe(z.email({ error: "Geçerli bir e-posta adresi girin." }))

export const usernameSchema = z
  .string({ error: "Kullanıcı adı gerekli." })
  .trim()
  .toLowerCase()
  .min(3, "Kullanıcı adı en az 3 karakter olmalı.")
  .max(20, "Kullanıcı adı en fazla 20 karakter olabilir.")
  .regex(/^[a-z0-9_]+$/, "Kullanıcı adı yalnızca küçük harf (a-z), rakam ve alt çizgi içerebilir.")
  .refine((v) => !isReservedUsername(v), "Bu kullanıcı adı kullanılamaz.")

export const passwordSchema = z
  .string({ error: "Şifre gerekli." })
  .min(10, "Şifre en az 10 karakter olmalı.")
  .max(128, "Şifre en fazla 128 karakter olabilir.")

const checked = (msg: string) =>
  z
    .string()
    .optional()
    .refine((v) => v === "on", msg)

export const registerSchema = z
  .object({
    email: emailSchema,
    username: usernameSchema,
    password: passwordSchema,
    passwordConfirm: z.string({ error: "Şifre tekrarı gerekli." }).min(1, "Şifre tekrarı gerekli."),
    kvkkAccepted: checked("Devam etmek için aydınlatma metnini okuduğunu onaylamalısın."),
    abroadConsent: checked("Devam etmek için yurt dışına aktarım açık rızasını vermelisin."),
    marketingConsent: z.string().optional(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    error: "Şifreler eşleşmiyor.",
  })

export const consentSchema = z.object({
  kvkkAccepted: checked("Devam etmek için aydınlatma metnini okuduğunu onaylamalısın."),
  abroadConsent: checked("Devam etmek için yurt dışına aktarım açık rızasını vermelisin."),
  marketingConsent: z.string().optional(),
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: "Şifre gerekli." }).min(1, "Şifre gerekli.").max(128, "Şifre en fazla 128 karakter olabilir."),
  callbackUrl: z.string().optional(),
})

export const emailOnlySchema = z.object({ email: emailSchema })

/** "123 456" gibi yapıştırılan kod da kabul edilir. */
export const verifyCodeSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .pipe(z.string().length(6, "E-postandaki 6 haneli kodu gir."))

export const tokenSchema = z.object({
  token: z
    .string({ error: "Bağlantı geçersiz." })
    .trim()
    .min(20, "Bağlantı geçersiz veya eksik.")
    .max(200, "Bağlantı geçersiz veya eksik."),
})

export const resetPasswordSchema = z
  .object({
    token: tokenSchema.shape.token,
    password: passwordSchema,
    passwordConfirm: z.string({ error: "Şifre tekrarı gerekli." }).min(1, "Şifre tekrarı gerekli."),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    error: "Şifreler eşleşmiyor.",
  })
