import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { prisma } from "@/lib/db"
import { locative } from "@/lib/ui/display-name"
import { PLACES_TAG } from "@/lib/seo/tags"

/**
 * İl / ilçe sayfa verisi (aşama h). Sayılar kamp listesiyle AYNI koşulu kullanır:
 * status = PUBLISHED ve konumu olan kayıtlar. Tümü `"use cache"` + `cacheLife("hours")`, etiket "places".
 * Girdi slug'ları önce doğrulanır; rastgele dizilerle önbellek şişirilemez.
 */

export type PlaceSummary = { total: number; free: number; caravan: number; rated: number } & Partial<Record<"sea" | "forest" | "power" | "shower", number>>
export type ProvincePage = {
  province: { name: string; slug: string; plateCode: number }
  summary: PlaceSummary
  districts: { name: string; slug: string; count: number }[]
}
export type DistrictPage = {
  province: { name: string; slug: string }
  district: { name: string; slug: string }
  summary: PlaceSummary
  siblings: { name: string; slug: string; count: number }[]
}

export { PLACES_TAG }
/** İl sayfası bu sayıdan itibaren indekslenir (0 → noindex). */
export const PROVINCE_INDEX_MIN = 1
/** İlçe sayfası bu sayıdan itibaren indekslenir (1–2 → noindex, 0 → 404). */
export const DISTRICT_INDEX_MIN = 3

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const validSlug = (s: string) => s.length > 0 && s.length <= 100 && SLUG_RE.test(s)

const byCountThenName = (a: { name: string; count: number }, b: { name: string; count: number }) =>
  b.count - a.count || a.name.localeCompare(b.name, "tr")

type SummaryRow = { total: bigint; free: bigint; caravan: bigint; rated: bigint; sea: bigint; forest: bigint; power: bigint; shower: bigint }
const toSummary = (r: SummaryRow | undefined): PlaceSummary => ({
  total: Number(r?.total ?? 0),
  free: Number(r?.free ?? 0),
  caravan: Number(r?.caravan ?? 0),
  rated: Number(r?.rated ?? 0),
  sea: Number(r?.sea ?? 0),
  forest: Number(r?.forest ?? 0),
  power: Number(r?.power ?? 0),
  shower: Number(r?.shower ?? 0),
})

export async function getProvincePage(slug: string): Promise<ProvincePage | null> {
  "use cache"
  cacheLife("hours")
  cacheTag(PLACES_TAG)
  const s = slug.trim().toLowerCase()
  if (!validSlug(s)) return null
  const province = await prisma.province.findUnique({ where: { slug: s }, select: { id: true, name: true, slug: true, plateCode: true } })
  if (!province) return null
  const [summaryRows, districtRows] = await Promise.all([
    prisma.$queryRaw<SummaryRow[]>`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE c."fee" = 'FREE') AS free,
             count(*) FILTER (WHERE c."caravansAllowed" = true) AS caravan,
             count(*) FILTER (WHERE c."ratingCount" > 0) AS rated,
             count(*) FILTER (WHERE c."nearSea" = true) AS sea,
             count(*) FILTER (WHERE c."forested" = true) AS forest,
             count(*) FILTER (WHERE c."hasElectricity" = true) AS power,
             count(*) FILTER (WHERE c."hasShower" = true) AS shower
      FROM "Campsite" c
      WHERE c."provinceId" = ${province.id} AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL`,
    prisma.$queryRaw<{ name: string; slug: string; count: bigint }[]>`
      SELECT d."name", d."slug", count(c."id") AS count
      FROM "District" d
      JOIN "Campsite" c ON c."districtId" = d."id" AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      WHERE d."provinceId" = ${province.id}
      GROUP BY d."id"`,
  ])
  return {
    province: { name: province.name, slug: province.slug, plateCode: province.plateCode },
    summary: toSummary(summaryRows[0]),
    districts: districtRows.map((r) => ({ name: r.name, slug: r.slug, count: Number(r.count) })).filter((d) => d.count > 0).sort(byCountThenName),
  }
}

export async function getDistrictPage(il: string, ilce: string): Promise<DistrictPage | null> {
  "use cache"
  cacheLife("hours")
  cacheTag(PLACES_TAG)
  const p = il.trim().toLowerCase()
  const d = ilce.trim().toLowerCase()
  if (!validSlug(p) || !validSlug(d)) return null
  const district = await prisma.district.findFirst({
    where: { slug: d, province: { slug: p } },
    select: { id: true, name: true, slug: true, provinceId: true, province: { select: { name: true, slug: true } } },
  })
  if (!district) return null
  const [summaryRows, siblingRows] = await Promise.all([
    prisma.$queryRaw<SummaryRow[]>`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE c."fee" = 'FREE') AS free,
             count(*) FILTER (WHERE c."caravansAllowed" = true) AS caravan,
             count(*) FILTER (WHERE c."ratingCount" > 0) AS rated,
             count(*) FILTER (WHERE c."nearSea" = true) AS sea,
             count(*) FILTER (WHERE c."forested" = true) AS forest,
             count(*) FILTER (WHERE c."hasElectricity" = true) AS power,
             count(*) FILTER (WHERE c."hasShower" = true) AS shower
      FROM "Campsite" c
      WHERE c."districtId" = ${district.id} AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL`,
    prisma.$queryRaw<{ name: string; slug: string; count: bigint }[]>`
      SELECT d."name", d."slug", count(c."id") AS count
      FROM "District" d
      JOIN "Campsite" c ON c."districtId" = d."id" AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      WHERE d."provinceId" = ${district.provinceId} AND d."id" <> ${district.id}
      GROUP BY d."id"`,
  ])
  return {
    province: { name: district.province.name, slug: district.province.slug },
    district: { name: district.name, slug: district.slug },
    summary: toSummary(summaryRows[0]),
    siblings: siblingRows.map((r) => ({ name: r.name, slug: r.slug, count: Number(r.count) })).filter((x) => x.count > 0).sort(byCountThenName),
  }
}

/** Site haritası için: indekslenebilir il (≥1) ve ilçe (≥3) slug'ları. Önbelleksiz; hata fırlatır (testli). */
export async function loadIndexablePlaces(): Promise<{ provinces: string[]; districts: { il: string; ilce: string }[] }> {
  const [provinces, districts] = await Promise.all([
    prisma.$queryRaw<{ slug: string }[]>`
      SELECT p."slug" FROM "Province" p
      JOIN "Campsite" c ON c."provinceId" = p."id" AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      GROUP BY p."id" HAVING count(c."id") >= ${PROVINCE_INDEX_MIN} ORDER BY p."slug"`,
    prisma.$queryRaw<{ il: string; ilce: string }[]>`
      SELECT p."slug" AS il, d."slug" AS ilce FROM "District" d
      JOIN "Province" p ON p."id" = d."provinceId"
      JOIN "Campsite" c ON c."districtId" = d."id" AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      GROUP BY d."id", p."slug" HAVING count(c."id") >= ${DISTRICT_INDEX_MIN} ORDER BY p."slug", d."slug"`,
  ])
  return { provinces: provinces.map((r) => r.slug), districts }
}

/**
 * Önbellekli sürüm. generateStaticParams da bunu kullanabilir: DB yoksa (derleme) ya da kesintide asla fırlatmaz,
 * boş liste + kısa ömür döner.
 */
export async function listIndexablePlaces(): Promise<{ provinces: string[]; districts: { il: string; ilce: string }[] }> {
  "use cache"
  cacheTag(PLACES_TAG)
  try {
    const out = await loadIndexablePlaces()
    cacheLife("hours")
    return out
  } catch (err) {
    cacheLife({ stale: 30, revalidate: 60, expire: 3600 })
    if (process.env.NEXT_PHASE !== "phase-production-build") console.error("[places] indekslenebilir yerler okunamadı", err)
    return { provinces: [], districts: [] }
  }
}

// ---------------------------------------------------------------------------
// Saf metin yardımcıları (testli)
// ---------------------------------------------------------------------------

/** "Antalya'da", "Kars'ta", "Muş'ta": ünlü uyumu + sert ünsüz benzeşmesi (lib/ui/display-name.ts `locative`). */
export function provinceLocative(name: string): string {
  return locative(name)
}

/**
 * Sayının okunuşunun SON sözcüğüne göre iyelik eki ("312'si", "140'ı", "54'ü"). Apostrof dahil döner.
 * Okunuş: iki→si, kırk→ı, yüz→ü, bin→i, milyon→u...
 */
export function numberPossessive(n: number): string {
  const x = Math.abs(Math.trunc(n))
  const byDigit: Record<number, string> = { 1: "i", 2: "si", 3: "ü", 4: "ü", 5: "i", 6: "sı", 7: "si", 8: "i", 9: "u" }
  const byTens: Record<number, string> = { 1: "u", 2: "si", 3: "u", 4: "ı", 5: "si", 6: "ı", 7: "i", 8: "i", 9: "ı" }
  let suffix: string
  if (x === 0) suffix = "ı" // sıfır
  else if (x % 10 !== 0) suffix = byDigit[x % 10]
  else if (x % 100 !== 0) suffix = byTens[(x % 100) / 10]
  else if (x % 1000 !== 0) suffix = "ü" // yüz
  else if (x % 1_000_000 !== 0) suffix = "i" // bin
  else suffix = "u" // milyon
  return `'${suffix}`
}

export const formatCount = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")

/**
 * Veriden üretilen şablon özet: "Antalya'da 776 kayıtlı kamp ve karavan alanı var; 312'si ücretsiz, 140'ı karavana uygun.
 * Puan ortalaması olan 54 alan." Sayısı 0 olan parça düşer. `locative` hazır ek almış addır (provinceLocative).
 */
export function placeSummarySentence(name: string, s: PlaceSummary, loc: string): string {
  const where = loc.trim() || provinceLocative(name)
  if (s.total <= 0) return `${where} henüz kayıtlı kamp ya da karavan alanı yok.`
  const parts: string[] = []
  if (s.free > 0) parts.push(`${formatCount(s.free)}${numberPossessive(s.free)} ücretsiz`)
  if (s.caravan > 0) parts.push(`${formatCount(s.caravan)}${numberPossessive(s.caravan)} karavana uygun`)
  let out = `${where} ${formatCount(s.total)} kayıtlı kamp ve karavan alanı var`
  out += parts.length ? `; ${parts.join(", ")}.` : "."
  if (s.rated > 0) out += ` Puan ortalaması olan ${formatCount(s.rated)} alan.`
  return out
}

/**
 * Özetin ikinci paragrafı: yalnızca kayıtlı bilgiden sayılar ve en çok alanı olan ilçeler (il sayfasında).
 * "Alanların 210'u deniz kıyısında, 300'ü orman içinde. 12 alanda duş, 20 alanda elektrik olduğu kayıtlı.
 * En çok alan Marmaris (267), Fethiye (127) ve Datça (104) ilçelerinde." Sayısı 0 olan parça düşer; hiçbiri yoksa "".
 */
export function placeDetailSentence(s: PlaceSummary, districts: { name: string; count: number }[] = []): string {
  const n = (v: number) => `${formatCount(v)}${numberPossessive(v)}`
  const setting = [s.sea ? `${n(s.sea)} deniz kıyısında` : "", s.forest ? `${n(s.forest)} orman içinde` : ""].filter(Boolean).join(", ")
  const facility = [s.shower ? `${formatCount(s.shower)} alanda duş` : "", s.power ? `${formatCount(s.power)} alanda elektrik` : ""].filter(Boolean).join(", ")
  const out: string[] = []
  if (setting) out.push(`Alanların ${setting}.`)
  if (facility) out.push(`${facility} olduğu kayıtlı.`)
  const top = districts.slice(0, 3).map((d) => `${d.name} (${formatCount(d.count)})`)
  if (districts.length > 3) out.push(`En çok alan ${top[0]}, ${top[1]} ve ${top[2]} ilçelerinde.`)
  return out.join(" ")
}

/** Arama sonucu açıklaması: özet cümlesi, sığdıkça ayrıntı cümleleri (≤ 160 karakter). */
export function placeMetaDescription(summary: string, detail: string, max = 160): string {
  let out = summary.split(/(?<=\.)\s/)[0]
  for (const part of detail.split(/(?<=\.)\s/)) {
    if (part && out.length + 1 + part.length <= max) out += ` ${part}`
  }
  return out
}
