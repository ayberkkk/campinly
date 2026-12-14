import "server-only"
import { can, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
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
export class CampsiteEditLinkError extends Error {
  constructor(public fields: string[]) {
    super("link")
  }
}
export const MAX_PENDING_EDITS = 20
/** Bağlantı yalnızca web sitesi alanına yazılır. */
const NO_LINK_FIELDS = ["name", "feeNote", "openingHours", "note"] as const

export async function submitCampsiteEdit(user: AuthzUser, slug: string, proposal: CampsiteEditProposal): Promise<{ id: string; fields: string[] }> {
  if (!can(user, "campsite.suggest")) throw new CampsiteEditForbiddenError()
  const bad = NO_LINK_FIELDS.filter((f) => {
    const v = proposal[f]
    return v !== null && containsLinkStrict(v)
  })
  if (bad.length) throw new CampsiteEditLinkError([...bad])
  return prisma.$transaction(async (tx) => {
    // Aynı üyenin eşzamanlı gönderimleri sıraya girer (tek bekleyen kayıt kuralı).
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`
    const camp = await tx.campsite.findFirst({ where: { slug, status: "PUBLISHED" } })
    if (!camp) throw new CampsiteEditNotFoundError()
    const changes = editDiff(proposal, camp)
    const fields = Object.keys(changes)
    if (fields.length === 0 && !proposal.note) throw new CampsiteEditEmptyError()
    await tx.campsiteEdit.deleteMany({ where: { campsiteId: camp.id, submittedById: user.id, status: "PENDING" } })
    if ((await tx.campsiteEdit.count({ where: { submittedById: user.id, status: "PENDING" } })) >= MAX_PENDING_EDITS) throw new CampsiteEditPendingLimitError()
    const row = await tx.campsiteEdit.create({
      data: { campsiteId: camp.id, submittedById: user.id, changes: changes as Prisma.InputJsonObject, note: proposal.note },
      select: { id: true },
    })
    return { id: row.id, fields }
  })
}

export async function hasPendingEdit(campsiteId: string, userId: string): Promise<boolean> {
  return (await prisma.campsiteEdit.count({ where: { campsiteId, submittedById: userId, status: "PENDING" } })) > 0
}
