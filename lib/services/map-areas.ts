import "server-only"
import type { FeatureCollection, MultiPolygon } from "geojson"

import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { REGIONS } from "@/lib/geo/regions"

/** Harita sınır çizgileri: bölgeler (illerin birleşimi), tek il, tek ilçe. Sadeleştirilmiş; yalnızca çizim için. */
export type AreaProps = { slug: string; name: string; bbox: [number, number, number, number]; label: [number, number] }
export type AreasFC = FeatureCollection<MultiPolygon, AreaProps>

type Row = { slug: string; name: string; geo: string | null; w: number; s: number; e: number; n: number; lx: number; ly: number }

/**
 * `areas(slug, name, g)` satırlarını sadeleştirir: küçük adacıklar (minArea derece²) ve iç boşluklar atılır.
 * En büyük parça her zaman kalır; bbox sadeleşmiş çizimden hesaplanır.
 */
async function query(areas: Prisma.Sql, tolerance: number, minArea: number): Promise<AreasFC> {
  const rows = await prisma.$queryRaw<Row[]>(Prisma.sql`
    WITH areas AS (${areas}),
    parts AS (
      SELECT a.slug, a.name, ST_MakePolygon(ST_ExteriorRing(d.geom)) AS g,
             ST_Area(d.geom) AS size, row_number() OVER (PARTITION BY a.slug ORDER BY ST_Area(d.geom) DESC) AS rn
      FROM areas a, LATERAL ST_Dump(a.g) d
    ),
    merged AS (
      SELECT slug, name, ST_Multi(ST_SimplifyPreserveTopology(ST_Collect(g), ${tolerance}::float8)) AS g,
             ST_PointOnSurface((array_agg(g ORDER BY size DESC))[1]) AS p
      FROM parts WHERE rn = 1 OR size >= ${minArea}::float8 GROUP BY slug, name
    )
    SELECT slug, name, ST_AsGeoJSON(g, 4) AS geo,
           ST_XMin(g) AS w, ST_YMin(g) AS s, ST_XMax(g) AS e, ST_YMax(g) AS n, ST_X(p) AS lx, ST_Y(p) AS ly
    FROM merged ORDER BY slug`)
  return {
    type: "FeatureCollection",
    features: rows.flatMap((r) =>
      r.geo
        ? [{ type: "Feature" as const, geometry: JSON.parse(r.geo) as MultiPolygon, properties: { slug: r.slug, name: r.name, bbox: [r.w, r.s, r.e, r.n] as AreaProps["bbox"], label: [r.lx, r.ly] as AreaProps["label"] } }]
        : [],
    ),
  }
}

// Sınırlar yalnızca `import:boundaries` ile değişir: işlem ömrü boyunca bellekte kalır (boş sonuç ve hata tutulmaz).
const cache = new Map<string, Promise<AreasFC>>()
const MAX_CACHED = 300

function cached(key: string, load: () => Promise<AreasFC>): Promise<AreasFC> {
  const hit = cache.get(key)
  if (hit) return hit
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string)
  const p = load()
  cache.set(key, p)
  const drop = () => {
    if (cache.get(key) === p) cache.delete(key)
  }
  p.then((fc) => {
    if (fc.features.length === 0) drop()
  }, drop)
  return p
}

export function getRegionAreas(): Promise<AreasFC> {
  return cached("bolgeler", () => {
    const map = Prisma.join(REGIONS.flatMap((r) => r.provinces.map((p) => Prisma.sql`(${p}::text, ${r.slug}::text, ${r.name}::text)`)))
    return query(
      Prisma.sql`SELECT m.slug, m.name, ST_Union(p."geom") AS g FROM (VALUES ${map}) AS m(il, slug, name) JOIN "Province" p ON p."slug" = m.il WHERE p."geom" IS NOT NULL GROUP BY m.slug, m.name`,
      0.008,
      0.002,
    )
  })
}

export function getProvinceArea(il: string): Promise<AreasFC> {
  return cached(`il:${il}`, () =>
    query(Prisma.sql`SELECT p."slug" AS slug, p."name" AS name, p."geom" AS g FROM "Province" p WHERE p."slug" = ${il} AND p."geom" IS NOT NULL`, 0.002, 0.0002),
  )
}

export function getDistrictArea(il: string, ilce: string): Promise<AreasFC> {
  return cached(`ilce:${il}/${ilce}`, () =>
    query(
      Prisma.sql`SELECT d."slug" AS slug, d."name" AS name, d."geom" AS g FROM "District" d JOIN "Province" p ON p."id" = d."provinceId" WHERE p."slug" = ${il} AND d."slug" = ${ilce} AND d."geom" IS NOT NULL`,
      0.001,
      0.00005,
    ),
  )
}
