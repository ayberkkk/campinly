import "server-only"

import { Prisma, prisma } from "@/lib/db"
import { COVER_LATERAL, FROM, toListItem, type CampsiteListItem, type ListRow } from "@/lib/services/campsites"
import type { RouteQuery } from "./route-params"

/**
 * Rota planlayıcı: il referans noktaları (il alanının `ST_PointOnSurface` noktası) arasındaki kuş uçuşu hattın
 * koridorunda kalan yayındaki kamplar. Yalnızca kendi PostGIS verimiz; yol ağı ya da dış servis yok.
 */
export const ROUTE_LIMIT = 1000

export type RoutePoint = { slug: string; name: string; lat: number; lng: number }
export type RouteCamp = { item: CampsiteListItem; alongKm: number; offKm: number }
export type RoutePlan = {
  points: RoutePoint[]
  totalKm: number
  /** Büyük daire hattı, [lng, lat] (çizim için) */
  line: [number, number][]
  camps: RouteCamp[]
  /** ROUTE_LIMIT aşıldı: yalnızca hattın başından itibaren ilk kayıtlar */
  truncated: boolean
}

export async function listRouteProvinces(): Promise<{ name: string; slug: string }[]> {
  const rows = await prisma.$queryRaw<{ name: string; slug: string }[]>`
    SELECT "name", "slug" FROM "Province" WHERE "geom" IS NOT NULL`
  return rows.sort((a, b) => a.name.localeCompare(b.name, "tr"))
}

/** İllerden biri bilinmiyorsa (ya da sınırı yoksa) `null`. */
export async function planRoute(q: RouteQuery): Promise<RoutePlan | null> {
  const slugs = q.via ? [q.from, q.via, q.to] : [q.from, q.to]
  const found = await prisma.$queryRaw<RoutePoint[]>(Prisma.sql`
    SELECT "slug", "name", ST_X(pt) AS lng, ST_Y(pt) AS lat
    FROM (SELECT "slug", "name", ST_PointOnSurface("geom") AS pt FROM "Province" WHERE "slug" = ANY(${slugs}) AND "geom" IS NOT NULL) x`)
  const points = slugs.flatMap((s) => found.find((p) => p.slug === s) ?? [])
  if (points.length !== slugs.length) return null

  const vertices = Prisma.join(points.map((p) => Prisma.sql`ST_SetSRID(ST_MakePoint(${p.lng}::float8, ${p.lat}::float8), 4326)`))
  // Hat 10 km'de bir bölünür (büyük daire); izdüşüm 3857'de (yerel açı korunur), uzunluklar geography ile ölçülür.
  const route = Prisma.sql`SELECT g AS geog, ST_Transform(g::geometry, 3857) AS merc
    FROM (SELECT ST_Segmentize(ST_MakeLine(ARRAY[${vertices}])::geography, 10000) AS g) s`

  const where: Prisma.Sql[] = [Prisma.sql`c."status" = 'PUBLISHED'`, Prisma.sql`ST_DWithin(c."location", r.geog, ${q.widthKm * 1000})`]
  if (q.tents) where.push(Prisma.sql`c."tentsAllowed" = true`)
  if (q.caravans) where.push(Prisma.sql`c."caravansAllowed" = true`)
  if (q.free) where.push(Prisma.sql`c."fee" = 'FREE'::"FeeType"`)

  const [meta, rows] = await Promise.all([
    prisma.$queryRaw<{ totalM: number; line: string }[]>(
      Prisma.sql`SELECT ST_Length(geog) AS "totalM", ST_AsGeoJSON(geog::geometry, 4) AS line FROM (${route}) r`,
    ),
    prisma.$queryRaw<(ListRow & { alongM: number; offM: number })[]>(
      Prisma.sql`WITH r AS MATERIALIZED (${route})
        SELECT c."id", c."slug", c."name", c."kind"::text AS "kind",
          ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng,
          c."fee"::text AS "fee", c."hasWater", c."hasElectricity", c."hasShower", c."hasToilet", c."petsAllowed", c."nearSea", c."forested",
          c."tentsAllowed", c."caravansAllowed", c."ratingAvg", c."ratingCount", c."reviewCount", c."stayCount",
          p."name" AS "provName", p."slug" AS "provSlug", d."name" AS "distName", d."slug" AS "distSlug",
          NULL::float8 AS "distanceM",
          ph."storageKey" AS "photoKey", ph."variants" AS "photoVariants",
          ST_Length(ST_Transform(ST_LineSubstring(r.merc, 0, ST_LineLocatePoint(r.merc, ST_Transform(c."location"::geometry, 3857))), 4326)::geography) AS "alongM",
          ST_Distance(c."location", r.geog) AS "offM"
        ${FROM}
        CROSS JOIN r
        ${COVER_LATERAL}
        WHERE ${Prisma.join(where, " AND ")}
        ORDER BY "alongM" ASC, "offM" ASC, c."id" ASC
        LIMIT ${ROUTE_LIMIT + 1}`,
    ),
  ])

  const km = (m: number) => Math.round(m / 100) / 10
  return {
    points,
    totalKm: km(meta[0]!.totalM),
    line: (JSON.parse(meta[0]!.line) as { coordinates: [number, number][] }).coordinates,
    camps: rows.slice(0, ROUTE_LIMIT).map((r) => ({ item: toListItem(r), alongKm: km(r.alongM), offKm: km(r.offM) })),
    truncated: rows.length > ROUTE_LIMIT,
  }
}
