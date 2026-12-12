import { z } from "zod"

export const DISPLAY_NAME_MIN = 2
export const DISPLAY_NAME_MAX = 40
export const BIO_MAX = 300

export const EQUIPMENT_VALUES = ["TENT", "CARAVAN", "MOTORHOME", "ROOFTOP_TENT", "CAR"] as const
export type EquipmentValue = (typeof EQUIPMENT_VALUES)[number]

export const EQUIPMENT_LABEL: Record<EquipmentValue, string> = {
  TENT: "Çadır",
  CARAVAN: "Karavan",
  MOTORHOME: "Motokaravan",
  ROOFTOP_TENT: "Çatı çadırı",
  CAR: "Araçta konaklama",
}

// Denetim/yön karakterleri, sıfır genişlikli ve diğer görünmez karakterler (ad ve bio'da istenmez; satır sonu bio'da serbest)
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u

const RESERVED_NAMES = ["campinly", "yönetici", "yonetici", "admin", "moderatör", "moderator", "destek", "silinmiş üye"]
const fold = (v: string) =>
  v
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
const RESERVED_FOLDED = RESERVED_NAMES.map(fold)

/** Ad, ayrılmış bir adın kendisi ya da onu tam kelime olarak içeriyorsa (büyük/küçük harf ve Türkçe karakter duyarsız) true. */
export function isReservedDisplayName(name: string): boolean {
  const folded = fold(name)
  // Silinmiş üye işareti: "silinmis-x", "silinmis_x", "Silinmiş üye" (fold ayraçları boşluğa çevirir)
  if (folded === "silinmis" || folded.startsWith("silinmis ")) return true
  const padded = ` ${folded} `
  return RESERVED_FOLDED.some((r) => padded.includes(` ${r} `))
}

export const profileSchema = z.object({
  displayName: z
    .string({ error: "Görünen ad gerekli." })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(DISPLAY_NAME_MIN, `Görünen ad en az ${DISPLAY_NAME_MIN} karakter olmalı.`)
        .max(DISPLAY_NAME_MAX, `Görünen ad en çok ${DISPLAY_NAME_MAX} karakter olabilir.`)
        .refine((v) => !INVISIBLE.test(v), "Görünen ad geçersiz karakter içeriyor.")
        .refine((v) => !isReservedDisplayName(v), "Bu görünen ad kullanılamaz."),
    ),
  bio: z
    .string()
    .default("")
    // CRLF → LF; satır içi boşluklar korunur, baş/son boşluk atılır, 3+ boş satır ikiye iner
    .transform((v) => v.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
    .pipe(
      z
        .string()
        .max(BIO_MAX, `Hakkında metni en çok ${BIO_MAX} karakter olabilir.`)
        .refine((v) => !INVISIBLE.test(v.replace(/\n/g, "")), "Hakkında metni geçersiz karakter içeriyor."),
    ),
  equipment: z
    .array(z.enum(EQUIPMENT_VALUES, { error: "Geçersiz ekipman seçimi." }))
    .max(EQUIPMENT_VALUES.length)
    .transform((v) => [...new Set(v)]),
})
export type ProfileInput = z.infer<typeof profileSchema>

export const PREF_KEYS = ["notifyInAppTopicReply", "notifyEmailTopicReply", "notifyInAppReviewReply", "notifyEmailReviewReply"] as const
export type PrefKey = (typeof PREF_KEYS)[number]
export type NotificationPrefs = Record<PrefKey, boolean>

/** Onay kutuları: işaretliyse "on" gelir, işaretsizse alan hiç gelmez. */
export function parsePrefs(fd: Pick<FormData, "get">): NotificationPrefs {
  const out = {} as NotificationPrefs
  for (const k of PREF_KEYS) out[k] = fd.get(k) === "on"
  return out
}
