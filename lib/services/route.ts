import "server-only"

import { Prisma, prisma } from "@/lib/db"
import { COVER_LATERAL, FROM, toListItem, type CampsiteListItem, type ListRow } from "@/lib/services/campsites"
import { DEFAULT_ROUTE_WIDTH, type RouteQuery } from "./route-params"
import { ROUTE_SUGGESTIONS, type RouteSuggestion } from "./route-suggestions"

/**
 * Rota planlayıcı: il referans noktaları (il alanının `ST_PointOnSurface` noktası) arasındaki kuş uçuşu hattın
 * koridorunda kalan yayındaki kamplar. Yalnızca kendi PostGIS verimiz; yol ağı ya da dış servis yok.
 */
export const ROUTE_LIMIT = 1000

export type RoutePoint = { slug: string; name: string; lat: number; lng: number }
/** `note`: kaynaklı "Bu alan hakkında" notunun ilk maddesi (açıklama "•" ile başlıyorsa). */
export type RouteCamp = { item: CampsiteListItem; alongKm: number; offKm: number; note: string | null }
export type RouteProvince = { name: string; slug: string; count: number }
export type Corridor = { type: "Polygon"; coordinates: number[][][] } | { type: "MultiPolygon"; coordinates: number[][][][] }
export type RouteSuggestionStats = RouteSuggestion & { names: string[]; totalKm: number; count: number; line: [number, number][] }
export type RoutePlan = {
  points: RoutePoint[]
  totalKm: number
  /** Büyük daire hattı, [lng, lat] (çizim için) */
  line: [number, number][]
  /** Seçilen genişlikteki koridor bandı (harita için, sadeleştirilmiş) */
  corridor: Corridor
  camps: RouteCamp[]
  /** ROUTE_LIMIT aşıldı: yalnızca hattın başından itibaren ilk kayıtlar */
  truncated: boolean
}

/** 81 il, Türkçe sırayla; `count`: ildeki yayındaki kamp sayısı (tek sorgu). */
export async function listRouteProvinces(): Promise<RouteProvince[]> {
  const rows = await prisma.$queryRaw<{ name: string; slug: string; n: bigint }[]>`
    SELECT p."name", p."slug", count(c."id") AS n FROM "Province" p
    LEFT JOIN "Campsite" c ON c."provinceId" = p."id" AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
    WHERE p."geom" IS NOT NULL GROUP BY p."id"`
  return rows.map((r) => ({ name: r.name, slug: r.slug, count: Number(r.n) })).sort((a, b) => a.name.localeCompare(b.name, "tr"))
}

async function referencePoints(slugs: string[]) {
  return prisma.$queryRaw<RoutePoint[]>(Prisma.sql`
    SELECT "slug", "name", ST_X(pt) AS lng, ST_Y(pt) AS lat
    FROM (SELECT "slug", "name", ST_PointOnSurface("geom") AS pt FROM "Province" WHERE "slug" = ANY(${slugs}) AND "geom" IS NOT NULL) x`)
}

/** Hat 10 km'de bir bölünür (büyük daire); izdüşüm 3857'de (yerel açı korunur), uzunluklar geography ile ölçülür. */
function routeSql(points: RoutePoint[]) {
  const vertices = Prisma.join(points.map((p) => Prisma.sql`ST_SetSRID(ST_MakePoint(${p.lng}::float8, ${p.lat}::float8), 4326)`))
  return Prisma.sql`SELECT g AS geog, ST_Transform(g::geometry, 3857) AS merc
    FROM (SELECT ST_Segmentize(ST_MakeLine(ARRAY[${vertices}])::geography, 10000) AS g) s`
}

const km = (m: number) => Math.round(m / 100) / 10

async function measureRoute(route: Prisma.Sql) {
  const [meta] = await prisma.$queryRaw<{ totalM: number; line: string }[]>(
    Prisma.sql`SELECT ST_Length(geog) AS "totalM", ST_AsGeoJSON(geog::geometry, 4) AS line FROM (${route}) r`,
  )
  return { totalKm: km(meta!.totalM), line: (JSON.parse(meta!.line) as { coordinates: [number, number][] }).coordinates }
}

/**
 * Koridor bandı. Uzun hattı tek parça `ST_Buffer(geography)` ile tamponlamak Mercator'a düşüp genişliği bozabilir;
 * 50 km'lik parçalar ayrı ayrı (yerel izdüşümde) tamponlanıp birleştirilir.
 */
async function corridorOf(route: Prisma.Sql, widthKm: number): Promise<Corridor> {
  const [row] = await prisma.$queryRaw<{ area: string }[]>(Prisma.sql`
    WITH r AS (${route}), s AS (SELECT (ST_DumpSegments(ST_Segmentize(geog, 50000)::geometry)).geom AS g FROM r)
    SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(ST_Union(ST_Buffer(g::geography, ${widthKm * 1000}::float8, 'quad_segs=6')::geometry), 0.004), 4) AS area FROM s`)
  return JSON.parse(row!.area) as Corridor
}

/** Önerilen rotalar: her biri için gerçek kamp sayısı (varsayılan genişlik, süzgeçsiz) ve kuş uçuşu uzunluk. */
export async function listRouteSuggestions(): Promise<RouteSuggestionStats[]> {
  const found = await referencePoints([...new Set(ROUTE_SUGGESTIONS.flatMap((s) => [s.from, s.via ?? s.from, s.to]))])
  const out: RouteSuggestionStats[] = []
  // Sırayla: saatte bir çalışır, bağlantı havuzunu doldurmasın
  for (const s of ROUTE_SUGGESTIONS) {
    const points = [s.from, s.via, s.to].flatMap((slug) => found.find((p) => p.slug === slug) ?? [])
    if (points.length !== (s.via ? 3 : 2)) continue
    const route = routeSql(points)
    const [meta, rows] = await Promise.all([
      measureRoute(route),
      prisma.$queryRaw<{ n: bigint }[]>(
        Prisma.sql`WITH r AS (${route}) SELECT count(*) AS n FROM "Campsite" c, r WHERE c."status" = 'PUBLISHED' AND ST_DWithin(c."location", r.geog, ${DEFAULT_ROUTE_WIDTH * 1000})`,
      ),
    ])
    // Kart çizimi için seyreltilmiş hat
    const step = Math.max(1, Math.floor(meta.line.length / 24))
    const line = meta.line.filter((_, i) => i % step === 0 || i === meta.line.length - 1)
    out.push({ ...s, names: points.map((p) => p.name), totalKm: meta.totalKm, count: Number(rows[0]?.n ?? 0), line })
  }
  return out
}

/** `planRouteDays` ve arayüzün kullandığı ad. */
export type RouteResult = RoutePlan

/** İllerden biri bilinmiyorsa (ya da sınırı yoksa) `null`. */
export async function planRoute(q: RouteQuery): Promise<RoutePlan | null> {
  const slugs = q.via ? [q.from, q.via, q.to] : [q.from, q.to]
  const found = await referencePoints(slugs)
  const points = slugs.flatMap((s) => found.find((p) => p.slug === s) ?? [])
  if (points.length !== slugs.length) return null

  const route = routeSql(points)

  const where: Prisma.Sql[] = [Prisma.sql`c."status" = 'PUBLISHED'`, Prisma.sql`ST_DWithin(c."location", r.geog, ${q.widthKm * 1000})`]
  if (q.tents) where.push(Prisma.sql`c."tentsAllowed" = true`)
  if (q.caravans) where.push(Prisma.sql`c."caravansAllowed" = true`)
  if (q.free) where.push(Prisma.sql`c."fee" = 'FREE'::"FeeType"`)

  const [meta, corridor, rows] = await Promise.all([
    measureRoute(route),
    corridorOf(route, q.widthKm),
    prisma.$queryRaw<(ListRow & { alongM: number; offM: number; note: string | null })[]>(
      Prisma.sql`WITH r AS MATERIALIZED (${route})
        SELECT c."id", c."slug", c."name", c."kind"::text AS "kind",
          ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng,
          c."fee"::text AS "fee", c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."nearSea", c."forested",
          c."tentsAllowed", c."caravansAllowed", c."ratingAvg", c."ratingCount", c."reviewCount", c."stayCount",
          p."name" AS "provName", p."slug" AS "provSlug", d."name" AS "distName", d."slug" AS "distSlug",
          NULL::float8 AS "distanceM",
          ph."storageKey" AS "photoKey", ph."variants" AS "photoVariants",
          ST_Length(ST_Transform(ST_LineSubstring(r.merc, 0, ST_LineLocatePoint(r.merc, ST_Transform(c."location"::geometry, 3857))), 4326)::geography) AS "alongM",
          ST_Distance(c."location", r.geog) AS "offM",
          substring(c."description" from '^•[^\\r\\n]*') AS "note"
        ${FROM}
        CROSS JOIN r
        ${COVER_LATERAL}
        WHERE ${Prisma.join(where, " AND ")}
        ORDER BY "alongM" ASC, "offM" ASC, c."id" ASC
        LIMIT ${ROUTE_LIMIT + 1}`,
    ),
  ])

  return {
    points,
    totalKm: meta.totalKm,
    line: meta.line,
    corridor,
    camps: rows.slice(0, ROUTE_LIMIT).map((r) => ({ item: toListItem(r), alongKm: km(r.alongM), offKm: km(r.offM), note: r.note?.replace(/^•\s*/, "") || null })),
    truncated: rows.length > ROUTE_LIMIT,
  }
}
