import "dotenv/config"

import { prisma } from "@/lib/db"
import { deriveOpenMonths, formatOpenMonths } from "@/lib/open-months"

/**
 * Açık olunan ayları yalnızca kendi verimizden (openingHours, açıklama) çıkarıp Campsite.openMonths'a yazar.
 *
 *   npm run derive:months                 # yalnızca ne yazılacağını kaynak metniyle gösterir
 *   npm run derive:months -- --uygula     # yazar
 *
 * Yalnızca yayındaki ve openMonths'u boş kamplar; dolu ya da kilitli değere dokunmaz, tekrar çalıştırmak güvenlidir.
 * Çalışan sitenin önbelleği ayrı süreçte olduğundan ardından uygulamayı yeniden başlat.
 */
async function main() {
  const apply = process.argv.includes("--uygula")
  const camps = await prisma.campsite.findMany({
    where: { status: "PUBLISHED", openMonths: { isEmpty: true }, OR: [{ openingHours: { not: null } }, { description: { not: null } }] },
    orderBy: { slug: "asc" },
    select: { id: true, slug: true, name: true, openingHours: true, description: true, lockedFields: true },
  })
  const count = { set: 0, yearRound: 0, seasonal: 0, conflict: 0 }

  for (const camp of camps) {
    if (camp.lockedFields.includes("openMonths")) continue
    const r = deriveOpenMonths(camp)
    const source = r.evidence.map((e) => `\n    kaynak: ${e}`).join("")
    if (r.conflict) {
      console.log(`ÇELİŞKİ, boş bırakıldı: ${camp.name} (/kamp/${camp.slug})${source}`)
      count.conflict++
    }
    if (!r.months) continue
    console.log(`${camp.name} (/kamp/${camp.slug}): ${formatOpenMonths(r.months)}${source}`)
    if (apply) await prisma.campsite.updateMany({ where: { id: camp.id, openMonths: { isEmpty: true } }, data: { openMonths: r.months } })
    count.set++
    if (r.months.length === 12) count.yearRound++
    else count.seasonal++
  }

  console.log(
    `\n${apply ? "UYGULANDI" : "ÖNİZLEME (hiçbir şey yazılmadı; yazmak için: -- --uygula)"}: ${camps.length} aday, ${count.set} kampa ay (${count.yearRound} yıl boyu, ${count.seasonal} dönemlik), ${count.conflict} çelişkili`,
  )
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
