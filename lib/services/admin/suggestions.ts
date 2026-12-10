import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { type SuggestionRejectReason } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag } from "@/lib/services/campsites"
import { evaluateBadges } from "@/lib/services/badges"
import { freeSlug, retryOnUnique } from "@/lib/services/suggest"
import { slugify } from "@/lib/slug"
import type { SuggestionApprovedPayload, SuggestionRejectedPayload } from "@/lib/services/notifications"
import { nearbyCampsites } from "@/lib/geo/campsites"
import { userTag } from "@/lib/services/profile"
import { campTitle } from "@/lib/ui/display-name"
import { writeAudit } from "./audit"
import { clearCampsiteCaches } from "./campsites"
import { SuggestionStateError } from "./errors"
import { assertFreshCan } from "./shared"

/** Üye kamp önerileri kuyruğu (aşama f, dilim 2). Yetki: `suggestion.review` (moderatör+). Güzel slug ONAYDA atanır; sonra sabittir. */

export const SUGGESTION_PAGE_SIZE = 20

export type SuggestionRow = {
  id: string
  slug: string
  name: string
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  displayName: string
  description: string | null
  note: string | null
  fee: "FREE" | "PAID" | "UNKNOWN"
  feeNote: string | null
  website: string | null
  phone: string | null
  amenities: Record<string, boolean | null>
  lat: number | null
  lng: number | null
  province: string | null
  district: string | null
  createdAt: string
  submitter: { id: string; username: string; displayName: string; approvedPostCount: number } | null
  /** 300 m içindeki yayındaki kamplar. */
  nearby: { id: string; slug: string; name: string; distanceM: number }[]
}
export type SuggestionPage = { items: SuggestionRow[]; total: number; page: number; pageCount: number; pageSize: number }

export async function listSuggestions(viewer: AuthzUser, page = 1): Promise<SuggestionPage> {
  assertCan(viewer, "suggestion.review")
  const where = { status: "PENDING", source: "USER" } as const
  const total = await prisma.campsite.count({ where })
  const pageCount = Math.max(Math.ceil(total / SUGGESTION_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const rows = await prisma.campsite.findMany({
    where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (p - 1) * SUGGESTION_PAGE_SIZE, take: SUGGESTION_PAGE_SIZE,
    include: { province: { select: { name: true } }, district: { select: { name: true } }, submittedBy: { select: { id: true, username: true, displayName: true, approvedPostCount: true, status: true } } },
  })
  const locs = rows.length
    ? await prisma.$queryRaw<{ id: string; lat: number; lng: number }[]>`SELECT "id", ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "id" = ANY(${rows.map((r) => r.id)}::text[]) AND "location" IS NOT NULL`
    : []
  const loc = new Map(locs.map((l) => [l.id, l]))
  const items = await Promise.all(
    rows.map(async (c): Promise<SuggestionRow> => {
      const l = loc.get(c.id)
      const nearby = l ? (await nearbyCampsites(l.lat, l.lng, 0.3, 5)).map((n) => ({ id: n.id, slug: n.slug, name: n.name, distanceM: Math.round(n.distanceM) })) : []
      return {
        id: c.id, slug: c.slug, name: c.name, kind: c.kind,
        displayName: campTitle({ name: c.name, kind: c.kind, district: c.district, province: c.province }).title,
        description: c.description, note: c.suggestionNote, fee: c.fee, feeNote: c.feeNote, website: c.website, phone: c.phone,
        amenities: { hasWater: c.hasWater, hasElectricity: c.hasElectricity, hasShower: c.hasShower, hasToilet: c.hasToilet, petsAllowed: c.petsAllowed, tentsAllowed: c.tentsAllowed, caravansAllowed: c.caravansAllowed, nearSea: c.nearSea, forested: c.forested },
        lat: l?.lat ?? null, lng: l?.lng ?? null, province: c.province?.name ?? null, district: c.district?.name ?? null, createdAt: c.createdAt.toISOString(),
        submitter: c.submittedBy && c.submittedBy.status !== "DELETED" ? { id: c.submittedBy.id, username: c.submittedBy.username, displayName: c.submittedBy.displayName, approvedPostCount: c.submittedBy.approvedPostCount } : null,
        nearby,
      }
    }),
  )
  return { items, total, page: p, pageCount, pageSize: SUGGESTION_PAGE_SIZE }
}

/** Bekleyen öneri sayısı (yönetim kenar çubuğu rozeti). */
export async function countPendingSuggestions(viewer: AuthzUser): Promise<number> {
  assertCan(viewer, "suggestion.review")
  return prisma.campsite.count({ where: { status: "PENDING", source: "USER" } })
}

type Notifiable = { submittedById: string | null; submitterStatus: string | undefined }

async function notify(tx: Prisma.TransactionClient, n: Notifiable, type: "SUGGESTION_APPROVED" | "SUGGESTION_REJECTED", payload: SuggestionApprovedPayload | SuggestionRejectedPayload) {
  if (n.submittedById && n.submitterStatus !== "DELETED") await tx.notification.create({ data: { userId: n.submittedById, type, payload: payload as unknown as Prisma.InputJsonObject } })
}

async function lockPending(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${id} FOR UPDATE`
  const c = await tx.campsite.findUnique({
    where: { id },
    include: { province: { select: { name: true } }, district: { select: { name: true } }, submittedBy: { select: { status: true } } },
  })
  if (!c || c.status !== "PENDING" || c.source !== "USER") throw new SuggestionStateError()
  return c
}

export async function approveSuggestion(actor: AuthzUser, input: { id: string; ip?: string | null }): Promise<{ slug: string; tags: string[] }> {
  assertCan(actor, "suggestion.review")
  const c = await retryOnUnique(() =>
    prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "suggestion.review")
      const c = await lockPending(tx, input.id)
      const slug = await freeSlug(tx, slugify(c.name))
      await tx.campsite.update({ where: { id: c.id }, data: { status: "PUBLISHED", slug, reviewedById: actor.id } })
      const counted = !!c.submittedById && c.submittedBy?.status !== "DELETED"
      if (counted) await tx.user.update({ where: { id: c.submittedById! }, data: { approvedPostCount: { increment: 1 } } })
      await notify(tx, { submittedById: c.submittedById, submitterStatus: c.submittedBy?.status }, "SUGGESTION_APPROVED", {
        campsiteSlug: slug, campsiteName: campTitle({ name: c.name, kind: c.kind, district: c.district, province: c.province }).title,
      })
      await writeAudit(tx, { actorId: actor.id, action: "suggestion.approve", targetType: "CAMPSITE", targetId: c.id, metadata: { targetUserId: c.submittedById, slug }, ip: input.ip })
      return { ...c, slug, counted }
    }),
  )
  clearCampsiteCaches()
  if (c.counted) await evaluateBadges(c.submittedById!)
  return { slug: c.slug, tags: [campsiteTag(c.slug), ...(c.submittedById ? [userTag(c.submittedById)] : [])] }
}

export async function rejectSuggestion(
  actor: AuthzUser,
  input: { id: string; reason: SuggestionRejectReason; note?: string | null; duplicateOfId?: string; ip?: string | null },
): Promise<{ tags: string[] }> {
  assertCan(actor, "suggestion.review")
  const c = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "suggestion.review")
    const c = await lockPending(tx, input.id)
    let duplicateSlug: string | undefined
    if (input.reason === "DUPLICATE" && input.duplicateOfId) {
      duplicateSlug = (await tx.campsite.findFirst({ where: { id: input.duplicateOfId, status: "PUBLISHED" }, select: { slug: true } }))?.slug
    }
    await tx.campsite.update({ where: { id: c.id }, data: { status: "REJECTED", rejectionReason: input.reason, reviewedById: actor.id } })
    await notify(tx, { submittedById: c.submittedById, submitterStatus: c.submittedBy?.status }, "SUGGESTION_REJECTED", {
      campsiteName: c.name, reason: input.reason, ...(duplicateSlug ? { duplicateSlug } : {}),
    })
    await writeAudit(tx, {
      actorId: actor.id, action: "suggestion.reject", targetType: "CAMPSITE", targetId: c.id,
      metadata: { targetUserId: c.submittedById, rejectReason: input.reason, note: input.note ?? null, duplicateOfId: duplicateSlug ? input.duplicateOfId ?? null : null },
      ip: input.ip,
    })
    return c
  })
  clearCampsiteCaches()
  return { tags: [campsiteTag(c.slug), ...(c.submittedById ? [userTag(c.submittedById)] : [])] }
}
