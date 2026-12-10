import { Prisma, prisma } from "@/lib/db"

/**
 * Mükerrer aday sorgusu (PLAN §3.6): 200 m içinde ve isim benzerliği > 0.4 olan çiftler.
 * Otomatik birleştirme YOK; yalnızca rapor (admin "birleştir" ekranı aşama f).
 * Türkçe harfler benzerlikten önce ASCII'ye indirilir (Çıralı ~ Ciralı).
 */
export type DuplicateCandidate = {
  aId: string
  aSlug: string
  aName: string
  aSource: string
  bId: string
  bSlug: string
  bName: string
  bSource: string
  distanceM: number
  similarity: number
}

const norm = (col: string) => Prisma.raw(`lower(translate(${col}, 'İIıÇçĞğÖöŞşÜüÂâÎî', 'iiiccggoossuuaaii'))`)

export async function findDuplicateCandidates(
  opts: { radiusM?: number; minSimilarity?: number; limit?: number; onlyIds?: string[]; /** Yönetim listesi: yalnızca iki ucu da YAYINDA olan ve "farklı yerler" denmemiş çiftler (limitten ÖNCE süzülür). */ adminQueue?: boolean } = {},
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<DuplicateCandidate[]> {
  const radiusM = Math.min(Math.max(opts.radiusM ?? 200, 1), 5000)
  const minSim = Math.min(Math.max(opts.minSimilarity ?? 0.4, 0), 1)
  const limit = Math.min(Math.max(opts.limit ?? 500, 1), 5000)
  const only = opts.onlyIds?.length ? Prisma.sql`AND (a."id" = ANY(${opts.onlyIds}) OR b."id" = ANY(${opts.onlyIds}))` : Prisma.empty
  const queue = opts.adminQueue
    ? Prisma.sql`AND a."status" = 'PUBLISHED' AND b."status" = 'PUBLISHED' AND NOT EXISTS (SELECT 1 FROM "DuplicateDismissal" dd WHERE dd."aId" = a."id" AND dd."bId" = b."id")`
    : Prisma.empty
  const rows = await client.$queryRaw<(Omit<DuplicateCandidate, "distanceM" | "similarity"> & { distanceM: number; similarity: number })[]>(
    Prisma.sql`SELECT a."id" AS "aId", a."slug" AS "aSlug", a."name" AS "aName", a."source"::text AS "aSource",
             b."id" AS "bId", b."slug" AS "bSlug", b."name" AS "bName", b."source"::text AS "bSource",
             ST_Distance(a."location", b."location") AS "distanceM",
             similarity(${norm('a."name"')}, ${norm('b."name"')}) AS "similarity"
      FROM "Campsite" a
      JOIN "Campsite" b ON a."id" < b."id" AND ST_DWithin(a."location", b."location", ${radiusM})
      WHERE a."status" IN ('PUBLISHED','PENDING') AND b."status" IN ('PUBLISHED','PENDING')
        AND a."location" IS NOT NULL AND b."location" IS NOT NULL
        AND similarity(${norm('a."name"')}, ${norm('b."name"')}) > ${minSim}
        ${only}
        ${queue}
      ORDER BY "similarity" DESC, "distanceM" ASC
      LIMIT ${limit}`,
  )
  return rows.map((r) => ({ ...r, distanceM: Math.round(r.distanceM), similarity: Math.round(r.similarity * 100) / 100 }))
}
