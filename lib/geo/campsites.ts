import { Prisma, prisma } from "@/lib/db"

/**
 * Tipli PostGIS raw SQL yardımcıları. Prisma `Unsupported(geography)` kolonlarına
 * dokunamadığı için konumla ilgili tüm okuma/yazmalar buradan geçer.
 * Tüm girdiler parametrelidir (Prisma.sql); string birleştirme YOK.
 *
 * Koordinat sırası dışarıda hep (lat, lng); PostGIS içinde ST_MakePoint(lng, lat).
 */

export type LatLng = { lat: number; lng: number }

export type NearbyCampsite = {
  id: string
  slug: string
  name: string
  lat: number
  lng: number
  distanceM: number
}

export type BboxCampsite = {
  id: string
  slug: string
  name: string
  lat: number
  lng: number
  ratingAvg: number
  ratingCount: number
}

export type Bbox = { west: number; south: number; east: number; north: number }

/** Türkiye'nin kaba sınırları (yanlış koordinat girişini yakalamak için). */
export const TURKEY_BOUNDS: Bbox = { west: 25.5, south: 35.7, east: 45.0, north: 42.3 }

export function assertValidLatLng({ lat, lng }: LatLng): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new RangeError(`Geçersiz koordinat: ${lat},${lng}`)
  }
}

/** Kampın konumunu ayarlar (geography(Point,4326)). */
export async function setCampsiteLocation(
  campsiteId: string,
  { lat, lng }: LatLng,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  assertValidLatLng({ lat, lng })
  await client.$executeRaw(
    Prisma.sql`UPDATE "Campsite"
      SET "location" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
      WHERE "id" = ${campsiteId}`,
  )
}

/** Verilen kampların koordinatlarını döndürür (konumu olmayanlar atlanır). */
export async function getCampsiteCoords(
  ids: string[],
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<Map<string, LatLng>> {
  if (ids.length === 0) return new Map()
  const rows = await client.$queryRaw<{ id: string; lat: number; lng: number }[]>(
    Prisma.sql`SELECT "id", ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng
      FROM "Campsite" WHERE "id" IN (${Prisma.join(ids)}) AND "location" IS NOT NULL`,
  )
  return new Map(rows.map((r) => [r.id, { lat: r.lat, lng: r.lng }]))
}

/**
 * Yakınımdaki kamplar: yalnızca PUBLISHED, yarıçap (km) içinde, mesafeye göre sıralı
 * (GIST KNN `<->`). Mesafe metre cinsinden.
 */
export async function nearbyCampsites(
  lat: number,
  lng: number,
  radiusKm: number,
  limit = 20,
): Promise<NearbyCampsite[]> {
  assertValidLatLng({ lat, lng })
  const radiusM = Math.max(0, radiusKm) * 1000
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 200)
  return prisma.$queryRaw<NearbyCampsite[]>(
    Prisma.sql`WITH q AS (SELECT ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography AS p)
      SELECT c."id", c."slug", c."name",
             ST_Y(c."location"::geometry) AS lat,
             ST_X(c."location"::geometry) AS lng,
             ST_Distance(c."location", q.p) AS "distanceM"
      FROM "Campsite" c, q
      WHERE c."status" = 'PUBLISHED'
        AND c."location" IS NOT NULL
        AND ST_DWithin(c."location", q.p, ${radiusM})
      ORDER BY c."location" <-> q.p
      LIMIT ${safeLimit}`,
  )
}

/**
 * Sınır kutusu (harita görünümü) sorgusu: yalnızca PUBLISHED.
 * `&&` operatörü GIST indeksini kullanır.
 */
export async function campsitesInBbox(bbox: Bbox, limit = 2000): Promise<BboxCampsite[]> {
  const { west, south, east, north } = bbox
  assertValidLatLng({ lat: south, lng: west })
  assertValidLatLng({ lat: north, lng: east })
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 10000)
  return prisma.$queryRaw<BboxCampsite[]>(
    Prisma.sql`SELECT c."id", c."slug", c."name",
             ST_Y(c."location"::geometry) AS lat,
             ST_X(c."location"::geometry) AS lng,
             c."ratingAvg" AS "ratingAvg", c."ratingCount" AS "ratingCount"
      FROM "Campsite" c
      WHERE c."status" = 'PUBLISHED'
        AND c."location" IS NOT NULL
        AND c."location" && ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography
        AND c."location"::geometry && ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)
      LIMIT ${safeLimit}`,
  )
}
