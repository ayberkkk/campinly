import "server-only"

import { z } from "zod"

import { Prisma, prisma } from "@/lib/db"
import { TURKEY_BOUNDS } from "@/lib/geo/campsites"

/** Kıyıdan az açıkta ya da sınırın hemen dışındaki nokta en yakın ile bağlanır; daha uzağı hiçbir ile sayılmaz. */
export const PROVINCE_SNAP_METERS = 30_000

export const provinceAtSchema = z.object({
  lat: z.number().min(TURKEY_BOUNDS.south).max(TURKEY_BOUNDS.north),
  lng: z.number().min(TURKEY_BOUNDS.west).max(TURKEY_BOUNDS.east),
})

/** Noktayı içeren, yoksa `maxMeters` içindeki en yakın il. Koordinat saklanmaz. */
export async function provinceAt(lat: number, lng: number, maxMeters = PROVINCE_SNAP_METERS): Promise<{ slug: string; name: string } | null> {
  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)`
  let [row] = await prisma.$queryRaw<{ slug: string; name: string }[]>(Prisma.sql`SELECT "slug", "name" FROM "Province" WHERE ST_Contains("geom", ${point}) LIMIT 1`)
  if (!row) {
    ;[row] = await prisma.$queryRaw<{ slug: string; name: string }[]>(Prisma.sql`SELECT "slug", "name" FROM "Province"
      WHERE ST_DWithin("geom"::geography, ${point}::geography, ${maxMeters}::float8)
      ORDER BY ST_Distance("geom"::geography, ${point}::geography) LIMIT 1`)
  }
  return row ?? null
}
