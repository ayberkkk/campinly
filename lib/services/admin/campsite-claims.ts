import "server-only"
import { CLAIM_REJECT_REASONS, type ClaimRejectReason } from "@/lib/admin-labels"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag } from "@/lib/services/campsites"
import type { CampsiteClaimPayload } from "@/lib/services/notifications"
import { campTitle } from "@/lib/ui/display-name"
import { writeAudit } from "./audit"
import { ClaimConflictError, ClaimSelfApprovalError, ClaimStateError, ClaimUserInactiveError } from "./errors"
import { assertFreshCan } from "./shared"

/**
 * İşletme başvuruları (moderatör+: `campsite.claim.review`; sahipliği kaldırma yalnızca admin: `campsite.claim.revoke`).
 * Onay tek transaction: önce KAMP satırı kilitlenir (aynı kampa iki onay sıraya girer; kaybeden `ClaimConflictError`), sonra başvuru satırı.
 * Gizlilik: başvuranın adı/telefonu/notu yalnızca bu yönetim okumalarında döner.
 */
export const CLAIM_PAGE_SIZE = 20
export type ClaimTab = "pending" | "approved"

export type CampsiteClaimRow = {
  id: string
  status: "PENDING" | "APPROVED" | "REJECTED" | "REVOKED"
  campsite: { id: string; slug: string; title: string; place: string; phone: string | null; website: string | null }
  contactName: string
  role: "OWNER" | "MANAGER" | "STAFF"
  phone: string
  note: string | null
  createdAt: string
  reviewedAt: string | null
  user: { id: string; username: string; displayName: string } | null
}
export type CampsiteClaimPage = { items: CampsiteClaimRow[]; total: number; page: number; pageCount: number; counts: { pending: number; approved: number } }

const PLACE = { province: { select: { name: true } }, district: { select: { name: true } } } as const
/** Yayından kalkmış kampın başvurusu kuyrukta beklemez. */
const PENDING = { status: "PENDING", campsite: { status: "PUBLISHED" } } as const satisfies Prisma.CampsiteClaimWhereInput
/** Onaylı sekme: kampın şu anki sahibi hâlâ bu başvurunun sahibi. */
const approvedWhere = (): Prisma.CampsiteClaimWhereInput => ({ status: "APPROVED", campsite: { status: "PUBLISHED", ownerId: { not: null } } })

export async function countPendingClaims(viewer: AuthzUser): Promise<number> {
  assertCan(viewer, "campsite.claim.review")
  return prisma.campsiteClaim.count({ where: PENDING })
}

export async function listCampsiteClaims(viewer: AuthzUser, tab: ClaimTab = "pending", page = 1): Promise<CampsiteClaimPage> {
  assertCan(viewer, "campsite.claim.review")
  const where = tab === "pending" ? PENDING : approvedWhere()
  const [pending, approved] = await Promise.all([prisma.campsiteClaim.count({ where: PENDING }), prisma.campsiteClaim.count({ where: approvedWhere() })])
  const total = tab === "pending" ? pending : approved
  const pageCount = Math.max(Math.ceil(total / CLAIM_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const rows = await prisma.campsiteClaim.findMany({
    where,
    orderBy: tab === "pending" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ reviewedAt: "desc" }, { id: "asc" }],
    skip: (p - 1) * CLAIM_PAGE_SIZE,
    take: CLAIM_PAGE_SIZE,
    include: { campsite: { include: PLACE }, user: { select: { id: true, username: true, displayName: true, status: true } } },
  })
  return {
    total,
    page: p,
    pageCount,
    counts: { pending, approved },
    items: rows.map((r) => ({
      id: r.id,
      status: r.status,
      campsite: {
        id: r.campsite.id,
        slug: r.campsite.slug,
        title: campTitle(r.campsite).title,
        place: [r.campsite.province?.name, r.campsite.district?.name].filter(Boolean).join(" / "),
        phone: r.campsite.phone,
        website: r.campsite.website,
      },
      contactName: r.contactName,
      role: r.role,
      phone: r.phone,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      user: r.user.status === "DELETED" ? null : { id: r.user.id, username: r.user.username, displayName: r.user.displayName },
    })),
  }
}

type Tx = Prisma.TransactionClient

/** Başvurana bildirim (silinmiş üyeye yazılmaz). */
export async function notifyClaim(tx: Tx, userId: string, type: "CLAIM_APPROVED" | "CLAIM_REJECTED", camp: { slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; district?: { name: string } | null; province?: { name: string } | null }, reason?: ClaimRejectReason | "other_approved") {
  const u = await tx.user.findUnique({ where: { id: userId }, select: { status: true } })
  if (!u || u.status === "DELETED") return
  const payload: CampsiteClaimPayload = { campsiteSlug: camp.slug, campsiteName: campTitle(camp).title, ...(reason ? { reason } : {}) }
  await tx.notification.create({ data: { userId, type, payload: payload as Prisma.InputJsonObject } })
}

/** Bekleyen başvuruları reddeder (kamp sahiplendi) ve başvuranlara bildirir. */
export async function rejectOthersOnOwned(tx: Tx, campsiteId: string, actorId: string | null, exceptClaimId?: string): Promise<number> {
  // Önce satırları kilitle (eşzamanlı bir moderatör reddi bekler), sonra yalnızca hâlâ PENDING olanları güncelle ve bildir.
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CampsiteClaim" WHERE "campsiteId" = ${campsiteId} AND "status" = 'PENDING' ORDER BY "id" FOR UPDATE`
  const ids = locked.map((l) => l.id).filter((i) => i !== exceptClaimId)
  if (!ids.length) return 0
  const others = await tx.campsiteClaim.findMany({ where: { id: { in: ids }, status: "PENDING" }, select: { id: true, userId: true } })
  if (!others.length) return 0
  const camp = await tx.campsite.findUniqueOrThrow({ where: { id: campsiteId }, include: PLACE })
  await tx.campsiteClaim.updateMany({ where: { id: { in: others.map((o) => o.id) }, status: "PENDING" }, data: { status: "REJECTED", rejectionReason: "other_approved", reviewedById: actorId, reviewedAt: new Date() } })
  for (const o of others) await notifyClaim(tx, o.userId, "CLAIM_REJECTED", camp, "other_approved")
  return others.length
}

async function lockCampsite(tx: Tx, campsiteId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${campsiteId} FOR UPDATE`
  return tx.campsite.findUnique({ where: { id: campsiteId }, include: PLACE })
}
async function lockClaim(tx: Tx, id: string, status: "PENDING" | "APPROVED") {
  await tx.$queryRaw`SELECT "id" FROM "CampsiteClaim" WHERE "id" = ${id} FOR UPDATE`
  const c = await tx.campsiteClaim.findUnique({ where: { id }, include: { user: { select: { status: true } } } })
  if (!c) throw new ClaimStateError()
  // Eşzamanlı onayın kaybedeni: başvurusu az önce "başka başvuru onaylandı" diye düştü => çakışma.
  if (c.status === "REJECTED" && c.rejectionReason === "other_approved" && status === "PENDING") throw new ClaimConflictError()
  if (c.status !== status) throw new ClaimStateError()
  return c
}

export async function approveCampsiteClaim(actor: AuthzUser, input: { id: string; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "campsite.claim.review")
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.claim.review")
    // Kilit sırası: önce kamp, sonra başvuru (aynı kampa eşzamanlı onaylar kilitte sıraya girer; ters sıra kilitlenme üretirdi).
    const pre = await tx.campsiteClaim.findUnique({ where: { id: input.id }, select: { campsiteId: true } })
    if (!pre) throw new ClaimStateError()
    const preUser = await tx.campsiteClaim.findUnique({ where: { id: input.id }, select: { userId: true } })
    if (!preUser) throw new ClaimStateError()
    if (preUser.userId === actor.id) throw new ClaimSelfApprovalError()
    // Kilit sırası: kamp, başvuru, başvuran üye. (Üyeyi başa almak eşzamanlı onaylarda kilitlenme üretir: kaybedenin üyesi, kazananın bildirim FK'sini bekletir.)
    // Üye kilidi, hesap silme ownerId'yi null'larken onayın commit olmasını önler.
    const camp = await lockCampsite(tx, pre.campsiteId)
    const claim = await lockClaim(tx, input.id, "PENDING")
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${preUser.userId} FOR UPDATE`
    if (!camp || camp.status !== "PUBLISHED") throw new ClaimStateError()
    const claimant = await tx.user.findUnique({ where: { id: claim.userId }, select: { status: true, emailVerified: true } })
    if (!claimant || claimant.status !== "ACTIVE" || !claimant.emailVerified) throw new ClaimUserInactiveError()
    if (camp.ownerId) throw new ClaimConflictError()
    const now = new Date()
    await tx.campsite.update({ where: { id: camp.id }, data: { ownerId: claim.userId } })
    await tx.campsiteClaim.update({ where: { id: claim.id }, data: { status: "APPROVED", reviewedById: actor.id, reviewedAt: now, rejectionReason: null } })
    const rejected = await rejectOthersOnOwned(tx, camp.id, actor.id, claim.id)
    await notifyClaim(tx, claim.userId, "CLAIM_APPROVED", camp)
    await writeAudit(tx, { actorId: actor.id, action: "campsite.claim_approve", targetType: "CAMPSITE", targetId: camp.id, metadata: { targetUserId: claim.userId, claimId: claim.id, role: claim.role, rejectedOthers: rejected }, ip: input.ip })
    return camp.slug
  })
  return { tags: [campsiteTag(slug)] }
}

export async function rejectCampsiteClaim(actor: AuthzUser, input: { id: string; reason: ClaimRejectReason; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "campsite.claim.review")
  if (!(CLAIM_REJECT_REASONS as readonly string[]).includes(input.reason)) throw new ClaimStateError()
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.claim.review")
    const claim = await lockClaim(tx, input.id, "PENDING")
    const camp = await tx.campsite.findUniqueOrThrow({ where: { id: claim.campsiteId }, include: PLACE })
    await tx.campsiteClaim.update({ where: { id: claim.id }, data: { status: "REJECTED", rejectionReason: input.reason, reviewedById: actor.id, reviewedAt: new Date() } })
    await notifyClaim(tx, claim.userId, "CLAIM_REJECTED", camp, input.reason)
    await writeAudit(tx, { actorId: actor.id, action: "campsite.claim_reject", targetType: "CAMPSITE", targetId: camp.id, metadata: { targetUserId: claim.userId, claimId: claim.id, rejectReason: input.reason }, ip: input.ip })
    return camp.slug
  })
  return { tags: [campsiteTag(slug)] }
}

/** Sahipliği kaldırır (yalnızca admin). `id`: ONAYLI başvurunun kimliği. Üyeye bildirim gitmez. */
export async function revokeCampsiteClaim(actor: AuthzUser, input: { id: string; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "campsite.claim.revoke")
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.claim.revoke")
    const pre = await tx.campsiteClaim.findUnique({ where: { id: input.id }, select: { campsiteId: true } })
    if (!pre) throw new ClaimStateError()
    const camp = await lockCampsite(tx, pre.campsiteId)
    const claim = await lockClaim(tx, input.id, "APPROVED")
    if (!camp) throw new ClaimStateError()
    if (camp.ownerId === claim.userId) await tx.campsite.update({ where: { id: camp.id }, data: { ownerId: null } })
    await tx.campsiteClaim.update({ where: { id: claim.id }, data: { status: "REVOKED", reviewedById: actor.id, reviewedAt: new Date() } })
    await writeAudit(tx, { actorId: actor.id, action: "campsite.claim_revoke", targetType: "CAMPSITE", targetId: camp.id, metadata: { targetUserId: claim.userId, claimId: claim.id }, ip: input.ip })
    return camp.slug
  })
  return { tags: [campsiteTag(slug)] }
}
