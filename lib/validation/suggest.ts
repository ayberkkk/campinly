import { z } from "zod"

/**
 * Üye kamp önerisi ve yönetici kamp düzenleme için ORTAK alan doğrulayıcıları (saf; istemcide de güvenle import edilir).
 * Form değerleri metindir: üç durumlu alanlar "true" | "false" | "" (bilinmiyor), sayılar metin olarak gelir.
 */

/** Türkiye'nin kaba sınırları (lib/geo/campsites.ts TURKEY_BOUNDS ile aynı; yanlış koordinat girişini yakalar). */
export const SUGGEST_BOUNDS = { west: 25.5, south: 35.7, east: 45.0, north: 42.3 } as const

export const NAME_MIN = 3
export const NAME_MAX = 120
export const DESCRIPTION_MAX = 2000
export const NOTE_MAX = 500
export const FEE_NOTE_MAX = 200
export const HOURS_MAX = 200
export const ADDRESS_MAX = 200
export const CAPACITY_MAX = 100_000

export const KINDS = ["CAMP_SITE", "CARAVAN_SITE"] as const
export const FEES = ["FREE", "PAID", "UNKNOWN"] as const

export const triState = z
  .enum(["true", "false", "unknown", ""], { error: "Geçersiz seçim." })
  .transform((v): boolean | null => (v === "true" ? true : v === "false" ? false : null))

/** Boş metin → null. */
const optText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} en çok ${max} karakter olabilir.`)
    .transform((v) => v || null)

const decimal = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} gerekli.` })
    .trim()
    .min(1, `${label} gerekli.`)
    .transform((v) => Number(v.replace(",", ".")))
    .pipe(z.number({ error: `${label} sayı olmalı.` }).min(min, `${label} ${min} ile ${max} arasında olmalı.`).max(max, `${label} ${min} ile ${max} arasında olmalı.`))

export const latField = decimal("Enlem", SUGGEST_BOUNDS.south, SUGGEST_BOUNDS.north)
export const lngField = decimal("Boylam", SUGGEST_BOUNDS.west, SUGGEST_BOUNDS.east)

export const websiteField = z
  .string()
  .trim()
  .max(300, "Web adresi en çok 300 karakter olabilir.")
  .transform((v, ctx) => {
    if (!v) return null
    const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`
    try {
      const u = new URL(withScheme)
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error()
      if (!u.hostname.includes(".")) throw new Error()
      return u.toString()
    } catch {
      ctx.addIssue({ code: "custom", message: "Geçerli bir web adresi gir (https://…)." })
      return z.NEVER
    }
  })

export const phoneField = z
  .string()
  .trim()
  .max(40, "Telefon en çok 40 karakter olabilir.")
  .transform((v, ctx) => {
    if (!v) return null
    if (!/^[+0-9\s()\-./]{5,40}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "Geçerli bir telefon numarası gir." })
      return z.NEVER
    }
    return v
  })

export const capacityField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null
    const n = Number(v)
    if (!Number.isInteger(n) || n < 1 || n > CAPACITY_MAX) {
      ctx.addIssue({ code: "custom", message: `Kapasite 1 ile ${CAPACITY_MAX} arasında bir tam sayı olmalı.` })
      return z.NEVER
    }
    return n
  })

export const nameField = z.string({ error: "Ad gerekli." }).trim().min(NAME_MIN, `Ad en az ${NAME_MIN} karakter olmalı.`).max(NAME_MAX, `Ad en çok ${NAME_MAX} karakter olabilir.`)
export const descriptionField = optText(DESCRIPTION_MAX, "Açıklama")

/** Üye önerisi: tüm alanlar form metni; boş = bilinmiyor / yok. */
export const suggestSchema = z.object({
  name: nameField,
  kind: z.enum(KINDS, { error: "Türü seç." }),
  lat: latField,
  lng: lngField,
  hasWater: triState,
  hasElectricity: triState,
  hasShower: triState,
  hasToilet: triState,
  petsAllowed: triState,
  tentsAllowed: triState,
  caravansAllowed: triState,
  nearSea: triState,
  forested: triState,
  fee: z.enum(FEES, { error: "Ücret bilgisini seç." }),
  feeNote: optText(FEE_NOTE_MAX, "Ücret notu"),
  description: descriptionField,
  website: websiteField,
  phone: phoneField,
  note: optText(NOTE_MAX, "Not"),
})
export type SuggestInput = z.infer<typeof suggestSchema>

/** Form alanı adları (fr formu ve action ortak kullanır). */
export const SUGGEST_FIELDS = [
  "name", "kind", "lat", "lng", "hasWater", "hasElectricity", "hasShower", "hasToilet", "petsAllowed", "tentsAllowed", "caravansAllowed",
  "nearSea", "forested", "fee", "feeNote", "description", "website", "phone", "note",
] as const

/** Yakındaki kamp sorgusu (yarıçap sabit 300 m). */
export const NEARBY_RADIUS_M = 300
export const NEARBY_LIMIT = 5
export const nearbyQuerySchema = z.object({ lat: latField, lng: lngField })
