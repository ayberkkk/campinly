import "dotenv/config"
import osmtogeojson from "osmtogeojson"
import type { Feature } from "geojson"
import { prisma, Prisma } from "@/lib/db"
import { slugify } from "@/lib/slug"
import { findDuplicateCandidates } from "@/lib/geo/duplicates"
import { lookupAdmin } from "@/lib/geo/admin"
import { allocateSlug, diffMapped, isLocked, stableStringify } from "@/lib/osm/diff"
import { mapOsmTags, skipReason, type MappedCampsite, type OsmTags } from "@/lib/osm/tags"
import { CACHE_FILES, COAST_QUERY, COAST_RADIUS_M, FOREST_QUERY, FOREST_RADIUS_M, CAMPS_QUERY, WOOD_QUERY } from "@/lib/osm/queries"
import { loadRaw, overpassQuery, parseArgs, saveRaw, OVERPASS_URL, type OverpassElement, type OverpassResponse } from "@/lib/osm/overpass"

/**
 * OSM kamp alanı içe aktarma (docs/PLAN.md §3).
 *
 *   npm run import:osm                       # Overpass'tan çek, yaz
 *   npm run import:osm -- --save             # ham yanıtları data/cache/ altına da kaydet
 *   npm run import:osm -- --from-file        # data/cache/ altındaki kayıtlardan (ağ yok)
 *   npm run import:osm -- --from-file=x.json # kamp yanıtı verilen dosyadan (kıyı/orman yine cache'ten)
 *   npm run import:osm -- --skip-geo         # nearSea/forested hesaplama (kıyı/orman sorguları yok)
 *   npm run import:osm -- --dry-run          # DB'ye yazma, sadece sayılar
 *   npm run import:osm -- --force            # yarım kalmış (RUNNING) çalışma varsa da başla
 *
 * Veri © OpenStreetMap katkıcıları (ODbL). Otomatik birleştirme yoktur.
 */

const BATCH = 500
type OsmKind = "node" | "way" | "relation"
type Parsed = { key: string; osmType: OsmKind; osmId: number; lat: number; lng: number; version: number | null; tags: OsmTags; mapped: MappedCampsite }

const keyOf = (t: string, id: number | bigint) => `${t}/${id}`

function parseElements(raw: OverpassResponse) {
  const parsed: Parsed[] = []
  const skipped: Record<string, number> = {}
  const skippedKeys: { key: string; reason: string }[] = []
  const errors: string[] = []
  const bump = (reason: string, key: string) => {
    skipped[reason] = (skipped[reason] ?? 0) + 1
    skippedKeys.push({ key, reason })
  }
  const seen = new Set<string>()
  for (const el of raw.elements as OverpassElement[]) {
    if (el.type !== "node" && el.type !== "way" && el.type !== "relation") continue
    const key = keyOf(el.type, el.id)
    if (seen.has(key)) continue
    seen.add(key)
    const tags = el.tags ?? {}
    const tourism = tags["tourism"]
    if (tourism !== "camp_site" && tourism !== "caravan_site") {
      bump("tourism etiketi yok", key)
      continue
    }
    const why = skipReason(tags)
    if (why) {
      bump(`elendi: ${why.split("=")[0].replace(/:.*/, ":*")}`, key)
      continue
    }
    const lat = el.type === "node" ? el.lat : el.center?.lat
    const lng = el.type === "node" ? el.lon : el.center?.lon
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      bump("koordinat yok", key)
      continue
    }
    parsed.push({ key, osmType: el.type, osmId: el.id, lat, lng, version: el.version ?? null, tags, mapped: mapOsmTags(tags) })
  }
  return { parsed, skipped, skippedKeys, errors, fetched: seen.size }
}

async function getRaw(
  kind: keyof typeof CACHE_FILES,
  query: string,
  opts: { fromFile: boolean; save: boolean; fileOverride?: string },
): Promise<OverpassResponse | null> {
  const file = opts.fileOverride ?? CACHE_FILES[kind]
  if (opts.fromFile) {
    try {
      console.log(`  [${kind}] kayıttan okunuyor (${file})`)
      return await loadRaw(file)
    } catch {
      console.warn(`  [${kind}] kayıt bulunamadı (${file})`)
      return null
    }
  }
  console.log(`  [${kind}] Overpass sorgusu…`)
  const t = Date.now()
  const raw = await overpassQuery(query, { label: kind, timeoutMs: 10 * 60_000 })
  console.log(`    ${raw.elements.length} öğe, ${((Date.now() - t) / 1000).toFixed(0)} sn`)
  if (opts.save) console.log(`    kaydedildi: ${await saveRaw(file, raw)}`)
  return raw
}

type GeoStats = { computed: boolean; coastWays: number; forestPolys: number; nearSeaTrue: number; forestedTrue: number; nearSeaChanged: number; forestedChanged: number; skippedLocked: number }

/** nearSea/forested: toplu, geçici tablolar + PostGIS (kamp başına sorgu YOK). */
async function computeGeoFlags(coast: OverpassResponse | null, forests: OverpassResponse[], campsiteIds: string[]): Promise<GeoStats> {
  const stats: GeoStats = { computed: false, coastWays: 0, forestPolys: 0, nearSeaTrue: 0, forestedTrue: 0, nearSeaChanged: 0, forestedChanged: 0, skippedLocked: 0 }
  if (!campsiteIds.length) return stats
  const coastLines: string[] = []
  if (coast) {
    const fc = osmtogeojson(coast as never) as { features: Feature[] }
    for (const f of fc.features) {
      if (typeof f.id === "string" && f.id.startsWith("way/") && (f.properties as Record<string, string> | null)?.["natural"] === "coastline" && (f.geometry?.type === "LineString" || f.geometry?.type === "Polygon")) coastLines.push(JSON.stringify(f.geometry))
    }
  }
  const forestPolys: string[] = []
  for (const raw of forests) {
    const fc = osmtogeojson(raw as never) as { features: Feature[] }
    for (const f of fc.features) {
      const p = (f.properties ?? {}) as Record<string, string>
      if ((p["landuse"] === "forest" || p["natural"] === "wood") && (f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon")) forestPolys.push(JSON.stringify(f.geometry))
    }
  }
  stats.coastWays = coastLines.length
  stats.forestPolys = forestPolys.length
  const doCoast = coast !== null
  const doForest = forests.length > 0
  if (!doCoast && !doForest) return stats

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE _coast (geom geometry) ON COMMIT DROP`
      await tx.$executeRaw`CREATE TEMP TABLE _forest (geom geometry) ON COMMIT DROP`
      for (let i = 0; i < coastLines.length; i += 200) {
        const chunk = coastLines.slice(i, i + 200)
        await tx.$executeRaw`INSERT INTO _coast SELECT CASE WHEN ST_GeometryType(x) = 'ST_Polygon' THEN ST_Boundary(x) ELSE x END FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON(g), 4326) AS x FROM unnest(${chunk}::text[]) AS g) q`
      }
      for (let i = 0; i < forestPolys.length; i += 50) {
        const chunk = forestPolys.slice(i, i + 50)
        await tx.$executeRaw`INSERT INTO _forest SELECT ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(g), 4326)), 3) FROM unnest(${chunk}::text[]) AS g`
      }
      await tx.$executeRaw`CREATE INDEX ON _coast USING gist (geom)`
      await tx.$executeRaw`CREATE INDEX ON _forest USING gist (geom)`
      await tx.$executeRaw`ANALYZE _coast`
      await tx.$executeRaw`ANALYZE _forest`
      const [cnt] = await tx.$queryRaw<{ c: bigint; f: bigint; ids: bigint }[]>`SELECT (SELECT count(*) FROM _coast) c, (SELECT count(*) FROM _forest) f, (SELECT count(*) FROM "Campsite" WHERE "id" = ANY(${campsiteIds}) AND "location" IS NOT NULL) ids`
      console.log(`  geçici tablolar: kıyı ${cnt.c}, orman ${cnt.f}, kamp ${cnt.ids}`)

      // Prefilter derece cinsinden (indeksli), kesin eleme coğrafi metre ile. 0.02° >= 1 km TR enleminde.
      const lockedRows = await tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM "Campsite" WHERE "id" = ANY(${campsiteIds}) AND ('nearSea' = ANY(COALESCE("lockedFields", '{}')) OR 'forested' = ANY(COALESCE("lockedFields", '{}')))`
      stats.skippedLocked = Number(lockedRows[0].n)
      if (doCoast) {
        const r = await tx.$queryRaw<{ changed: number; t: number }[]>`
          WITH calc AS (
            SELECT c."id", EXISTS (SELECT 1 FROM _coast s WHERE ST_DWithin(c."location"::geometry, s.geom, 0.02) AND ST_DWithin(c."location", s.geom::geography, ${COAST_RADIUS_M})) AS v
            FROM "Campsite" c WHERE c."id" = ANY(${campsiteIds}) AND c."location" IS NOT NULL AND NOT ('nearSea' = ANY(COALESCE(c."lockedFields", '{}')))),
          upd AS (UPDATE "Campsite" c SET "nearSea" = calc.v FROM calc WHERE c."id" = calc."id" AND c."nearSea" IS DISTINCT FROM calc.v RETURNING 1)
          SELECT (SELECT count(*) FROM upd)::int AS changed, (SELECT count(*) FROM calc WHERE v)::int AS t`
        stats.nearSeaChanged = r[0].changed
        stats.nearSeaTrue = r[0].t
      }
      if (doForest) {
        const r = await tx.$queryRaw<{ changed: number; t: number }[]>`
          WITH calc AS (
            SELECT c."id", EXISTS (SELECT 1 FROM _forest f WHERE ST_DWithin(c."location"::geometry, f.geom, 0.01) AND ST_DWithin(c."location", f.geom::geography, ${FOREST_RADIUS_M})) AS v
            FROM "Campsite" c WHERE c."id" = ANY(${campsiteIds}) AND c."location" IS NOT NULL AND NOT ('forested' = ANY(COALESCE(c."lockedFields", '{}')))),
          upd AS (UPDATE "Campsite" c SET "forested" = calc.v FROM calc WHERE c."id" = calc."id" AND c."forested" IS DISTINCT FROM calc.v RETURNING 1)
          SELECT (SELECT count(*) FROM upd)::int AS changed, (SELECT count(*) FROM calc WHERE v)::int AS t`
        stats.forestedChanged = r[0].changed
        stats.forestedTrue = r[0].t
      }
    },
    { timeout: 10 * 60_000, maxWait: 30_000 },
  )
  stats.computed = true
  return stats
}

async function main() {
  const { flags, values } = parseArgs(process.argv.slice(2))
  const fromFile = flags.has("from-file") || "from-file" in values
  const save = flags.has("save") || "save" in values
  const skipGeo = flags.has("skip-geo")
  const dryRun = flags.has("dry-run")
  const force = flags.has("force")

  const stale = await prisma.osmImportRun.findFirst({ where: { status: "RUNNING", startedAt: { gt: new Date(Date.now() - 3 * 3600_000) } } })
  if (stale && !force) throw new Error(`Başka bir içe aktarma çalışıyor olabilir (run ${stale.id}, ${stale.startedAt.toISOString()}). Emin değilsen --force.`)
  const run = dryRun ? null : await prisma.osmImportRun.create({ data: { sourceFile: fromFile ? (values["from-file"] ?? CACHE_FILES.camps) : OVERPASS_URL } })
  const startedAt = new Date()
  const report: Record<string, unknown> = {}
  const errors: string[] = []
  console.log(`OSM içe aktarma başlıyor${dryRun ? " (dry-run)" : ""}… (© OpenStreetMap katkıcıları, ODbL)`)

  try {
    const raw = await getRaw("camps", CAMPS_QUERY, { fromFile, save, fileOverride: values["from-file"] })
    if (!raw) throw new Error("Kamp yanıtı bulunamadı")
    report.osmBaseTimestamp = raw.osm3s?.timestamp_osm_base ?? null
    const { parsed, skipped, skippedKeys, fetched } = parseElements(raw)
    const skippedCount = Object.values(skipped).reduce((a, b) => a + b, 0)
    console.log(`  alınan: ${fetched}, işlenecek: ${parsed.length}, elenen: ${skippedCount} ${JSON.stringify(skipped)}`)
    if (fetched < 100 && !fromFile) throw new Error(`Şüpheli derecede az öğe (${fetched}); Overpass kısmi yanıt vermiş olabilir. İptal.`)

    // Mevcut OSM kayıtları + slug kümesi (CampsiteRedirect dahil) tek seferde.
    const existingRows = await prisma.campsite.findMany({
      where: { osmType: { not: null }, osmId: { not: null } },
      select: {
        id: true, slug: true, osmType: true, osmId: true, status: true, lockedFields: true, osmVersion: true, osmTags: true, osmMissingSince: true, provinceId: true, districtId: true,
        name: true, description: true, kind: true, hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true, tentsAllowed: true, caravansAllowed: true,
        fee: true, feeNote: true, website: true, phone: true, openingHours: true, capacity: true, address: true,
      },
    })
    const coords = new Map((await prisma.$queryRaw<{ id: string; lat: number; lng: number }[]>`SELECT "id", ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "osmType" IS NOT NULL AND "location" IS NOT NULL`).map((r) => [r.id, r]))
    const existingByKey = new Map(existingRows.map((r) => [keyOf(r.osmType!, r.osmId!), r]))
    const takenSlugs = new Set<string>([
      ...(await prisma.campsite.findMany({ select: { slug: true } })).map((r) => r.slug),
      ...(await prisma.campsiteRedirect.findMany({ select: { oldSlug: true } })).map((r) => r.oldSlug),
    ])

    const counts = { created: 0, updated: 0, unchanged: 0, skipped: skippedCount, markedMissing: 0, restored: 0, mergedSkipped: 0 }
    const touchedIds: string[] = [] // nearSea/forested hesaplanacak OSM kayıtları
    const seenIds: string[] = []
    const adminCoverage = { province: 0, noProvince: 0, district: 0 }

    // Mevcut ama artık elenmesi gereken kayıtlar: dokunma, raporla (HIDDEN yapma).
    const skippedButExisting = skippedKeys.filter((s) => existingByKey.has(s.key)).map((s) => ({ ...s, slug: existingByKey.get(s.key)!.slug }))
    for (const s of skippedButExisting) seenIds.push(existingByKey.get(s.key)!.id)
    report.skippedButExisting = skippedButExisting
    report.skippedReasons = skipped

    for (let i = 0; i < parsed.length; i += BATCH) {
      const batch = parsed.slice(i, i + BATCH)
      if (dryRun) {
        for (const p of batch) {
          const ex = existingByKey.get(p.key)
          if (!ex) counts.created++
          else if (ex.status === "MERGED") counts.mergedSkipped++
          else if (Object.keys(diffMapped(ex, p.mapped, ex.lockedFields)).length || stableStringify(ex.osmTags) !== stableStringify(p.tags)) counts.updated++
          else counts.unchanged++
        }
        continue
      }
      await prisma.$transaction(
        async (tx) => {
          // İl/ilçe: yeni kayıtlar ve konumu değişen kayıtlar için toplu arama.
          const needAdmin = batch.filter((p) => {
            const ex = existingByKey.get(p.key)
            if (!ex) return true
            const c = coords.get(ex.id)
            return !ex.provinceId || !c || Math.abs(c.lat - p.lat) > 1e-6 || Math.abs(c.lng - p.lng) > 1e-6
          })
          const admin = await lookupAdmin(tx, needAdmin.map((p) => ({ key: p.key, lat: p.lat, lng: p.lng })))
          for (const p of batch) {
            const ex = existingByKey.get(p.key)
            if (!ex) {
              const a = admin.get(p.key)
              const slug = allocateSlug(slugify(p.mapped.name), takenSlugs, { provinceSlug: a?.provinceSlug, osmType: p.osmType, osmId: p.osmId })
              const created = await tx.campsite.create({
                data: {
                  slug, source: "OSM", status: "PUBLISHED", lockedFields: [], osmType: p.osmType, osmId: BigInt(p.osmId), osmVersion: p.version, osmLastSeenAt: startedAt,
                  osmTags: p.tags as Prisma.InputJsonValue, provinceId: a?.provinceId ?? null, districtId: a?.districtId ?? null, ...p.mapped,
                },
                select: { id: true },
              })
              await tx.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326)::geography WHERE "id" = ${created.id}`
              counts.created++
              touchedIds.push(created.id)
              seenIds.push(created.id)
              if (a?.provinceId) adminCoverage.province++
              else adminCoverage.noProvince++
              if (a?.districtId) adminCoverage.district++
              continue
            }
            seenIds.push(ex.id)
            if (ex.status === "MERGED") {
              counts.mergedSkipped++
              counts.skipped++
              continue
            }
            touchedIds.push(ex.id)
            const locked = ex.lockedFields
            const data: Prisma.CampsiteUpdateInput = {}
            const changed = diffMapped(ex, p.mapped, locked)
            Object.assign(data, changed)
            const c = coords.get(ex.id)
            const moved = !c || Math.abs(c.lat - p.lat) > 1e-6 || Math.abs(c.lng - p.lng) > 1e-6
            const moveLocation = moved && !isLocked(locked, "location")
            if (stableStringify(ex.osmTags) !== stableStringify(p.tags)) data.osmTags = p.tags as Prisma.InputJsonValue
            if (ex.osmVersion !== p.version) data.osmVersion = p.version
            const a = admin.get(p.key)
            if (moveLocation && a) {
              if (!isLocked(locked, "provinceId") && a.provinceId !== ex.provinceId) data.province = a.provinceId ? { connect: { id: a.provinceId } } : { disconnect: true }
              if (!isLocked(locked, "districtId") && a.districtId !== ex.districtId) data.district = a.districtId ? { connect: { id: a.districtId } } : { disconnect: true }
            } else if (!ex.provinceId && a?.provinceId && !isLocked(locked, "provinceId")) {
              data.province = { connect: { id: a.provinceId } }
              if (a.districtId && !isLocked(locked, "districtId")) data.district = { connect: { id: a.districtId } }
            }
            const wasMissing = ex.osmMissingSince !== null
            const dirty = Object.keys(data).length > 0 || moveLocation || wasMissing
            if (wasMissing) counts.restored++
            if (dirty) {
              await tx.campsite.update({ where: { id: ex.id }, data: { ...data, osmLastSeenAt: startedAt, osmMissingSince: null } })
              if (moveLocation) await tx.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326)::geography WHERE "id" = ${ex.id}`
              counts.updated++
            } else counts.unchanged++
          }
        },
        { timeout: 5 * 60_000, maxWait: 30_000 },
      )
      console.log(`  yazıldı: ${Math.min(i + BATCH, parsed.length)}/${parsed.length}`)
    }

    // Bu çalışmada hiç görünmeyenleri "kayıp" işaretle (silme yok). Kısmi yanıt güvenliği: %50 eşik.
    if (!dryRun) {
      const osmCount = existingRows.filter((r) => r.status !== "MERGED").length
      const seen = new Set(seenIds)
      const missingIds = existingRows.filter((r) => r.status !== "MERGED" && !seen.has(r.id) && r.osmMissingSince === null).map((r) => r.id)
      if (osmCount > 20 && parsed.length < osmCount * 0.5) {
        errors.push(`Kayıp işaretleme atlandı: gelen kayıt (${parsed.length}) mevcut OSM kayıtlarının yarısından az (${osmCount}).`)
      } else if (missingIds.length) {
        await prisma.campsite.updateMany({ where: { id: { in: missingIds } }, data: { osmMissingSince: startedAt } })
        counts.markedMissing = missingIds.length
      }
      // Güncellenmeyen ama görülen kayıtlar için osmLastSeenAt
      const unchangedSeen = seenIds
      await prisma.$executeRaw`UPDATE "Campsite" SET "osmLastSeenAt" = ${startedAt} WHERE "id" = ANY(${unchangedSeen}) AND ("osmLastSeenAt" IS NULL OR "osmLastSeenAt" < ${startedAt})`
    }

    // nearSea / forested (toplu)
    let geo: GeoStats = { computed: false, coastWays: 0, forestPolys: 0, nearSeaTrue: 0, forestedTrue: 0, nearSeaChanged: 0, forestedChanged: 0, skippedLocked: 0 }
    if (!dryRun && !skipGeo) {
      console.log("nearSea / forested hesaplanıyor (toplu)…")
      const coast = await getRaw("coast", COAST_QUERY, { fromFile, save })
      const forest = await getRaw("forest", FOREST_QUERY, { fromFile, save })
      const wood = await getRaw("wood", WOOD_QUERY, { fromFile, save })
      geo = await computeGeoFlags(coast, [forest, wood].filter((x): x is OverpassResponse => x !== null), touchedIds)
      console.log(`  kıyı parçası: ${geo.coastWays}, orman poligonu: ${geo.forestPolys}; nearSea=true: ${geo.nearSeaTrue}, forested=true: ${geo.forestedTrue} (kilitli: ${geo.skippedLocked})`)
    }
    report.geo = geo

    // İl kapsamı + mükerrer adaylar
    if (!dryRun) {
      const cov = await prisma.$queryRaw<{ total: bigint; withProvince: bigint; withDistrict: bigint; provinces: bigint }[]>`
        SELECT count(*) total, count("provinceId") "withProvince", count("districtId") "withDistrict", count(DISTINCT "provinceId") provinces
        FROM "Campsite" WHERE "source" = 'OSM' AND "status" = 'PUBLISHED'`
      report.coverage = Object.fromEntries(Object.entries(cov[0]).map(([k, v]) => [k, Number(v)]))
      const dups = await findDuplicateCandidates({ limit: 500 })
      report.duplicateCandidates = dups
      console.log(`mükerrer adaylar (200 m, benzerlik > 0.4): ${dups.length}`)
      for (const d of dups.slice(0, 15)) console.log(`  - "${d.aName}" [${d.aSource}] ~ "${d.bName}" [${d.bSource}]  ${d.distanceM} m, benzerlik ${d.similarity}`)
      if (dups.length > 15) console.log(`  … ve ${dups.length - 15} aday daha (OsmImportRun.errors.duplicateCandidates)`)
    }

    console.log(`SONUÇ: alınan ${fetched} | oluşturulan ${counts.created} | güncellenen ${counts.updated} | değişmeyen ${counts.unchanged} | atlanan ${counts.skipped} | kayıp işaretlenen ${counts.markedMissing} | geri gelen ${counts.restored} | MERGED atlanan ${counts.mergedSkipped}`)
    console.log(`  il ataması (yeni kayıtlar): ${adminCoverage.province} il / ${adminCoverage.district} ilçe / ${adminCoverage.noProvince} ilsiz`)
    report.counts = counts
    report.newRecordAdmin = adminCoverage

    if (run) {
      await prisma.osmImportRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS", finishedAt: new Date(), fetched, created: counts.created, updated: counts.updated, unchanged: counts.unchanged, skipped: counts.skipped,
          markedMissing: counts.markedMissing, errors: { errors, ...report } as unknown as Prisma.InputJsonValue,
        },
      })
    }
  } catch (err) {
    console.error("HATA:", err)
    if (run) {
      await prisma.osmImportRun.update({
        where: { id: run.id },
        data: { status: "FAILED", finishedAt: new Date(), errors: { errors: [...errors, err instanceof Error ? err.message : String(err)] } },
      })
    }
    process.exitCode = 1
  }
}

main().finally(() => prisma.$disconnect())
