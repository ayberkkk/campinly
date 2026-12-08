import { z } from "zod"
import { safeHttpUrl } from "@/lib/url"

/**
 * data/official-sites.json kaydı (resmî/kurumsal kaynaklı kamp alanları).
 * JSON Schema karşılığı: data/official-sites.schema.json (editör desteği için; doğrulayıcı Zod'dur).
 */
const tri = z.boolean().nullable().optional()

export const officialPhotoSchema = z.object({
  file: z.string().regex(/^data\/official-photos\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i, "file: data/official-photos/<ad>.jpg|png|webp biçiminde yerel dosya olmalı"),
  credit: z.string().trim().min(2).max(300),
  license: z.string().trim().min(2).max(200),
})

export const officialSiteSchema = z.object({
  /** Kalıcı, benzersiz kaynak kimliği (ör. "kkb:antalya-xyz"). Upsert anahtarı = Campsite.officialRef. */
  ref: z.string().trim().regex(/^[a-z0-9][a-z0-9:._-]{2,79}$/, "ref: küçük harf/rakam ve : . _ - kullanın (3-80 karakter)"),
  name: z.string().trim().min(2).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  kind: z.enum(["CAMP_SITE", "CARAVAN_SITE"]).default("CAMP_SITE"),
  description: z.string().trim().max(2000).nullish(),
  address: z.string().trim().max(300).nullish(),
  website: z.string().trim().max(500).refine((v) => safeHttpUrl(v) !== null, "website: yalnızca http/https (kullanıcı adı/parola içermeyen) adres").nullish(),
  phone: z.string().trim().max(40).nullish(),
  openingHours: z.string().trim().max(300).nullish(),
  capacity: z.number().int().positive().max(1_000_000).nullish(),
  fee: z.enum(["FREE", "PAID", "UNKNOWN"]).default("UNKNOWN"),
  feeNote: z.string().trim().max(200).nullish(),
  hasWater: tri,
  hasElectricity: tri,
  hasShower: tri,
  hasToilet: tri,
  petsAllowed: tri,
  tentsAllowed: tri,
  caravansAllowed: tri,
  nearSea: tri,
  forested: tri,
  /**
   * Yerel fotoğraf dosyaları (uzak URL YOK): `data/official-photos/<ad>.jpg|png|webp`. Atıf ve lisans zorunlu.
   * Sıradaki ilk fotoğraf kapak olur. Dosyalar lib/images.ts hattından geçer (EXIF/GPS silinir, WebP 320/800/1600).
   */
  photos: z.array(officialPhotoSchema).max(12).optional(),
  /** Verinin kaynağı (belge/URL); yalnızca belge amaçlı, saklanmaz. */
  sourceNote: z.string().max(500).optional(),
})

export const officialSitesFileSchema = z.array(officialSiteSchema).superRefine((arr, ctx) => {
  const seen = new Set<string>()
  arr.forEach((r, i) => {
    if (seen.has(r.ref)) ctx.addIssue({ code: "custom", path: [i, "ref"], message: `Yinelenen ref: ${r.ref}` })
    seen.add(r.ref)
  })
})

export type OfficialSite = z.infer<typeof officialSiteSchema>
