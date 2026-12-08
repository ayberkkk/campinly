import { Prisma, prisma } from "@/lib/db"

export type AdminAssignment = { provinceId: string | null; provinceSlug: string | null; districtId: string | null }

/**
 * Toplu il/ilçe ataması (PLAN §3): il = ST_Contains, yoksa en yakın il (<= 5 km); ilçe = aynı il içinde
 * ST_Contains, yoksa en yakın ilçe (<= 2 km). Sınırlar basitleştirildiği için kıyıdaki noktalar için yedek gerekir.
 * Tek sorguda tüm noktalar; kamp başına sorgu yok.
 */
export async function lookupAdmin(
  client: Prisma.TransactionClient | typeof prisma,
  pts: { key: string; lat: number; lng: number }[],
): Promise<Map<string, AdminAssignment>> {
  const out = new Map<string, AdminAssignment>()
  if (!pts.length) return out
  // Toplu: tek sorguda tüm noktalar. İl: ST_Contains; yoksa en yakın il (<=5 km). İlçe: aynı il içinde, yoksa <=2 km.
  const rows = await client.$queryRaw<{ k: string; provinceId: string | null; provinceSlug: string | null; districtId: string | null }[]>(
    Prisma.sql`WITH pts AS (
        SELECT t.k, ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326) AS g
        FROM unnest(${pts.map((p) => p.key)}::text[], ${pts.map((p) => p.lat)}::float8[], ${pts.map((p) => p.lng)}::float8[]) AS t(k, lat, lng))
      SELECT pts.k, pr."id" AS "provinceId", pr."slug" AS "provinceSlug", di."id" AS "districtId"
      FROM pts
      LEFT JOIN LATERAL (
        SELECT p."id", p."slug" FROM "Province" p WHERE p."geom" IS NOT NULL
          AND (ST_Contains(p."geom", pts.g) OR ST_DWithin(p."geom"::geography, pts.g::geography, 5000))
        ORDER BY ST_Contains(p."geom", pts.g) DESC, p."geom" <-> pts.g LIMIT 1) pr ON true
      LEFT JOIN LATERAL (
        SELECT d."id" FROM "District" d WHERE d."provinceId" = pr."id" AND d."geom" IS NOT NULL
          AND (ST_Contains(d."geom", pts.g) OR ST_DWithin(d."geom"::geography, pts.g::geography, 2000))
        ORDER BY ST_Contains(d."geom", pts.g) DESC, d."geom" <-> pts.g LIMIT 1) di ON true`,
  )
  for (const r of rows) out.set(r.k, { provinceId: r.provinceId, provinceSlug: r.provinceSlug, districtId: r.districtId })
  return out
}
