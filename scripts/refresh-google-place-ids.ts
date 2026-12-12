/**
 * Google yer kimliklerini yeniler (aşama g). Yalnızca `id` alanı istenir (en ucuz çağrı); günlük limite (yönetim yedeğinden) sayılır.
 * Kimlik değiştiyse yenisi yazılır, Google artık tanımıyorsa (404) eşleşme kaldırılır; her değişiklik AuditLog'a (aktör: sistem) yazılır.
 * `GOOGLE_PLACES_ENABLED=true` + anahtar gerekir.
 * VARSAYILAN KURU ÇALIŞTIRMA: hiçbir şey yazılmaz (Google çağrıları yine de limitten düşer). Yazmak için `--apply`.
 * Kullanım: npm run refresh:google-place-ids [-- --apply] [--max=200] [--older-than-days=30]
 */
import "dotenv/config"
import { prisma } from "@/lib/db"
import { writeAudit } from "@/lib/services/admin/audit"
import { runRefresh, type RefreshOutcome, type RefreshRow } from "@/lib/services/admin/google-refresh"
import { refreshPlaceId } from "@/lib/services/google-places"

const arg = (name: string, def: number) => {
  const m = process.argv.find((a) => a.startsWith(`--${name}=`))
  const n = m ? Number.parseInt(m.split("=")[1] ?? "", 10) : def
  return Number.isFinite(n) && n > 0 ? n : def
}

async function persist(r: RefreshRow, outcome: RefreshOutcome, fresh: string | null) {
  await prisma.$transaction(async (tx) => {
    const now = new Date()
    if (outcome === "same" || outcome === "error") {
      await tx.campsite.updateMany({ where: { id: r.id, googlePlaceId: r.googlePlaceId }, data: { googlePlaceIdCheckedAt: now } })
      return
    }
    const res = await tx.campsite.updateMany({
      where: { id: r.id, googlePlaceId: r.googlePlaceId },
      data: { googlePlaceId: fresh, googlePlaceIdCheckedAt: fresh ? now : null },
    })
    if (res.count === 0) return
    await writeAudit(tx, {
      actorId: null,
      action: fresh ? "campsite.google_match" : "campsite.google_unmatch",
      targetType: "CAMPSITE",
      targetId: r.id,
      metadata: { placeId: fresh ?? r.googlePlaceId, previousPlaceId: fresh ? r.googlePlaceId : undefined, source: "refresh-script" },
    })
  })
}

async function main() {
  const apply = process.argv.includes("--apply")
  const max = arg("max", 200)
  const cutoff = new Date(Date.now() - arg("older-than-days", 30) * 86_400_000)
  const found = await prisma.campsite.findMany({
    where: { googlePlaceId: { not: null }, OR: [{ googlePlaceIdCheckedAt: null }, { googlePlaceIdCheckedAt: { lt: cutoff } }] },
    select: { id: true, googlePlaceId: true },
    orderBy: { googlePlaceIdCheckedAt: { sort: "asc", nulls: "first" } },
    take: max,
  })
  const rows: RefreshRow[] = found.flatMap((r) => (r.googlePlaceId ? [{ id: r.id, googlePlaceId: r.googlePlaceId }] : []))
  console.log(apply ? "UYGULA modu: değişiklikler yazılacak." : "KURU ÇALIŞTIRMA: hiçbir şey yazılmayacak (yazmak için --apply).")
  const s = await runRefresh(rows, { refresh: refreshPlaceId, persist, apply, log: (m) => console.error(m) })
  if (s.stopped) console.warn(s.stopped)
  console.log(`Kontrol: ${s.checked} · aynı: ${s.same} · değişen: ${s.changed} · kaldırılan: ${s.removed} · hata: ${s.errors}${apply ? "" : " (kuru)"}`)
}

main().finally(() => prisma.$disconnect())
