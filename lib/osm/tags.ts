/**
 * OSM etiketleri -> Campinly alanları (SAF fonksiyonlar; DB/ağ yok).
 * Üç durumlu olanaklar: true / false / null (OSM'de belirtilmemiş ya da anlaşılamadı).
 * nearSea / forested etikette yoktur; içe aktarmada PostGIS ile hesaplanır (scripts/import-osm.ts).
 */

import { safeHttpUrl } from "@/lib/url"

export type OsmTags = Record<string, string | undefined>

export type MappedCampsite = {
  name: string
  description: string | null
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  hasWater: boolean | null
  hasElectricity: boolean | null
  hasShower: boolean | null
  hasToilet: boolean | null
  petsAllowed: boolean | null
  tentsAllowed: boolean | null
  caravansAllowed: boolean | null
  fee: "FREE" | "PAID" | "UNKNOWN"
  feeNote: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  capacity: number | null
  address: string | null
}

/** İçe aktarmanın güncellediği (ve lockedFields ile kilitlenebilen) alan adları. */
export const MAPPED_FIELDS = [
  "name",
  "description",
  "kind",
  "hasWater",
  "hasElectricity",
  "hasShower",
  "hasToilet",
  "petsAllowed",
  "tentsAllowed",
  "caravansAllowed",
  "fee",
  "feeNote",
  "website",
  "phone",
  "openingHours",
  "capacity",
  "address",
] as const satisfies readonly (keyof MappedCampsite)[]

export const UNNAMED_CAMPSITE = "İsimsiz kamp alanı"

const clean = (v: string | undefined): string | undefined => {
  const t = v?.replace(/\s+/g, " ").trim()
  return t ? t : undefined
}
const lc = (v: string | undefined) => clean(v)?.toLowerCase()

const TRUE_VALUES = new Set(["yes", "true", "1", "designated", "permissive", "only"])
const FALSE_VALUES = new Set(["no", "false", "0", "none", "prohibited", "forbidden"])

/** yes/no benzeri değerleri üç durumluya çevirir; anlaşılmayan -> null. */
export function parseYesNo(value: string | undefined, extraTrue: readonly string[] = []): boolean | null {
  const v = lc(value)
  if (!v) return null
  if (TRUE_VALUES.has(v) || extraTrue.includes(v)) return true
  if (FALSE_VALUES.has(v)) return false
  return null
}

/** Birden çok etiketten birleşik karar: herhangi biri true -> true; yoksa herhangi biri false -> false; yoksa null. */
function anyOf(...values: (boolean | null)[]): boolean | null {
  if (values.includes(true)) return true
  if (values.includes(false)) return false
  return null
}

/** Elenmesi gereken kayıt mı? (PLAN §3: private/no, group_only, disused/abandoned) */
export function skipReason(tags: OsmTags): string | null {
  const access = lc(tags["access"])
  if (access === "private" || access === "no") return `access=${access}`
  if (lc(tags["group_only"]) === "yes") return "group_only=yes"
  for (const key of Object.keys(tags)) {
    if (key.startsWith("disused:") || key.startsWith("abandoned:")) return key
  }
  if (lc(tags["disused"]) === "yes") return "disused=yes"
  if (lc(tags["abandoned"]) === "yes") return "abandoned=yes"
  return null
}

function normalizeWebsite(raw: string | undefined): string | null {
  const v = clean(raw)
  if (!v || /\s/.test(v)) return null
  // Şemasız ("www.x.com") girdiye https ekle; şemalı ise olduğu gibi denetle (javascript:, ftp: vb. reddedilir).
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^(javascript|data|mailto|tel):/i.test(v) ? v : `https://${v}`
  const safe = safeHttpUrl(withScheme)
  return safe ? safe.slice(0, 500) : null
}

function normalizePhone(raw: string | undefined): string | null {
  const v = clean(raw)
  if (!v) return null
  // Çoklu numarada (";") ilkini al; rakam dışı gürültüyü (harf) reddet.
  const first = v.split(";")[0].trim()
  if (!/\d{5,}/.test(first.replace(/[\s().-]/g, "")) || /[a-z]{3,}/i.test(first)) return null
  return first.slice(0, 40)
}

function parseCapacity(raw: string | undefined): number | null {
  const v = clean(raw)
  if (!v || !/^\d{1,6}$/.test(v)) return null
  const n = Number(v)
  return n > 0 ? n : null
}

function buildAddress(t: OsmTags): string | null {
  const full = clean(t["addr:full"])
  if (full) return full.slice(0, 300)
  const street = [clean(t["addr:street"]), clean(t["addr:housenumber"])].filter(Boolean).join(" ")
  const parts = [street, clean(t["addr:suburb"]) ?? clean(t["addr:neighbourhood"]), clean(t["addr:district"]), clean(t["addr:city"]) ?? clean(t["addr:province"])].filter(Boolean)
  return parts.length ? parts.join(", ").slice(0, 300) : null
}

export function mapOsmTags(tags: OsmTags): MappedCampsite {
  const isCaravanSite = lc(tags["tourism"]) === "caravan_site"
  const kind = isCaravanSite ? "CARAVAN_SITE" : "CAMP_SITE"

  const name = clean(tags["name:tr"]) ?? clean(tags["name"]) ?? UNNAMED_CAMPSITE

  const hasWater = anyOf(parseYesNo(tags["drinking_water"]), parseYesNo(tags["water_point"]))
  const hasElectricity = anyOf(parseYesNo(tags["power_supply"]), parseYesNo(tags["electricity"]))
  const hasShower = parseYesNo(tags["shower"], ["hot", "cold", "hot;cold", "cold;hot", "outdoor"])
  const hasToilet = parseYesNo(tags["toilets"], ["flush", "pit_latrine", "chemical", "bucket", "pour_flush"])
  const petsAllowed = anyOf(parseYesNo(tags["dog"], ["leashed", "outside", "on_leash"]), parseYesNo(tags["pets"], ["leashed", "on_leash"]))

  // Ücret: fee=yes -> PAID, no -> FREE, donation -> FREE + not; charge varsa (ve fee=no değilse) PAID + feeNote
  const feeTag = lc(tags["fee"])
  const charge = clean(tags["charge"])
  let fee: MappedCampsite["fee"] = "UNKNOWN"
  let feeNote: string | null = null
  if (feeTag === "no") fee = "FREE"
  else if (feeTag === "donation") {
    fee = "FREE"
    feeNote = "Bağışa dayalı"
  } else if (feeTag === "yes" || charge) {
    fee = "PAID"
    if (charge) feeNote = charge.slice(0, 200)
  }

  // Çadır / karavan: yalnızca etiketten (PLAN §3). Tek varsayım: tourism=caravan_site ise karavan = true (açıkça no değilse).
  const tentsTag = parseYesNo(tags["tents"])
  const caravansTag = anyOf(parseYesNo(tags["caravans"]), parseYesNo(tags["motorhome"]))
  const tentsAllowed = tentsTag
  const caravansAllowed = caravansTag ?? (isCaravanSite ? true : null)

  return {
    name: name.slice(0, 200),
    description: clean(tags["description:tr"] ?? tags["description"])?.slice(0, 2000) ?? null,
    kind,
    hasWater,
    hasElectricity,
    hasShower,
    hasToilet,
    petsAllowed,
    tentsAllowed,
    caravansAllowed,
    fee,
    feeNote,
    website: normalizeWebsite(tags["website"] ?? tags["contact:website"] ?? tags["url"]),
    phone: normalizePhone(tags["phone"] ?? tags["contact:phone"] ?? tags["contact:mobile"] ?? tags["mobile"]),
    openingHours: clean(tags["opening_hours"])?.slice(0, 300) ?? null,
    capacity: parseCapacity(tags["capacity"]),
    address: buildAddress(tags),
  }
}
