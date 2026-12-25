import "server-only"
import { regionBySlug } from "@/lib/geo/regions"
import { createHash } from "node:crypto"
import { cacheLife, cacheTag } from "next/cache"
import type { FeatureCollection, Point } from "geojson"
import { Prisma, prisma } from "@/lib/db"
import { DELETED_AUTHOR } from "@/lib/content/deleted-author"
import { currentMonthInIstanbul } from "@/lib/open-months"
import { publicUrl } from "@/lib/storage/url"
import { avatarUrl } from "@/lib/ui/avatar"
import { campTitle } from "@/lib/ui/display-name"
import {
  AMENITIES,
  DEFAULT_PAGE_SIZE,
  DEFAULT_RADIUS_KM,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  foldTr,
  type Amenity,
  type CampsiteFilters,
  serializeCampsiteFilters,
  type CampsiteListItem,
} from "./campsite-filters"

export * from "./campsite-filters"

/**
 * Kamp alanı servisleri (aşama b). Yalnızca PUBLISHED kayıtlar görünür.
 * Tarihler ISO string olarak döner (RSC/JSON güvenli).
 * Üç durumlu alanlarda `null` = "bilinmiyor" (OSM'de belirtilmemiş); `false` = açıkça yok.
 */

// ---------------------------------------------------------------------------
// SQL yardımcıları
// ---------------------------------------------------------------------------

/** Türkçe katlama (foldTr ile aynı eşleme): I/ı/İ -> i, çğöşü -> cgosu, küçük harf. İfade indeksi: Campsite_name_fold_trgm_idx. */
const FOLD_FROM = "İIıÇçĞğÖöŞşÜüÂâÎîÛû"
const FOLD_TO = "iiiccggoossuuaaiiuu"
const foldSql = (col: string) => Prisma.raw(`lower(translate(${col}, '${FOLD_FROM}', '${FOLD_TO}'))`)

const AMENITY_COLUMN: Record<Amenity, string> = {
  water: "hasWater",
  electricity: "hasElectricity",
  shower: "hasShower",
  toilet: "hasToilet",
  pets: "petsAllowed",
  nearSea: "nearSea",
  forested: "forested",
}

function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`)
}

type Normalized = {
  regionProvinces?: string[]
  il?: string
  ilce?: string
  fee?: "free" | "paid"
  tents?: boolean
  caravans?: boolean
  amenities: Amenity[]
  minRating?: number
  openMonth?: number
  qFold?: string
  bbox?: [number, number, number, number]
  near?: { lat: number; lng: number; radiusM: number }
  sort: "rating" | "distance" | "reviews" | "name" | "relevance"
  page: number
  pageSize: number
}

function normalize(f: CampsiteFilters): Normalized {
  const near =
    f.near && Number.isFinite(f.near.lat) && Number.isFinite(f.near.lng)
      ? { lat: f.near.lat, lng: f.near.lng, radiusM: Math.min(Math.max(f.near.radiusKm ?? DEFAULT_RADIUS_KM, 0.1), 500) * 1000 }
      : undefined
  const qFold = f.q ? foldTr(f.q).slice(0, 100) : undefined
  let sort: Normalized["sort"]
  if (f.sort === "distance" && !near) sort = qFold ? "relevance" : "rating"
  else if (f.sort) sort = f.sort
  else sort = qFold ? "relevance" : near ? "distance" : "rating"
  const region = regionBySlug(f.region)
  return {
    regionProvinces: region ? [...region.provinces] : undefined,
    il: f.il,
    ilce: f.ilce,
    fee: f.fee,
    tents: f.tents,
    caravans: f.caravans,
    amenities: f.amenities?.filter((a) => AMENITIES.includes(a)) ?? [],
    minRating: f.minRating,
    openMonth: f.openMonth === "now" ? currentMonthInIstanbul() : f.openMonth,
    qFold: qFold || undefined,
    bbox: f.bbox,
    near,
    sort,
    page: Math.min(Math.max(Math.trunc(f.page ?? 1) || 1, 1), MAX_PAGE),
    pageSize: Math.min(Math.max(Math.trunc(f.pageSize ?? DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE),
  }
}

function whereClause(n: Normalized, excludeId?: string): Prisma.Sql {
  const w: Prisma.Sql[] = [Prisma.sql`c."status" = 'PUBLISHED'`, Prisma.sql`c."location" IS NOT NULL`]
  if (excludeId) w.push(Prisma.sql`c."id" <> ${excludeId}`)
  if (n.regionProvinces) w.push(Prisma.sql`p."slug" = ANY(${n.regionProvinces})`)
  if (n.il) w.push(Prisma.sql`p."slug" = ${n.il}`)
  if (n.ilce) w.push(Prisma.sql`d."slug" = ${n.ilce}`)
  if (n.fee) w.push(Prisma.sql`c."fee" = ${n.fee === "free" ? "FREE" : "PAID"}::"FeeType"`)
  if (n.tents) w.push(Prisma.sql`c."tentsAllowed" = true`)
  if (n.caravans) w.push(Prisma.sql`c."caravansAllowed" = true`)
  for (const a of n.amenities) w.push(Prisma.sql`c.${Prisma.raw(`"${AMENITY_COLUMN[a]}"`)} = true`)
  if (n.minRating) w.push(Prisma.sql`c."ratingCount" > 0 AND c."ratingAvg" >= ${n.minRating}`)
  if (n.openMonth) w.push(Prisma.sql`${n.openMonth}::int = ANY(c."openMonths")`)
  if (n.qFold) {
    const like = `%${likeEscape(n.qFold)}%`
    // Ad içerir (trigram GIN ifade indeksi) VEYA kelime benzerliği (yazım hatası toleransı) VEYA il/ilçe adı ("konya")
    w.push(
      Prisma.sql`(${foldSql('c."name"')} LIKE ${like} OR ${n.qFold} <% ${foldSql('c."name"')} OR ${foldSql('p."name"')} LIKE ${like} OR ${foldSql('d."name"')} LIKE ${like})`,
    )
  }
  if (n.bbox) {
    const [west, south, east, north] = n.bbox
    // `geography &&` GIST'i kullanır ama jeodezik kutu kenarlarda taşabilir; ikinci satır düzlemsel kesin süzgeç.
    w.push(Prisma.sql`c."location" && ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography AND c."location"::geometry && ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)`)
  }
  if (n.near) w.push(Prisma.sql`ST_DWithin(c."location", ST_SetSRID(ST_MakePoint(${n.near.lng}, ${n.near.lat}), 4326)::geography, ${n.near.radiusM})`)
  return Prisma.join(w, " AND ")
}

/**
 * lib/ui/display-name.ts `isUnnamed`'in SQL aynası (POSIX ARE, ~*). Kural orada değişirse burayı da güncelle.
 * Amaç: adı olmayan/çöp adlı kayıtlar aynı sıralama diliminde adlı olanların ardından gelsin.
 */
const JUNK_NAME_SQL_RE = String.raw`^[^A-Za-zÀ-ɏ]*$|(^|[^A-Za-z])([0-9]+([[:space:]]*[-–][[:space:]]*[0-9]+)?|one|two|three|four|five|few)[[:space:]]*(tents?|çadır)($|[^A-Za-z])|not very good|^not sure|^(wild camp(ing)?( spot)?|camp(ing)? spot|camp|camping|kamp)$|^(İ|I|i)simsiz kamp`
/** Latin dışı harf aralıkları (Yunan/Kiril/Ermeni/İbrani/Arap/Tay/Gürcü... ile Yunan uzantısı, Glagolitik..Arap sunum biçimleri, CJK, Hangul). */
const NONLATIN_CLASS = String.raw`[Ͱ-᷿ἀ-῿Ⰰ-﷿]`
const LATIN_CLASS = String.raw`[A-Za-zÀ-ɏ]`
/** display-name.ts isMostlyNonLatin aynası: Latin dışı harf sayısı > Latin harf sayısı. */
export const junkFlag = () =>
  Prisma.sql`(c."name" ~* ${JUNK_NAME_SQL_RE} OR length(regexp_replace(c."name", ${"[^" + NONLATIN_CLASS.slice(1)}, '', 'g')) > length(regexp_replace(c."name", ${"[^" + LATIN_CLASS.slice(1)}, '', 'g')))`

/** Kayıtta kaç bilgi dolu: puanlar eşitken (yeni sitede hepsi 0) bilgisi bol alanlar öne gelir, sıra alfabeye düşmez. */
const infoScore = Prisma.sql`(num_nonnulls(c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."tentsAllowed", c."caravansAllowed", c."website", c."phone", c."openingHours", c."capacity", c."description", c."coverPhotoId") + (c."fee" <> 'UNKNOWN')::int)`

function orderClause(n: Normalized): Prisma.Sql {
  const tail = Prisma.sql`${junkFlag()} ASC, c."name" ASC, c."id" ASC`
  switch (n.sort) {
    case "distance":
      // Yarıçapla sınırlı küme küçük: kesin mesafe (KNN `<->` küre yaklaşımı, metre altı sıra farkı verebilir).
      return Prisma.sql`ST_Distance(c."location", ST_SetSRID(ST_MakePoint(${n.near!.lng}, ${n.near!.lat}), 4326)::geography) ASC, ${tail}`
    case "reviews":
      return Prisma.sql`c."reviewCount" DESC, c."ratingAvg" DESC, ${junkFlag()} ASC, ${infoScore} DESC, ${tail}`
    case "name":
      // Adsız/çöp adlılar ekranda "Kemer'de kamp alanı" diye görünür; ham adlarıyla araya girmesin, sona gelsin.
      return Prisma.sql`${junkFlag()} ASC, ${foldSql('c."name"')} COLLATE "C" ASC, c."id" ASC`
    case "relevance":
      // Adı aramayla başlayanlar, sonra il/ilçe adı birebir eşleşenler ("konya" → Konya, Konyaaltı'ndan önce)
      return Prisma.sql`(${foldSql('c."name"')} LIKE ${likeEscape(n.qFold!) + "%"}) DESC, (${foldSql('p."name"')} = ${n.qFold}) DESC, (${foldSql('d."name"')} = ${n.qFold}) DESC, similarity(${foldSql('c."name"')}, ${n.qFold}) DESC, c."ratingCount" DESC, ${infoScore} DESC, ${tail}`
    default:
      return Prisma.sql`c."ratingAvg" DESC, c."ratingCount" DESC, c."reviewCount" DESC, ${junkFlag()} ASC, ${infoScore} DESC, ${tail}`
  }
}

export type ListRow = {
  id: string
  slug: string
  name: string
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  lat: number
  lng: number
  fee: "FREE" | "PAID" | "UNKNOWN"
  hasWater: boolean | null
  hasElectricity: boolean | null
  hasShower: boolean | null
  hasToilet: boolean | null
  petsAllowed: boolean | null
  nearSea: boolean | null
  forested: boolean | null
  tentsAllowed: boolean | null
  caravansAllowed: boolean | null
  ratingAvg: number
  ratingCount: number
  reviewCount: number
  stayCount: number
  provName: string | null
  provSlug: string | null
  distName: string | null
  distSlug: string | null
  distanceM: number | null
  photoKey: string | null
  photoVariants: unknown
}

/** Foto URL'si: variants {"800": key,...} (aşama c) varsa 800'lük, yoksa storageKey. */
function photoUrlOf(storageKey: string, variants: unknown, prefer: string[] = ["800", "320", "1600"]): string {
  if (variants && typeof variants === "object" && !Array.isArray(variants)) {
    const v = variants as Record<string, unknown>
    for (const k of prefer) {
      const entry = v[k]
      if (typeof entry === "string") return publicUrl(entry)
      if (entry && typeof entry === "object" && typeof (entry as { key?: unknown }).key === "string") return publicUrl((entry as { key: string }).key)
    }
  }
  return publicUrl(storageKey)
}

export function toListItem(r: ListRow): CampsiteListItem {
  const item: CampsiteListItem = {
    id: r.id,
    slug: r.slug,
    name: r.name,
    kind: r.kind,
    lat: r.lat,
    lng: r.lng,
    fee: r.fee,
    amenities: {
      water: r.hasWater,
      electricity: r.hasElectricity,
      shower: r.hasShower,
      toilet: r.hasToilet,
      pets: r.petsAllowed,
      nearSea: r.nearSea,
      forested: r.forested,
    },
    tentsAllowed: r.tentsAllowed,
    caravansAllowed: r.caravansAllowed,
    ratingAvg: r.ratingCount > 0 ? Math.round(r.ratingAvg * 10) / 10 : null,
    ratingCount: r.ratingCount,
    reviewCount: r.reviewCount,
    stayCount: r.stayCount,
    coverPhotoUrl: r.photoKey ? photoUrlOf(r.photoKey, r.photoVariants) : null,
  }
  if (r.provName && r.provSlug) item.province = { name: r.provName, slug: r.provSlug }
  if (r.distName && r.distSlug) item.district = { name: r.distName, slug: r.distSlug }
  if (r.distanceM !== null && r.distanceM !== undefined) item.distanceKm = Math.round(r.distanceM / 100) / 10
  return item
}

/**
 * Kapak fotoğrafı: önce Campsite.coverPhotoId (resmî/yönetici seçimi), yoksa en yeni YAYINDAKİ üye fotoğrafı.
 * Fotoğrafı olmayan kamplarda (çoğunluk) LATERAL hiç çalışmaz.
 */
export const COVER_LATERAL = Prisma.sql`LEFT JOIN LATERAL (
    SELECT x."storageKey", x."variants" FROM "Photo" x
    WHERE (c."coverPhotoId" IS NOT NULL OR c."photoCount" > 0) AND x."status" = 'PUBLISHED'
      AND (x."id" = c."coverPhotoId" OR (x."campsiteId" = c."id" AND x."source" = 'USER'))
    ORDER BY (x."id" = c."coverPhotoId") DESC NULLS LAST, x."createdAt" DESC LIMIT 1) ph ON true`

export const FROM = Prisma.sql`FROM "Campsite" c
  LEFT JOIN "Province" p ON p."id" = c."provinceId"
  LEFT JOIN "District" d ON d."id" = c."districtId"`

async function runSearch(f: CampsiteFilters, opts: { excludeId?: string; skipCount?: boolean } = {}) {
  const n = normalize(f)
  const where = whereClause(n, opts.excludeId)
  const offset = (n.page - 1) * n.pageSize
  const distanceSel = n.near
    ? Prisma.sql`ST_Distance(c."location", ST_SetSRID(ST_MakePoint(${n.near.lng}, ${n.near.lat}), 4326)::geography)`
    : Prisma.sql`NULL::float8`
  const [rows, totalRows] = await Promise.all([
    prisma.$queryRaw<ListRow[]>(
      Prisma.sql`SELECT c."id", c."slug", c."name", c."kind"::text AS "kind",
          ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng,
          c."fee"::text AS "fee", c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."nearSea", c."forested",
          c."tentsAllowed", c."caravansAllowed", c."ratingAvg", c."ratingCount", c."reviewCount", c."stayCount",
          p."name" AS "provName", p."slug" AS "provSlug", d."name" AS "distName", d."slug" AS "distSlug",
          ${distanceSel} AS "distanceM",
          ph."storageKey" AS "photoKey", ph."variants" AS "photoVariants"
        ${FROM}
        ${COVER_LATERAL}
        WHERE ${where}
        ORDER BY ${orderClause(n)}
        LIMIT ${n.pageSize} OFFSET ${offset}`,
    ),
    opts.skipCount ? Promise.resolve(null) : prisma.$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT count(*) AS n ${FROM} WHERE ${where}`),
  ])
  return { items: rows.map(toListItem), total: totalRows ? Number(totalRows[0]?.n ?? 0) : rows.length, page: n.page, pageSize: n.pageSize }
}

// ---------------------------------------------------------------------------
// Genel API
// ---------------------------------------------------------------------------

export async function searchCampsites(f: CampsiteFilters): Promise<{ items: CampsiteListItem[]; total: number; page: number; pageSize: number }> {
  return runSearch(f)
}

export type RatingCounts = { 3: number; 4: number; 5: number }

/**
 * "En az puan" eşiklerinin her biri için eşleşen kamp sayısı; verilen filtrelerin TÜMÜ uygulanır (bbox/near dahil)
 * AMA `minRating` yok sayılır (yoksa seçili eşik dışındakiler hep 0 görünür). Tek sorgu, FILTER ile.
 */
export async function countByMinRating(f: CampsiteFilters): Promise<RatingCounts> {
  const n = normalize({ ...f, minRating: undefined })
  const rows = await prisma.$queryRaw<{ r3: bigint; r4: bigint; r5: bigint }[]>(
    Prisma.sql`SELECT
        count(*) FILTER (WHERE c."ratingCount" > 0 AND c."ratingAvg" >= 3) AS r3,
        count(*) FILTER (WHERE c."ratingCount" > 0 AND c."ratingAvg" >= 4) AS r4,
        count(*) FILTER (WHERE c."ratingCount" > 0 AND c."ratingAvg" >= 5) AS r5
      ${FROM} WHERE ${whereClause(n)}`,
  )
  const r = rows[0]
  return { 3: Number(r?.r3 ?? 0), 4: Number(r?.r4 ?? 0), 5: Number(r?.r5 ?? 0) }
}

export type UserCampsiteList = "favorite" | "stayed"
export const USER_LIST_LIMIT = 200

/**
 * Üyenin favorileri ya da "burada kamp yaptım" dediği kamplar, en yeni işaret önce.
 * Yalnızca YAYINDAKİ kamplar; birleştirilen/kaldırılan kamp listeden düşer (kayıt silinmez).
 */
export async function listUserCampsites(userId: string, list: UserCampsiteList, limit = USER_LIST_LIMIT): Promise<CampsiteListItem[]> {
  const join =
    list === "favorite"
      ? Prisma.sql`JOIN "Favorite" m ON m."campsiteId" = c."id" AND m."userId" = ${userId} AND m."list" = 'FAVORITE'`
      : Prisma.sql`JOIN "CampsiteStay" m ON m."campsiteId" = c."id" AND m."userId" = ${userId}`
  const rows = await prisma.$queryRaw<ListRow[]>(
    Prisma.sql`SELECT c."id", c."slug", c."name", c."kind"::text AS "kind",
        ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng,
        c."fee"::text AS "fee", c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."nearSea", c."forested",
        c."tentsAllowed", c."caravansAllowed", c."ratingAvg", c."ratingCount", c."reviewCount", c."stayCount",
        p."name" AS "provName", p."slug" AS "provSlug", d."name" AS "distName", d."slug" AS "distSlug",
        NULL::float8 AS "distanceM",
        ph."storageKey" AS "photoKey", ph."variants" AS "photoVariants"
      ${FROM}
      ${join}
      ${COVER_LATERAL}
      WHERE c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      ORDER BY m."createdAt" DESC, c."id" ASC
      LIMIT ${Math.max(1, Math.min(limit, USER_LIST_LIMIT))}`,
  )
  return rows.map(toListItem)
}

/**
 * Hafif harita noktası. `cover` (320 px URL) yalnızca kapak fotoğrafı olan kamplarda VARDIR (yoksa alan hiç yazılmaz;
 * fr: `props.cover ?? null`). `id` fr tarafından kullanılıyor, kalsın.
 */
export type MapPointProps = {
  id: string
  slug: string
  name: string
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  fee: "FREE" | "PAID" | "UNKNOWN"
  rating: number | null
  cover?: string
}

export const MAP_POINTS_CAP = 5000
const MAP_TTL_MS = 60_000
type SerializedPoints = { text: string; etag: string; count: number }
type MapEntry = { at: number; fc: Promise<FeatureCollection<Point, MapPointProps>>; ser?: Promise<SerializedPoints> }
const globalForMap = globalThis as unknown as { mapPointsCache?: Map<string, MapEntry> }

/** Önbellek anahtarı; `near` içeren (kullanıcı konumu) istekler ASLA bellekte tutulmaz. */
function mapCacheKey(f: CampsiteFilters): string | null {
  if (f.near) return null
  const { page: _p, pageSize: _s, sort: _o, ...rest } = f
  void _p
  void _s
  void _o
  return serializeCampsiteFilters(rest).toString()
}

/** Yönetim işlemleri (gizle/yayınla/birleştir/onay) sonrası işlem içi harita noktası önbelleğini boşaltır (kalan örnekler ≤60 sn bayat). */
export function clearMapPointsCache(): void {
  globalForMap.mapPointsCache?.clear()
}

function mapEntry(f: CampsiteFilters): MapEntry {
  const cache = (globalForMap.mapPointsCache ??= new Map())
  const key = mapCacheKey(f)
  const hit = key !== null ? cache.get(key) : undefined
  if (hit && Date.now() - hit.at < MAP_TTL_MS) return hit
  const fc = loadMapPoints(f)
  const entry: MapEntry = { at: Date.now(), fc }
  if (key !== null) {
    if (cache.size >= 60) {
      for (const [k, v] of cache) if (Date.now() - v.at >= MAP_TTL_MS) cache.delete(k)
      if (cache.size >= 60) cache.delete(cache.keys().next().value as string)
    }
    cache.set(key, entry)
    fc.catch(() => {
      if (cache.get(key) === entry) cache.delete(key)
    })
  }
  return entry
}

/**
 * Tüm PUBLISHED noktalar (isteğe bağlı /api/campsites ile AYNI filtreler), hafif; en çok MAP_POINTS_CAP nokta.
 * 5 haneli koordinat (≈1 m). Filtresiz ve `near`'sız çağrılar işlem içinde 60 sn önbelleğe alınır.
 */
export async function getMapPoints(f: CampsiteFilters = {}): Promise<FeatureCollection<Point, MapPointProps>> {
  return mapEntry(f).fc
}

/** Aynısı, hazır serileştirilmiş gövde + ETag ile (route için; her istekte yeniden JSON.stringify yok). */
export async function getMapPointsSerialized(f: CampsiteFilters = {}): Promise<SerializedPoints> {
  const e = mapEntry(f)
  e.ser ??= e.fc.then((fc) => {
    const text = JSON.stringify(fc)
    return { text, etag: `W/"${createHash("sha1").update(text).digest("base64url").slice(0, 27)}"`, count: fc.features.length }
  })
  return e.ser
}

async function loadMapPoints(f: CampsiteFilters): Promise<FeatureCollection<Point, MapPointProps>> {
  const n = normalize(f)
  const rows = await prisma.$queryRaw<
    { id: string; slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN"; rating: number | null; lat: number; lng: number; photoKey: string | null; photoVariants: unknown }[]
  >(
    Prisma.sql`SELECT c."id", c."slug", c."name", c."kind"::text AS "kind", c."fee"::text AS "fee",
           CASE WHEN c."ratingCount" > 0 THEN round(c."ratingAvg"::numeric, 1)::float8 ELSE NULL END AS rating,
           round(ST_Y(c."location"::geometry)::numeric, 5)::float8 AS lat, round(ST_X(c."location"::geometry)::numeric, 5)::float8 AS lng,
           ph."storageKey" AS "photoKey", ph."variants" AS "photoVariants"
      ${FROM}
      ${COVER_LATERAL}
      WHERE ${whereClause(n)}
      ORDER BY c."id"
      LIMIT ${MAP_POINTS_CAP}`,
  )
  return {
    type: "FeatureCollection",
    features: rows.map((r) => {
      const properties: MapPointProps = { id: r.id, slug: r.slug, name: r.name, kind: r.kind, fee: r.fee, rating: r.rating }
      if (r.photoKey) properties.cover = photoUrlOf(r.photoKey, r.photoVariants, ["320", "800", "1600"])
      return { type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [r.lng, r.lat] }, properties }
    }),
  }
}

export async function listProvincesWithCounts(): Promise<Array<{ name: string; slug: string; plateCode: number; count: number }>> {
  const rows = await prisma.$queryRaw<{ name: string; slug: string; plateCode: number; count: bigint }[]>`
    SELECT p."name", p."slug", p."plateCode", count(c."id") AS count
    FROM "Province" p LEFT JOIN "Campsite" c ON c."provinceId" = p."id" AND c."status" = 'PUBLISHED'
    GROUP BY p."id" ORDER BY count(c."id") DESC, p."name" ASC`
  // Eşit sayılarda Türkçe alfabe sırası
  return rows
    .map((r) => ({ name: r.name, slug: r.slug, plateCode: r.plateCode, count: Number(r.count) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "tr"))
}

export async function listDistricts(provinceSlug: string): Promise<Array<{ name: string; slug: string; count: number }>> {
  const rows = await prisma.$queryRaw<{ name: string; slug: string; count: bigint }[]>`
    SELECT d."name", d."slug", count(c."id") AS count
    FROM "District" d JOIN "Province" p ON p."id" = d."provinceId"
    LEFT JOIN "Campsite" c ON c."districtId" = d."id" AND c."status" = 'PUBLISHED'
    WHERE p."slug" = ${provinceSlug}
    GROUP BY d."id" ORDER BY count(c."id") DESC, d."name" ASC`
  return rows.map((r) => ({ name: r.name, slug: r.slug, count: Number(r.count) })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "tr"))
}

// ---------------------------------------------------------------------------
// Detay
// ---------------------------------------------------------------------------

export type CampsitePhoto = {
  id: string
  /** 1600 px (yoksa en büyük mevcut) */
  url: string
  /** 320 px küçük resim */
  thumbUrl: string
  width: number
  height: number
  caption: string | null
  source: "USER" | "OFFICIAL" | "ADMIN"
  /** Resmî/yönetici fotoğraflarında atıf metni (gösterilmeli); üye fotoğraflarında null. */
  credit: string | null
  license: string | null
  isCover: boolean
}

/**
 * Kamp sayfasındaki "Yakındaki alanlar" arama yarıçapı. En yakın 6 kamp mesafeye göre gelir; geniş yarıçap,
 * ıssız bölgedeki kampların da komşu kamplara bağlanmasını sağlar (iç link: Google derindeki kampları bu yolla bulur).
 */
export const NEARBY_RADIUS_KM = 100

export type CampsiteDetail = CampsiteListItem & {
  description: string | null
  address: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  /** Açık olduğu bilinen aylar (1-12); boş = bilinmiyor. */
  openMonths: number[]
  capacity: number | null
  feeNote: string | null
  source: "OSM" | "OFFICIAL" | "USER"
  /** Kampın doğrulanmış işletmecisi var mı ("Doğrulanmış işletme" işareti). Kimlik hiçbir yerde açılmaz. */
  verifiedOwner: boolean
  osmUrl: string | null
  /** Ortalama (1-5) ya da hiç oy yoksa null. */
  subRatings: { cleanliness: number | null; quiet: number | null; safety: number | null; scenery: number | null; access: number | null }
  ratingHistogram: [number, number, number, number, number]
  /** Metni olan yayındaki yorum sayısı (reviewCount yalnızca puanları da içerir). */
  writtenReviewCount: number
  recentReviews: Array<{
    id: string
    /** Yalnızca sunucu bileşenlerinde "senin mi?" denetimi için; istemciye geçirme. */
    authorId: string
    author: { username: string; displayName: string; image: string | null }
    overall: number
    body: string
    /** "YYYY-MM-DD" (ayın 1'i). */
    visitedOn: string
    stayType: "TENT" | "CARAVAN" | "ROOFTOP" | "CAR" | "OTHER"
    helpfulCount: number
    createdAt: string
    /** Yayındaki yanıtlar, eskiden yeniye; en çok REPLIES_PER_REVIEW. */
    replies: ReviewReplyItem[]
    replyCount: number
  }>
  /** Kapak önce, sonra resmî/yönetici, sonra üye fotoğrafları (en yeni önce). En çok 24. */
  photos: CampsitePhoto[]
  relatedTopics: Array<{ id: string; slug: string; title: string; postCount: number; lastPostAt: string; categorySlug: string }>
  nearby: CampsiteListItem[]
  updatedAt: string
}

export const REPLIES_PER_REVIEW = 20

export type ReviewReplyItem = {
  id: string
  /** Yalnızca sunucu bileşenlerinde "senin mi?" denetimi için; istemciye geçirme. */
  authorId: string
  author: { username: string; displayName: string; image: string | null }
  body: string
  createdAt: string
}

type AuthorRow = { username: string; displayName: string; image: string | null; avatarKey: string | null; status: string }
const AUTHOR_SELECT = { username: true, displayName: true, image: true, avatarKey: true, status: true } as const

function authorOf(a: AuthorRow): { username: string; displayName: string; image: string | null } {
  if (a.status === "DELETED") return { ...DELETED_AUTHOR }
  return { username: a.username, displayName: a.displayName, image: avatarUrl(a) }
}

export type CampsiteLookup = { type: "found"; campsite: CampsiteDetail } | { type: "redirect"; slug: string } | { type: "notFound" }

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** MERGED zincirini takip eder; sonunda yayındaki hedefin slug'ını döndürür. */
async function resolveMergedSlug(startId: string | null): Promise<string | null> {
  let id = startId
  for (let hop = 0; hop < 5 && id; hop++) {
    const c = await prisma.campsite.findUnique({ where: { id }, select: { slug: true, status: true, mergedIntoId: true } })
    if (!c) return null
    if (c.status === "PUBLISHED") return c.slug
    if (c.status !== "MERGED") return null
    id = c.mergedIntoId
  }
  return null
}

type DetailRow = ListRow & {
  description: string | null
  address: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  openMonths: number[]
  capacity: number | null
  feeNote: string | null
  source: "OSM" | "OFFICIAL" | "USER"
  osmType: string | null
  osmId: bigint | null
  subRatingAvgs: unknown
  photoCount: number
  coverPhotoId: string | null
  status: string
  mergedIntoId: string | null
  hasOwner: boolean
  updatedAt: Date
}

/**
 * Önbelleksiz yükleyici (testler ve `getCampsiteBySlug` içinden). Slug + koordinat + il/ilçe TEK sorguda.
 */
export async function loadCampsiteBySlug(slug: string): Promise<CampsiteLookup> {
  const s = slug.trim().toLowerCase()
  if (!s || s.length > 200 || !SLUG_RE.test(s)) return { type: "notFound" }

  const rows = await prisma.$queryRaw<DetailRow[]>`
    SELECT c."id", c."slug", c."name", c."kind"::text AS "kind", c."status"::text AS "status", c."mergedIntoId",
      ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng,
      c."fee"::text AS "fee", c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."nearSea", c."forested",
      c."tentsAllowed", c."caravansAllowed", c."ratingAvg", c."ratingCount", c."reviewCount", c."stayCount", c."photoCount", c."coverPhotoId",
      c."description", c."address", c."website", c."phone", c."openingHours", c."openMonths", c."capacity", c."feeNote", c."source"::text AS "source",
      c."osmType"::text AS "osmType", c."osmId", c."subRatingAvgs", c."updatedAt", (c."ownerId" IS NOT NULL) AS "hasOwner",
      p."name" AS "provName", p."slug" AS "provSlug", d."name" AS "distName", d."slug" AS "distSlug"
    FROM "Campsite" c
    LEFT JOIN "Province" p ON p."id" = c."provinceId"
    LEFT JOIN "District" d ON d."id" = c."districtId"
    WHERE c."slug" = ${s}`
  const c = rows[0]

  if (!c) {
    const redirect = await prisma.campsiteRedirect.findUnique({ where: { oldSlug: s }, select: { campsiteId: true } })
    if (!redirect) return { type: "notFound" }
    const target = await resolveMergedSlug(redirect.campsiteId)
    return target && target !== s ? { type: "redirect", slug: target } : { type: "notFound" }
  }
  if (c.status === "MERGED") {
    const target = await resolveMergedSlug(c.mergedIntoId)
    return target && target !== s ? { type: "redirect", slug: target } : { type: "notFound" }
  }
  if (c.status !== "PUBLISHED" || c.lat === null || c.lng === null) return { type: "notFound" }
  const { lat, lng } = c

  // Listede yalnızca yazılı yorumlar: yalnızca puanlar ortalama ve dağılıma girer ama yazılı yorumları aşağı itmez.
  const written = { campsiteId: c.id, status: "PUBLISHED", body: { not: "" } } as const
  const [reviews, writtenReviewCount, histogramRows, photoRows, topics, nearby] = await Promise.all([
    prisma.review.findMany({
      where: written,
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true, authorId: true, overall: true, body: true, visitedOn: true, stayType: true, helpfulCount: true, createdAt: true,
        author: { select: AUTHOR_SELECT },
        replies: {
          where: { status: "PUBLISHED" },
          orderBy: { createdAt: "asc" },
          take: REPLIES_PER_REVIEW,
          select: { id: true, authorId: true, body: true, createdAt: true, author: { select: AUTHOR_SELECT } },
        },
        _count: { select: { replies: { where: { status: "PUBLISHED" } } } },
      },
    }),
    prisma.review.count({ where: written }),
    prisma.review.groupBy({ by: ["overall"], where: { campsiteId: c.id, status: "PUBLISHED" }, _count: { _all: true } }),
    c.photoCount > 0 || c.coverPhotoId
      ? prisma.photo.findMany({
          where: { status: "PUBLISHED", OR: [{ campsiteId: c.id }, ...(c.coverPhotoId ? [{ id: c.coverPhotoId }] : [])] },
          orderBy: { createdAt: "desc" },
          take: 40,
          select: { id: true, storageKey: true, variants: true, width: true, height: true, caption: true, source: true, credit: true, license: true, createdAt: true },
        })
      : Promise.resolve([]),
    prisma.forumTopic.findMany({
      where: { campsiteId: c.id, status: "PUBLISHED" },
      orderBy: { lastPostAt: "desc" },
      take: 5,
      select: { id: true, slug: true, title: true, postCount: true, lastPostAt: true, category: { select: { slug: true } } },
    }),
    runSearch({ near: { lat, lng, radiusKm: NEARBY_RADIUS_KM }, sort: "distance", pageSize: 6 }, { excludeId: c.id, skipCount: true }),
  ])

  const histogram: [number, number, number, number, number] = [0, 0, 0, 0, 0]
  for (const h of histogramRows) if (h.overall >= 1 && h.overall <= 5) histogram[h.overall - 1] = h._count._all

  const sub = (c.subRatingAvgs ?? {}) as Record<string, unknown>
  const subNum = (k: string) => (typeof sub[k] === "number" ? (sub[k] as number) : null)

  // Kapak: coverPhotoId, yoksa en yeni üye fotoğrafı. Sıra: kapak, resmî/yönetici, üye (yeni önce; sorgu zaten createdAt desc).
  const coverRow = photoRows.find((p) => p.id === c.coverPhotoId) ?? photoRows.find((p) => p.source === "USER")
  const rank = (p: (typeof photoRows)[number]) => (p.id === coverRow?.id ? 0 : p.source === "USER" ? 2 : 1)
  const photos: CampsitePhoto[] = [...photoRows]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 24)
    .map((p) => ({
      id: p.id,
      url: photoUrlOf(p.storageKey, p.variants, ["1600", "800", "320"]),
      thumbUrl: photoUrlOf(p.storageKey, p.variants, ["320", "800", "1600"]),
      width: p.width,
      height: p.height,
      caption: p.caption,
      source: p.source,
      credit: p.credit,
      license: p.license,
      isCover: p.id === coverRow?.id,
    }))

  const listItem = toListItem({ ...c, distanceM: null, photoKey: coverRow?.storageKey ?? null, photoVariants: coverRow?.variants ?? null })

  return {
    type: "found",
    campsite: {
      ...listItem,
      description: c.description,
      address: c.address,
      website: c.website,
      phone: c.phone,
      openingHours: c.openingHours,
      openMonths: c.openMonths,
      capacity: c.capacity,
      feeNote: c.feeNote,
      source: c.source,
      verifiedOwner: c.hasOwner,
      osmUrl: c.osmType && c.osmId !== null ? `https://www.openstreetmap.org/${c.osmType}/${c.osmId}` : null,
      subRatings: { cleanliness: subNum("cleanliness"), quiet: subNum("quiet"), safety: subNum("safety"), scenery: subNum("scenery"), access: subNum("access") },
      ratingHistogram: histogram,
      writtenReviewCount,
      recentReviews: reviews.map((r) => ({
        id: r.id,
        authorId: r.authorId,
        author: authorOf(r.author),
        overall: r.overall,
        body: r.body,
        visitedOn: r.visitedOn.toISOString().slice(0, 10),
        stayType: r.stayType,
        helpfulCount: r.helpfulCount,
        createdAt: r.createdAt.toISOString(),
        replies: r.replies.map((x) => ({ id: x.id, authorId: x.authorId, author: authorOf(x.author), body: x.body, createdAt: x.createdAt.toISOString() })),
        replyCount: r._count.replies,
      })),
      photos,
      relatedTopics: topics.map((t) => ({ id: t.id, slug: t.slug, title: t.title, postCount: t.postCount, lastPostAt: t.lastPostAt.toISOString(), categorySlug: t.category.slug })),
      nearby: nearby.items,
      updatedAt: c.updatedAt.toISOString(),
    },
  }
}

/** Önbellek etiketi: `campsite:${slug}`. Yorum/foto/düzenleme sonrası `revalidateTag(campsiteTag(slug), "max")` çağrılır. */
export const campsiteTag = (slug: string) => `campsite:${slug}`

async function cachedCampsite(slug: string): Promise<CampsiteLookup> {
  "use cache"
  cacheLife("minutes")
  cacheTag(campsiteTag(slug))
  return loadCampsiteBySlug(slug)
}

/**
 * Detay (Next `use cache`, ~dakikalar; slug başına etiketli). Girdi önce doğrulanıp küçük harfe çevrilir,
 * böylece rastgele dizilerle önbellek şişirilemez. Geçersiz slug önbelleğe hiç girmez.
 */
export async function getCampsiteBySlug(slug: string): Promise<CampsiteLookup> {
  const s = slug.trim().toLowerCase()
  if (!s || s.length > 200 || !SLUG_RE.test(s)) return { type: "notFound" }
  return cachedCampsite(s)
}

// ---------------------------------------------------------------------------
// Üye katkı özeti (hesap sayfası)
// ---------------------------------------------------------------------------

export type UserContributionCounts = { reviews: number; photos: number; topics: number; posts: number; favorites: number; stayed: number }

/** Yalnızca YAYINDAKİ içerik; favori/kamp yaptım yalnızca YAYINDAKİ kamplar için sayılır. Konu açılış gönderisi `posts`a dahil DEĞİL. */
export async function getUserContributionCounts(userId: string): Promise<UserContributionCounts> {
  const rows = await prisma.$queryRaw<{ reviews: bigint; photos: bigint; topics: bigint; posts: bigint; favorites: bigint; stayed: bigint }[]>`
    SELECT
      (SELECT count(*) FROM "Review" x WHERE x."authorId" = ${userId} AND x."status" = 'PUBLISHED') AS reviews,
      (SELECT count(*) FROM "Photo" x WHERE x."uploaderId" = ${userId} AND x."status" = 'PUBLISHED') AS photos,
      (SELECT count(*) FROM "ForumTopic" x WHERE x."authorId" = ${userId} AND x."status" = 'PUBLISHED') AS topics,
      (SELECT count(*) FROM "ForumPost" x JOIN "ForumTopic" t ON t."id" = x."topicId"
         WHERE x."authorId" = ${userId} AND x."status" = 'PUBLISHED' AND t."status" = 'PUBLISHED' AND x."isFirstPost" = false) AS posts,
      (SELECT count(*) FROM "Favorite" x JOIN "Campsite" c ON c."id" = x."campsiteId"
         WHERE x."userId" = ${userId} AND x."list" = 'FAVORITE' AND c."status" = 'PUBLISHED') AS favorites,
      (SELECT count(*) FROM "CampsiteStay" x JOIN "Campsite" c ON c."id" = x."campsiteId"
         WHERE x."userId" = ${userId} AND c."status" = 'PUBLISHED') AS stayed`
  const r = rows[0]
  return {
    reviews: Number(r?.reviews ?? 0),
    photos: Number(r?.photos ?? 0),
    topics: Number(r?.topics ?? 0),
    posts: Number(r?.posts ?? 0),
    favorites: Number(r?.favorites ?? 0),
    stayed: Number(r?.stayed ?? 0),
  }
}

/** "Kamp yaptım" dediği ama yorum yazmadığı (yayında ya da gizli, herhangi bir yorumu olmayan) yayındaki kamplar; en yeni işaret önce. */
export async function listStayedWithoutReview(userId: string, limit = 5): Promise<Array<{ slug: string; title: string }>> {
  const rows = await prisma.$queryRaw<{ slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; distName: string | null; provName: string | null }[]>`
    SELECT c."slug", c."name", c."kind"::text AS "kind", d."name" AS "distName", p."name" AS "provName"
    FROM "CampsiteStay" m
    JOIN "Campsite" c ON c."id" = m."campsiteId" AND c."status" = 'PUBLISHED'
    LEFT JOIN "Province" p ON p."id" = c."provinceId"
    LEFT JOIN "District" d ON d."id" = c."districtId"
    WHERE m."userId" = ${userId}
      AND NOT EXISTS (SELECT 1 FROM "Review" r WHERE r."campsiteId" = c."id" AND r."authorId" = ${userId} AND r."status" <> 'DELETED')
    ORDER BY m."createdAt" DESC, c."id" ASC
    LIMIT ${Math.max(1, Math.min(Math.trunc(limit) || 5, 50))}`
  return rows.map((r) => ({
    slug: r.slug,
    title: campTitle({ name: r.name, kind: r.kind, district: r.distName ? { name: r.distName } : null, province: r.provName ? { name: r.provName } : null }).title,
  }))
}
