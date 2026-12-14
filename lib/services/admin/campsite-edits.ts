import "server-only"
import type { EditRejectReason } from "@/lib/admin-labels"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag } from "@/lib/services/campsites"
import type { CampsiteEditPayload } from "@/lib/services/notifications"
import { campTitle } from "@/lib/ui/display-name"
import { readChanges, type EditField } from "@/lib/validation/campsite-edit"
import { writeAudit } from "./audit"
import { applyCampsiteUpdate, clearCampsiteCaches } from "./campsites"
import { EditSelectionError, SuggestionStateError } from "./errors"
import { assertFreshCan } from "./shared"

/** Üye bilgi düzeltmeleri kuyruğu. Yetki `suggestion.review` (moderatör+). Onay, seçilen alanları uygular ve OSM'ye karşı kilitler. */
export const EDIT_PAGE_SIZE = 20

export type CampsiteEditRow = {
  id: string
  campsite: { id: string; slug: string; title: string; place: string }
  changes: { field: EditField; from: string | boolean | null; to: string | boolean }[]
  note: string | null
  createdAt: string
  submitter: { id: string; username: string; approvedPostCount: number } | null
}
export type CampsiteEditPage = { items: CampsiteEditRow[]; total: number; page: number; pageCount: number }

const PLACE = { province: { select: { name: true } }, district: { select: { name: true } } } as const
/** Yayından kalkmış kampın düzeltmesi kuyrukta beklemez. */
const PENDING = { status: "PENDING", campsite: { status: "PUBLISHED" } } as const satisfies Prisma.CampsiteEditWhereInput

export async function countPendingEdits(viewer: AuthzUser): Promise<number> {
  assertCan(viewer, "suggestion.review")
  return prisma.campsiteEdit.count({ where: PENDING })
}

export async function listCampsiteEdits(viewer: AuthzUser, page = 1): Promise<CampsiteEditPage> {
  assertCan(viewer, "suggestion.review")
  const total = await prisma.campsiteEdit.count({ where: PENDING })
  const pageCount = Math.max(Math.ceil(total / EDIT_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const rows = await prisma.campsiteEdit.findMany({
    where: PENDING,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (p - 1) * EDIT_PAGE_SIZE,
    take: EDIT_PAGE_SIZE,
    include: { campsite: { include: PLACE }, submittedBy: { select: { id: true, username: true, approvedPostCount: true, status: true } } },
  })
  return {
    total,
    page: p,
    pageCount,
    items: rows.map((r) => {
      const cur = r.campsite as unknown as Record<string, string | boolean | null>
      return {
        id: r.id,
        campsite: {
          id: r.campsite.id,
          slug: r.campsite.slug,
          title: campTitle(r.campsite).title,
          place: [r.campsite.province?.name, r.campsite.district?.name].filter(Boolean).join(" / "),
        },
        changes: (Object.entries(readChanges(r.changes)) as [EditField, string | boolean][]).map(([field, to]) => ({ field, from: cur[field] ?? null, to })),
        note: r.note,
        createdAt: r.createdAt.toISOString(),
        submitter:
          r.submittedBy && r.submittedBy.status !== "DELETED"
            ? { id: r.submittedBy.id, username: r.submittedBy.username, approvedPostCount: r.submittedBy.approvedPostCount }
            : null,
      }
    }),
  }
}

async function lockPending(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "CampsiteEdit" WHERE "id" = ${id} FOR UPDATE`
  const e = await tx.campsiteEdit.findUnique({ where: { id }, include: { campsite: { include: PLACE }, submittedBy: { select: { status: true } } } })
  if (!e || e.status !== "PENDING" || e.campsite.status !== "PUBLISHED") throw new SuggestionStateError()
  return e
}
type Locked = Awaited<ReturnType<typeof lockPending>>

async function notify(tx: Prisma.TransactionClient, e: Locked, type: "CAMPSITE_EDIT_APPROVED" | "CAMPSITE_EDIT_REJECTED", name: string, reason?: EditRejectReason) {
  if (!e.submittedById || e.submittedBy?.status === "DELETED") return
  const payload: CampsiteEditPayload = { campsiteSlug: e.campsite.slug, campsiteName: name, ...(reason ? { reason } : {}) }
  await tx.notification.create({ data: { userId: e.submittedById, type, payload: payload as Prisma.InputJsonObject } })
}

/**
 * `fields`: uygulanacak alanlar (önerilenlerin alt kümesi). Alan önerilmişse en az biri seçilmeli; yalnızca not içeren
 * kayıtta boş liste "incelendi" demektir ve kampı değiştirmez.
 */
export async function approveCampsiteEdit(actor: AuthzUser, input: { id: string; fields: string[]; ip?: string | null }): Promise<{ applied: string[]; tags: string[] }> {
  assertCan(actor, "suggestion.review")
  const out = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "suggestion.review")
    const e = await lockPending(tx, input.id)
    const proposed = readChanges(e.changes)
    const picked = Object.fromEntries(Object.entries(proposed).filter(([f]) => input.fields.includes(f)))
    if (Object.keys(proposed).length > 0 && Object.keys(picked).length === 0) throw new EditSelectionError()
    const res = await applyCampsiteUpdate(tx, actor, { id: e.campsiteId, ...picked }, { ip: input.ip })
    await tx.campsiteEdit.update({ where: { id: e.id }, data: { status: "APPROVED", reviewedById: actor.id, reviewedAt: new Date() } })
    if (e.submittedById && e.submittedBy?.status !== "DELETED" && res.changed.length) {
      await tx.user.update({ where: { id: e.submittedById }, data: { approvedPostCount: { increment: 1 } } })
    }
    const after = await tx.campsite.findUniqueOrThrow({ where: { id: e.campsiteId }, include: PLACE })
    await notify(tx, e, "CAMPSITE_EDIT_APPROVED", campTitle(after).title)
    await writeAudit(tx, {
      actorId: actor.id, action: "campsite_edit.approve", targetType: "CAMPSITE", targetId: e.campsiteId,
      metadata: { targetUserId: e.submittedById, fields: Object.keys(picked).join(",") || null }, ip: input.ip,
    })
    return { applied: res.changed, slug: e.campsite.slug }
  })
  if (out.applied.length) clearCampsiteCaches()
  return { applied: out.applied, tags: [campsiteTag(out.slug)] }
}

export async function rejectCampsiteEdit(actor: AuthzUser, input: { id: string; reason: EditRejectReason; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "suggestion.review")
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "suggestion.review")
    const e = await lockPending(tx, input.id)
    await tx.campsiteEdit.update({ where: { id: e.id }, data: { status: "REJECTED", rejectionReason: input.reason, reviewedById: actor.id, reviewedAt: new Date() } })
    await notify(tx, e, "CAMPSITE_EDIT_REJECTED", campTitle(e.campsite).title, input.reason)
    await writeAudit(tx, {
      actorId: actor.id, action: "campsite_edit.reject", targetType: "CAMPSITE", targetId: e.campsiteId,
      metadata: { targetUserId: e.submittedById, rejectReason: input.reason }, ip: input.ip,
    })
    return e.campsite.slug
  })
  return { tags: [campsiteTag(slug)] }
}
