import "dotenv/config"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"

import type { AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { setCampsiteStatus, updateCampsite } from "@/lib/services/admin/campsites"
import { mergeCampsites } from "@/lib/services/admin/merge"
import { campsiteEditSchema } from "@/lib/validation/admin"

/**
 * data/camp-info.json: elle araştırılmış, kaynağı yazılı kamp bilgileri.
 *
 *   npm run import:info                 # yalnızca ne değişeceğini gösterir
 *   npm run import:info -- --uygula     # yazar
 *
 * Kayıt OSM kimliğiyle bulunur. Kilitli alana (elle veya üye katkısıyla düzeltilmiş) dokunmaz; daha önce gizlenip geri
 * açılmış kaydı yeniden gizlemez. `merges`: aynı yerin iki kaydı yönetimdeki birleştirmeyle birleşir (yorum, fotoğraf, favori
 * taşınır; eski adres kalana yönlenir), ikisi de yayındaysa. Tekrar çalıştırmak güvenlidir. Yönetim servisleri kullanılır: denetim kaydı düşer,
 * alanlar kilitlenir. Çalışan sitenin önbelleği ayrı süreçte olduğundan ardından uygulamayı yeniden başlat.
 */
const osm = z.string().regex(/^(node|way|relation)\/\d+$/)
const value = z.union([z.string(), z.boolean()])
const fileSchema = z.object({
  checkedAt: z.string(),
  updates: z.array(z.object({ osm, name: z.string(), sources: z.array(z.url()).min(1), changes: z.record(z.string(), value) })),
  hide: z.array(z.object({ osm, name: z.string(), reason: z.string() })),
  deadWebsites: z.array(z.object({ osm, name: z.string(), domain: z.string() })),
  merges: z.array(z.object({ keep: osm, drop: osm, name: z.string(), reason: z.string() })).default([]),
})

async function findCamp(ref: string) {
  const [osmType, osmId] = ref.split("/") as ["node" | "way" | "relation", string]
  return prisma.campsite.findFirst({ where: { osmType, osmId: BigInt(osmId) } })
}

async function adminActor(): Promise<AuthzUser> {
  const u = await prisma.user.findFirst({
    where: { role: "ADMIN", status: "ACTIVE", emailVerified: { not: null } },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, status: true },
  })
  if (!u) throw new Error("Etkin yönetici hesabı yok (önce admin:create).")
  return { ...u, emailVerified: true }
}

async function main() {
  const apply = process.argv.includes("--uygula")
  const file = fileSchema.parse(JSON.parse(await readFile(path.join(process.cwd(), "data/camp-info.json"), "utf8")))
  const parseEdit = (id: string, changes: Record<string, string | boolean>) =>
    campsiteEditSchema.strict().parse({ id, ...Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, String(v)])) })
  // Önce hepsi doğrulanır; hatalı bir satır yarım yükleme bırakmasın
  for (const u of file.updates) parseEdit("dogrulamaicin", u.changes)
  const actor = await adminActor()
  const count = { changed: 0, hidden: 0, websites: 0, skipped: 0, merged: 0 }

  // Birleştirme önce: kaldırılan kaydın notları zaten dosyada yok, kalanınki ardından güncellenir
  for (const m of file.merges) {
    const [keep, drop] = await Promise.all([findCamp(m.keep), findCamp(m.drop)])
    if (keep?.status !== "PUBLISHED" || drop?.status !== "PUBLISHED") continue
    console.log(`birleştir: /kamp/${drop.slug} -> /kamp/${keep.slug} (${m.reason})`)
    if (apply) await mergeCampsites(actor, { keepId: keep.id, dropId: drop.id, fillEmpty: true })
    count.merged++
  }

  const edit = async (ref: string, name: string, changes: Record<string, string | boolean>) => {
    const camp = await findCamp(ref)
    if (!camp || camp.status !== "PUBLISHED") {
      console.log(`atlandı (yayında değil): ${name}`)
      count.skipped++
      return false
    }
    const current = camp as unknown as Record<string, unknown>
    const todo: Record<string, string | boolean> = {}
    for (const [field, next] of Object.entries(changes)) {
      if ((current[field] ?? "") === next) continue
      if (camp.lockedFields.includes(field)) console.log(`  kilitli, dokunulmadı: ${camp.name} / ${field}`)
      else todo[field] = next
    }
    if (!Object.keys(todo).length) return false
    console.log(`${camp.name} (/kamp/${camp.slug})`)
    for (const [field, next] of Object.entries(todo)) console.log(`  ${field}: ${current[field] ?? "-"} -> ${next === "" ? "-" : next}`)
    if (apply) await updateCampsite(actor, parseEdit(camp.id, todo))
    return true
  }

  for (const u of file.updates) if (await edit(u.osm, u.name, u.changes)) count.changed++

  for (const w of file.deadWebsites) {
    const camp = await findCamp(w.osm)
    // Adres bu arada düzeltildiyse silme
    if (camp?.website?.includes(w.domain) && (await edit(w.osm, w.name, { website: "" }))) count.websites++
  }

  for (const h of file.hide) {
    const camp = await findCamp(h.osm)
    if (camp?.status !== "PUBLISHED") continue
    if (await prisma.auditLog.findFirst({ where: { action: "campsite.hide", targetId: camp.id }, select: { id: true } })) {
      console.log(`atlandı (yönetici geri açmış): ${camp.name}`)
      continue
    }
    console.log(`gizle: ${camp.name} (/kamp/${camp.slug}): ${h.reason}`)
    if (apply) await setCampsiteStatus(actor, { id: camp.id, status: "HIDDEN" })
    count.hidden++
  }

  console.log(`\n${apply ? "UYGULANDI" : "ÖNİZLEME (hiçbir şey yazılmadı; yazmak için: -- --uygula)"}: ${count.changed} kampın bilgisi, ${count.websites} ölü adres, ${count.hidden} gizleme, ${count.merged} birleştirme, ${count.skipped} atlanan`)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
