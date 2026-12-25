import { z } from "zod"

export const STAY_TYPES = ["TENT", "CARAVAN", "ROOFTOP", "CAR", "OTHER"] as const
export type StayTypeValue = (typeof STAY_TYPES)[number]

export const STAY_TYPE_LABEL: Record<StayTypeValue, string> = {
  TENT: "Çadırla",
  CARAVAN: "Karavanla",
  ROOFTOP: "Çatı çadırıyla",
  CAR: "Araçta",
  OTHER: "Başka şekilde",
}

export const SUB_RATINGS = [
  { key: "cleanliness", label: "Temizlik" },
  { key: "quiet", label: "Sessizlik" },
  { key: "safety", label: "Güvenlik" },
  { key: "scenery", label: "Manzara" },
  { key: "access", label: "Ulaşım" },
] as const
export type SubRatingKey = (typeof SUB_RATINGS)[number]["key"]

export const BODY_MIN = 20
export const BODY_MAX = 2000
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|info|biz|co|io|tr|xyz|ru)\b)/i

/** "2026-07" → ayın 1'i (UTC). Gelecek ay ve 10 yıldan eski reddedilir. */
export function parseVisitMonth(raw: string, now = new Date()): Date | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(raw.trim())
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1))
  const thisMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  if (d.getTime() > thisMonth) return null
  if (d.getUTCFullYear() < now.getUTCFullYear() - 10) return null
  return d
}

const star = (msg: string) =>
  z.coerce.number({ error: msg }).int(msg).min(1, msg).max(5, msg)

/** Boş dize → undefined; dolu ise 1-5 */
const optionalStar = z.preprocess((v) => (v === "" || v === undefined || v === null ? undefined : v), star("Puan 1 ile 5 arasında olmalı.").optional())

export const reviewSchema = z.object({
  overall: star("Genel puanı seç."),
  cleanliness: optionalStar,
  quiet: optionalStar,
  safety: optionalStar,
  scenery: optionalStar,
  access: optionalStar,
  body: z
    .string()
    .transform((s) => s.replace(/\r\n/g, "\n").trim())
    // Boş metin = yalnızca puan; yazıldıysa en az BODY_MIN karakter.
    .pipe(
      z
        .string()
        .refine((s) => s === "" || s.length >= BODY_MIN, `Yorumun en az ${BODY_MIN} karakter olmalı (ya da boş bırak).`)
        .max(BODY_MAX, `Yorumun en çok ${BODY_MAX} karakter olabilir.`)
    ),
  visitedOn: z.string().refine((s) => parseVisitMonth(s) !== null, "Geçerli bir ziyaret ayı seç (gelecek bir ay olamaz)."),
  stayType: z.enum(STAY_TYPES, { error: "Nasıl kaldığını seç." }),
})

export type ReviewInput = z.infer<typeof reviewSchema>

/** Yeni üyelerde yorum içinde bağlantı yasağı (docs/PLAN.md §4). */
export function containsLink(text: string): boolean {
  return LINK_RE.test(text)
}
