import "dotenv/config"
import { createHash } from "node:crypto"
import { readFile, access } from "node:fs/promises"
import path from "node:path"
import { prisma } from "@/lib/db"
import { storeImage } from "@/lib/images"
import { slugify } from "@/lib/slug"
import { lookupAdmin } from "@/lib/geo/admin"
import { findDuplicateCandidates } from "@/lib/geo/duplicates"
import { allocateSlug, diffMapped } from "@/lib/osm/diff"
import { parseArgs } from "@/lib/osm/overpass"
import type { MappedCampsite } from "@/lib/osm/tags"
import { officialSitesFileSchema } from "@/lib/validation/official-sites"

/**
 * Resmî kaynaklı kamp alanları: data/official-sites.json (Zod ile doğrulanır) -> Campsite (source=OFFICIAL).
 *
 *   npm run import:official                       # data/official-sites.json
 *   npm run import:official -- --file=baska.json  # başka dosya
 *   npm run import:official -- --dry-run          # doğrula, yazma
 *
 * Upsert anahtarı officialRef. lockedFields'taki alanlar, slug, durum, yorum/foto/sayaçlar ezilmez.
 * Yakınında (200 m, benzer ad) OSM kaydı varsa mükerrer aday olarak raporlanır; otomatik birleştirme yok.
 */
async function main() {
  const { flags, values } = parseArgs(process.argv.slice(2))
  const dryRun = flags.has("dry-run")
  const file = path.resolve(values["file"] ?? path.join(process.cwd(), "data", "official-sites.json"))
  const parsed = officialSitesFileSchema.safeParse(JSON.parse(await readFile(file, "utf8")))
  if (!parsed.success) {
    console.error(`Doğrulama hatası (${file}):`)
    for (const i of parsed.error.issues.slice(0, 30)) console.error(`  [${i.path.join(".")}] ${i.message}`)
    process.exitCode = 1
    return
  }
  const sites = parsed.data
  console.log(`${sites.length} kayıt doğrulandı (${path.basename(file)})`)
  // Fotoğraf dosyaları gerçekten var mı (yol data/official-photos altında kalmalı)
  const photoRoot = path.resolve(process.cwd(), "data", "official-photos")
  const missingFiles: string[] = []
  for (const site of sites) {
    for (const p of site.photos ?? []) {
      const abs = path.resolve(process.cwd(), p.file)
      if (!abs.startsWith(photoRoot + path.sep)) missingFiles.push(`${site.ref}: ${p.file} (geçersiz yol)`)
      else await access(abs).catch(() => missingFiles.push(`${site.ref}: ${p.file} (dosya yok)`))
    }
  }
  if (missingFiles.length) {
    for (const m of ["Fotoğraf dosyası hatası:", ...missingFiles]) console.error(m)
    process.exitCode = 1
    return
  }
  if (!sites.length || dryRun) return

  const admin = await lookupAdmin(prisma, sites.map((s) => ({ key: s.ref, lat: s.lat, lng: s.lng })))
  const taken = new Set<string>([
    ...(await prisma.campsite.findMany({ select: { slug: true } })).map((r) => r.slug),
    ...(await prisma.campsiteRedirect.findMany({ select: { oldSlug: true } })).map((r) => r.oldSlug),
  ])
  let created = 0
  let updated = 0
  let unchanged = 0
  let skippedMerged = 0
  const touched: string[] = []
  for (const s of sites) {
    const mapped: MappedCampsite = {
      name: s.name, description: s.description ?? null, kind: s.kind,
      hasWater: s.hasWater ?? null, hasElectricity: s.hasElectricity ?? null, hasShower: s.hasShower ?? null, hasToilet: s.hasToilet ?? null,
      petsAllowed: s.petsAllowed ?? null, tentsAllowed: s.tentsAllowed ?? null, caravansAllowed: s.caravansAllowed ?? null,
      fee: s.fee, feeNote: s.feeNote ?? null, website: s.website ?? null, phone: s.phone ?? null, openingHours: s.openingHours ?? null,
      capacity: s.capacity ?? null, address: s.address ?? null,
    }
    const a = admin.get(s.ref)
    const ex = await prisma.campsite.findUnique({ where: { officialRef: s.ref } })
    if (!ex) {
      const slug = allocateSlug(slugify(s.name), taken, { provinceSlug: a?.provinceSlug, osmType: "node", osmId: 0 })
      const row = await prisma.$transaction(async (tx) => {
        const c = await tx.campsite.create({
          data: { slug, source: "OFFICIAL", status: "PUBLISHED", lockedFields: [], officialRef: s.ref, provinceId: a?.provinceId ?? null, districtId: a?.districtId ?? null, nearSea: s.nearSea ?? null, forested: s.forested ?? null, ...mapped },
          select: { id: true },
        })
        await tx.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(${s.lng}, ${s.lat}), 4326)::geography WHERE "id" = ${c.id}`
        return c
      })
      touched.push(row.id)
      created++
      continue
    }
    if (ex.status === "MERGED") {
      skippedMerged++
      continue
    }
    touched.push(ex.id)
    const data: Record<string, unknown> = { ...diffMapped(ex, mapped, ex.lockedFields) }
    if (s.nearSea !== undefined && s.nearSea !== ex.nearSea && !ex.lockedFields.includes("nearSea")) data.nearSea = s.nearSea
    if (s.forested !== undefined && s.forested !== ex.forested && !ex.lockedFields.includes("forested")) data.forested = s.forested
    const [c] = await prisma.$queryRaw<{ lat: number; lng: number }[]>`SELECT ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "id" = ${ex.id}`
    const moved = !c || Math.abs(c.lat - s.lat) > 1e-6 || Math.abs(c.lng - s.lng) > 1e-6
    const moveLocation = moved && !ex.lockedFields.includes("location")
    if (moveLocation && a && !ex.lockedFields.includes("provinceId")) data.provinceId = a.provinceId
    if (moveLocation && a && !ex.lockedFields.includes("districtId")) data.districtId = a.districtId
    if (Object.keys(data).length || moveLocation) {
      await prisma.campsite.update({ where: { id: ex.id }, data })
      if (moveLocation) await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(${s.lng}, ${s.lat}), 4326)::geography WHERE "id" = ${ex.id}`
      updated++
    } else unchanged++
  }
  // Fotoğraflar: yerel dosya -> lib/images.ts (EXIF/GPS silinir, WebP 320/800/1600) -> MinIO -> Photo(source=OFFICIAL).
  // Anahtar içerik özetinden türer: aynı dosya tekrar yüklenmez. İlk fotoğraf kapak olur (coverPhotoId kilitli değilse).
  let photosAdded = 0
  let photosExisting = 0
  const refToCampsite = new Map(
    (await prisma.campsite.findMany({ where: { officialRef: { in: sites.map((x) => x.ref) } }, select: { id: true, officialRef: true, status: true, lockedFields: true } })).map((c) => [c.officialRef!, c]),
  )
  for (const site of sites) {
    const camp = refToCampsite.get(site.ref)
    if (!camp || camp.status === "MERGED" || !site.photos?.length) continue
    let coverId: string | null = null
    for (const p of site.photos) {
      const buf = await readFile(path.resolve(process.cwd(), p.file))
      const hash = createHash("sha256").update(buf).digest("hex").slice(0, 16)
      const prefix = `official/${slugify(site.ref)}`
      const existing = await prisma.photo.findFirst({ where: { campsiteId: camp.id, source: "OFFICIAL", storageKey: `${prefix}/${hash}-1600.webp` } })
      let id: string
      if (existing) {
        id = existing.id
        photosExisting++
        if (existing.credit !== p.credit || existing.license !== p.license) await prisma.photo.update({ where: { id }, data: { credit: p.credit, license: p.license } })
      } else {
        const stored = await storeImage(buf, prefix, hash)
        const row = await prisma.photo.create({
          data: { source: "OFFICIAL", uploaderId: null, campsiteId: camp.id, status: "PUBLISHED", storageKey: stored.storageKey, variants: stored.variants, width: stored.width, height: stored.height, credit: p.credit, license: p.license },
          select: { id: true },
        })
        id = row.id
        photosAdded++
      }
      coverId ??= id
    }
    const photoCount = await prisma.photo.count({ where: { campsiteId: camp.id, status: "PUBLISHED" } })
    await prisma.campsite.update({ where: { id: camp.id }, data: { photoCount, ...(coverId && !camp.lockedFields.includes("coverPhotoId") ? { coverPhotoId: coverId } : {}) } })
  }
  console.log(`oluşturulan ${created} | güncellenen ${updated} | değişmeyen ${unchanged} | MERGED atlanan ${skippedMerged} | fotoğraf: yeni ${photosAdded}, mevcut ${photosExisting}`)
  const dups = (await findDuplicateCandidates({ onlyIds: touched })).filter((d) => d.aSource === "OSM" || d.bSource === "OSM")
  console.log(`OSM ile mükerrer adaylar: ${dups.length}`)
  for (const d of dups.slice(0, 30)) console.log(`  - "${d.aName}" [${d.aSource}] ~ "${d.bName}" [${d.bSource}] ${d.distanceM} m, benzerlik ${d.similarity}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
