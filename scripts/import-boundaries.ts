import "dotenv/config"
import osmtogeojson from "osmtogeojson"
import type { Feature, Geometry } from "geojson"
import { prisma, Prisma } from "@/lib/db"
import { slugify } from "@/lib/slug"
import { nameKey, resolveProvincePlate, candidateNames } from "@/lib/osm/names"
import { loadRaw, overpassQuery, parseArgs, saveRaw, type OverpassResponse } from "@/lib/osm/overpass"

/**
 * OSM idari sınırları (admin_level=4 il, 6 ilçe) -> Province.geom / District.
 *
 *   npm run import:boundaries                  # Overpass'tan çek ve yaz
 *   npm run import:boundaries -- --save        # ham yanıtları data/cache/ altına da kaydet
 *   npm run import:boundaries -- --from-file   # data/cache/ altındaki kayıtlı yanıtlardan (ağ yok)
 *
 * Veri © OpenStreetMap katkıcıları (ODbL). İdempotent: tekrar çalıştırmak günceller.
 */

const SIMPLIFY_PROVINCE = 0.0006 // ~60 m
const SIMPLIFY_DISTRICT = 0.0003 // ~30 m
const FILES = { 4: "boundaries-admin4.json", 6: "boundaries-admin6.json" } as const

const query = (level: 4 | 6) => `[out:json][timeout:600];
area["ISO3166-1"="TR"]["admin_level"="2"]->.tr;
rel["boundary"="administrative"]["admin_level"="${level}"](area.tr);
out geom;`

type Poly = { id: number; tags: Record<string, string>; geometry: Geometry }

function toPolygons(raw: OverpassResponse): Poly[] {
  const fc = osmtogeojson(raw as never) as { features: Feature[] }
  const out: Poly[] = []
  for (const f of fc.features) {
    if (typeof f.id !== "string" || !f.id.startsWith("relation/")) continue
    if (!f.geometry || (f.geometry.type !== "Polygon" && f.geometry.type !== "MultiPolygon")) continue
    const tags = (f.properties ?? {}) as Record<string, string>
    if (tags["boundary"] !== "administrative") continue
    out.push({ id: Number(f.id.slice("relation/".length)), tags, geometry: f.geometry })
  }
  return out
}

async function getRaw(level: 4 | 6, fromFile: boolean, save: boolean): Promise<OverpassResponse> {
  if (fromFile) {
    console.log(`  admin_level=${level}: kayıttan okunuyor (${FILES[level]})`)
    return loadRaw(FILES[level])
  }
  console.log(`  admin_level=${level}: Overpass sorgusu…`)
  const t = Date.now()
  const raw = await overpassQuery(query(level), { label: `admin${level}`, timeoutMs: 10 * 60_000 })
  console.log(`    ${raw.elements.length} öğe, ${((Date.now() - t) / 1000).toFixed(0)} sn`)
  if (save) console.log(`    kaydedildi: ${await saveRaw(FILES[level], raw)}`)
  return raw
}

/** Girdi GeoJSON'u -> doğrulanmış, sadeleştirilmiş MultiPolygon SQL ifadesi. */
const geomSql = (geojson: string, tol: number) => Prisma.sql`ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SimplifyPreserveTopology(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326)), 3), ${tol})), 3))`

async function importProvinces(polys: Poly[]) {
  const rows = await prisma.province.findMany({ select: { id: true, name: true, plateCode: true } })
  const byKey = new Map(rows.map((r) => [nameKey(r.name), r.plateCode]))
  const plateToId = new Map(rows.map((r) => [r.plateCode, r.id]))
  const valid = new Set(rows.map((r) => r.plateCode))
  const matched = new Set<number>()
  const unmatched: string[] = []
  for (const p of polys) {
    const plate = resolveProvincePlate(p.tags, byKey, valid)
    if (plate === null) {
      unmatched.push(`${p.tags["name"] ?? "?"} (relation/${p.id})`)
      continue
    }
    if (matched.has(plate)) {
      // Aynı ile iki poligon (ör. deniz alanı) gelirse büyük olanı korumak yerine uyarı ver.
      console.warn(`  UYARI: plaka ${plate} için birden çok sınır; ilk korunuyor (relation/${p.id} atlandı)`)
      continue
    }
    await prisma.$executeRaw`UPDATE "Province" SET "geom" = ${geomSql(JSON.stringify(p.geometry), SIMPLIFY_PROVINCE)}, "updatedAt" = now() WHERE "id" = ${plateToId.get(plate)!}`
    matched.add(plate)
  }
  const missing = rows.filter((r) => !matched.has(r.plateCode)).map((r) => `${r.plateCode} ${r.name}`)
  console.log(`  iller: ${matched.size}/${rows.length} eşleşti`)
  if (unmatched.length) console.warn(`  eşleşmeyen OSM sınırları: ${unmatched.join(", ")}`)
  if (missing.length) console.warn(`  sınırı gelmeyen iller: ${missing.join(", ")}`)
  return { matched: matched.size, unmatched, missing }
}

async function importDistricts(polys: Poly[]) {
  // Geçici tablo bağlantıya özeldir: tek bir interaktif transaction (tek bağlantı) içinde çalış.
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE _bnd_district (osm_id bigint PRIMARY KEY, name text NOT NULL, geom geometry(MultiPolygon,4326)) ON COMMIT DROP`
      let loaded = 0
      for (const p of polys) {
        const name = candidateNames(p.tags)[0]
        if (!name) continue
        await tx.$executeRaw`INSERT INTO _bnd_district (osm_id, name, geom) VALUES (${p.id}, ${name}, ${geomSql(JSON.stringify(p.geometry), SIMPLIFY_DISTRICT)}) ON CONFLICT (osm_id) DO NOTHING`
        loaded++
      }
      // İlçe -> il: temsilci nokta hangi ilde; olmazsa en yakın il (<=10 km).
      const assigned = await tx.$queryRaw<{ osm_id: bigint; name: string; provinceId: string | null; via: string }[]>`
        SELECT d.osm_id, d.name,
          COALESCE(c."id", n."id") AS "provinceId",
          CASE WHEN c."id" IS NOT NULL THEN 'contains' WHEN n."id" IS NOT NULL THEN 'nearest' ELSE 'none' END AS via
        FROM _bnd_district d
        LEFT JOIN LATERAL (SELECT p."id" FROM "Province" p WHERE p."geom" IS NOT NULL AND ST_Contains(p."geom", ST_PointOnSurface(d.geom)) LIMIT 1) c ON true
        LEFT JOIN LATERAL (SELECT p."id" FROM "Province" p WHERE p."geom" IS NOT NULL AND c."id" IS NULL
            AND ST_DWithin(p."geom"::geography, ST_PointOnSurface(d.geom)::geography, 10000)
            ORDER BY p."geom" <-> ST_PointOnSurface(d.geom) LIMIT 1) n ON true
        ORDER BY d.osm_id`
      const claimed = new Map<string, Set<string>>() // bu çalışmada il başına alınan slug'lar
      let upserted = 0
      const noProvince: string[] = []
      for (const a of assigned) {
        if (!a.provinceId) {
          noProvince.push(`${a.name} (relation/${a.osm_id})`)
          continue
        }
        const set = claimed.get(a.provinceId) ?? claimed.set(a.provinceId, new Set()).get(a.provinceId)!
        const base = slugify(a.name) || "ilce"
        // Aynı ilde aynı slug'lı ikinci ilçe: osm_id ile ayır (deterministik, tekrar çalıştırmada aynı).
        const slug = set.has(base) ? `${base}-${a.osm_id}` : base
        set.add(slug)
        const row = await tx.district.upsert({
          where: { provinceId_slug: { provinceId: a.provinceId, slug } },
          create: { provinceId: a.provinceId, name: a.name, slug },
          update: { name: a.name },
          select: { id: true },
        })
        await tx.$executeRaw`UPDATE "District" SET "geom" = (SELECT geom FROM _bnd_district WHERE osm_id = ${a.osm_id}), "updatedAt" = now() WHERE "id" = ${row.id}`
        upserted++
      }
      console.log(`  ilçeler: ${upserted}/${loaded} yazıldı (il ataması: ${assigned.filter((a) => a.via === "contains").length} içinde, ${assigned.filter((a) => a.via === "nearest").length} en yakın)`)
      if (noProvince.length) console.warn(`  ile atanamayan ilçeler: ${noProvince.join(", ")}`)
      return { upserted, loaded, noProvince }
    },
    { timeout: 15 * 60_000, maxWait: 30_000 },
  )
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2))
  const fromFile = flags.has("from-file")
  const save = flags.has("save")
  console.log("Sınır içe aktarma (OSM, ODbL)…")
  const prov = toPolygons(await getRaw(4, fromFile, save))
  console.log(`  il poligonları: ${prov.length}`)
  const r = await importProvinces(prov)
  const dist = toPolygons(await getRaw(6, fromFile, save))
  console.log(`  ilçe poligonları: ${dist.length}`)
  const d = await importDistricts(dist)
  const [{ n }] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM "Province" WHERE "geom" IS NOT NULL`
  console.log(`Tamam: ${Number(n)} ilde geom, ${d.upserted} ilçe. (eşleşmeyen il sınırı: ${r.unmatched.length})`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
