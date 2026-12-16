import "server-only"
import { can, ForbiddenError, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { applyCampsiteUpdate, clearCampsiteCaches } from "@/lib/services/admin/campsites"
import { campsiteTag } from "@/lib/services/campsites"
import { CAMP_SET_TAGS } from "@/lib/seo/tags"
import { editDiff, type CampsiteEditProposal } from "@/lib/validation/campsite-edit"
import { containsLinkStrict } from "@/lib/validation/links"

/**
 * Üyenin yayındaki kamp için bilgi tamamlaması. Moderatör onaylayana kadar (lib/services/admin/campsite-edits.ts) hiçbir
 * herkese açık yüzeyde görünmez. Üye ve kamp başına TEK bekleyen kayıt: yenisi eskisinin yerine geçer.
 */
export class CampsiteEditForbiddenError extends Error {}
export class CampsiteEditNotFoundError extends Error {}
/** Ne değişiklik ne not var. */
export class CampsiteEditEmptyError extends Error {}
export class CampsiteEditPendingLimitError extends Error {}
/** Sahip gönderirken sahiplik kalktı (eşzamanlı kaldırma/hesap silme). */
export class CampsiteOwnerLostError extends Error {}
export class CampsiteEditLinkError extends Error {
  constructor(public fields: string[]) {
    super("link")
  }
}
export const MAX_PENDING_EDITS = 20
/** Bağlantı yalnızca web sitesi alanına yazılır. */
const NO_LINK_FIELDS = ["name", "feeNote", "openingHours", "note"] as const

/**
 * `applied: true`: gönderen kampın doğrulanmış işletmecisi; bilgi alanları moderasyonsuz uygulandı (`fields` = önerilen alanlar,
 * `tags` = yenilenecek önbellek etiketleri). `id` her zaman kuyruğa düşen kaydın kimliği; sahip yalnızca bilgi gönderdiyse (not yok) "".
 * Sahibin notu varsa yine normal bekleyen kayıt olarak moderatöre düşer.
 */
export type SubmitEditResult = { id: string; fields: string[]; applied: boolean; tags: string[] }

export async function submitCampsiteEdit(user: AuthzUser, slug: string, proposal: CampsiteEditProposal, opts: { ip?: string | null } = {}): Promise<SubmitEditResult> {
  if (!can(user, "campsite.suggest")) throw new CampsiteEditForbiddenError()
  const bad = NO_LINK_FIELDS.filter((f) => {
    const v = proposal[f]
    return v !== null && containsLinkStrict(v)
  })
  if (bad.length) throw new CampsiteEditLinkError([...bad])
  const res = await prisma.$transaction(async (tx): Promise<SubmitEditResult> => {
    // Aynı üyenin eşzamanlı gönderimleri sıraya girer (tek bekleyen kayıt kuralı).
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`
    const camp = await tx.campsite.findFirst({ where: { slug, status: "PUBLISHED" } })
    if (!camp) throw new CampsiteEditNotFoundError()
    const changes = editDiff(proposal, camp)
    const fields = Object.keys(changes)
    if (fields.length === 0 && !proposal.note) throw new CampsiteEditEmptyError()
    const isOwner = camp.ownerId === user.id
    let applied = false
    if (isOwner && fields.length) {
      // Moderatör onayıyla aynı yol: alanlar kilitlenir, OSM ezmez, slug değişmez. Satır kilidi ve sahiplik orada yeniden denetlenir.
      try {
        await applyCampsiteUpdate(tx, user, { id: camp.id, ...changes } as Parameters<typeof applyCampsiteUpdate>[2], { ip: opts.ip, owner: true })
      } catch (err) {
        if (err instanceof ForbiddenError) throw new CampsiteOwnerLostError()
        throw err
      }
      applied = true
    }
    if (isOwner && !proposal.note) return { id: "", fields, applied, tags: [campsiteTag(camp.slug), ...CAMP_SET_TAGS] }
    await tx.campsiteEdit.deleteMany({ where: { campsiteId: camp.id, submittedById: user.id, status: "PENDING" } })
    if ((await tx.campsiteEdit.count({ where: { submittedById: user.id, status: "PENDING" } })) >= MAX_PENDING_EDITS) throw new CampsiteEditPendingLimitError()
    const row = await tx.campsiteEdit.create({
      data: { campsiteId: camp.id, submittedById: user.id, changes: (applied ? {} : changes) as Prisma.InputJsonObject, note: proposal.note },
      select: { id: true },
    })
    return { id: row.id, fields, applied, tags: applied ? [campsiteTag(camp.slug), ...CAMP_SET_TAGS] : [] }
  })
  if (res.applied) clearCampsiteCaches()
  return res
}

export async function hasPendingEdit(campsiteId: string, userId: string): Promise<boolean> {
  return (await prisma.campsiteEdit.count({ where: { campsiteId, submittedById: userId, status: "PENDING" } })) > 0
}
