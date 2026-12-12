/**
 * Google yer kimliklerini yeniler (aşama g). Yalnızca `id` alanı istenir (en ucuz çağrı); günlük limite sayılır.
 * Kimlik değiştiyse yenisi yazılır, Google artık tanımıyorsa (404) eşleşme kaldırılır. `GOOGLE_PLACES_ENABLED=true` + anahtar gerekir.
 * Kullanım: npm run refresh:google-place-ids [-- --max=200] [--older-than-days=30]
 */
import "dotenv/config"
import { prisma } from "@/lib/db"
import { GoogleDisabledError, GoogleLimitError, refreshPlaceId } from "@/lib/services/google-places"

const arg = (name: string, def: number) => {
  const m = process.argv.find((a) => a.startsWith(`--${name}=`))
  const n = m ? Number.parseInt(m.split("=")[1] ?? "", 10) : def
  return Number.isFinite(n) && n > 0 ? n : def
}

async function main() {
  const max = arg("max", 200)
  const cutoff = new Date(Date.now() - arg("older-than-days", 30) * 86_400_000)
  const rows = await prisma.campsite.findMany({
    where: { googlePlaceId: { not: null }, OR: [{ googlePlaceIdCheckedAt: null }, { googlePlaceIdCheckedAt: { lt: cutoff } }] },
    select: { id: true, googlePlaceId: true },
    orderBy: { googlePlaceIdCheckedAt: { sort: "asc", nulls: "first" } },
    take: max,
  })
  let same = 0
  let changed = 0
  let removed = 0
  for (const r of rows) {
    try {
      const fresh = await refreshPlaceId(r.googlePlaceId!)
      if (fresh === r.googlePlaceId) same++
      else if (fresh) changed++
      else removed++
      await prisma.campsite.updateMany({ where: { id: r.id, googlePlaceId: r.googlePlaceId }, data: { googlePlaceId: fresh, googlePlaceIdCheckedAt: fresh ? new Date() : null } })
    } catch (err) {
      if (err instanceof GoogleDisabledError) {
        console.error("Google kutusu kapalı (GOOGLE_PLACES_ENABLED + API anahtarı gerekir).")
        break
      }
      if (err instanceof GoogleLimitError) {
        console.warn("Günlük Google limiti doldu; kalan kamplar sonraki çalıştırmaya.")
        break
      }
      console.error(`Atlandı (${r.id}):`, err instanceof Error ? err.message : err)
    }
  }
  console.log(`Kontrol: ${rows.length} · aynı: ${same} · değişen: ${changed} · kaldırılan: ${removed}`)
}

main().finally(() => prisma.$disconnect())
