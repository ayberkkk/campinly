import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { findDuplicateCandidates, type DuplicateCandidate } from "@/lib/geo/duplicates"
import { campTitle } from "@/lib/ui/display-name"
import { writeAudit } from "./audit"
import { assertFreshCan } from "./shared"

/**
 * Mükerrer adaylar (aşama f, dilim 2; yalnızca admin: `campsite.merge`). Kaynak: `findDuplicateCandidates` (200 m, benzerlik > 0.4).
 * "Farklı yerler" denilen çift `DuplicateDismissal`'a (aId < bId) yazılır ve bir daha listelenmez. Yalnızca iki ucu da
 * YAYINDAKİ çiftler listelenir (gizli/birleşmiş kamplar aday sayılmaz).
 */

export const DUPLICATE_PAGE_SIZE = 25

export type DuplicateSide = {
  id: string
  slug: string
  /** Sitenin görünen ad kuralıyla. */
  displayName: string
  province: string | null
  district: string | null
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  fee: "FREE" | "PAID" | "UNKNOWN"
  reviewCount: number
}
export type DuplicateRow = DuplicateCandidate & { aStatus: string; bStatus: string; a: DuplicateSide; b: DuplicateSide }
export type DuplicatePage = { items: DuplicateRow[]; total: number; page: number; pageCount: number; pageSize: number }

export async function listDuplicateCandidates(viewer: AuthzUser, page = 1, opts: { radiusM?: number; minSimilarity?: number } = {}): Promise<DuplicatePage> {
  assertCan(viewer, "campsite.merge")
  const cands = await findDuplicateCandidates({ limit: 2000, adminQueue: true, radiusM: opts.radiusM, minSimilarity: opts.minSimilarity })
  const pageCount = Math.max(Math.ceil(cands.length / DUPLICATE_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const slice = cands.slice((p - 1) * DUPLICATE_PAGE_SIZE, p * DUPLICATE_PAGE_SIZE)
  const ids = [...new Set(slice.flatMap((c) => [c.aId, c.bId]))]
  const info = new Map(
    (
      await prisma.campsite.findMany({
        where: { id: { in: ids } },
        select: { id: true, slug: true, name: true, kind: true, fee: true, reviewCount: true, province: { select: { name: true } }, district: { select: { name: true } } },
      })
    ).map((c): [string, DuplicateSide] => [
      c.id,
      { id: c.id, slug: c.slug, displayName: campTitle({ name: c.name, kind: c.kind, district: c.district, province: c.province }).title, province: c.province?.name ?? null, district: c.district?.name ?? null, kind: c.kind, fee: c.fee, reviewCount: c.reviewCount },
    ]),
  )
  const items = slice.flatMap((c): DuplicateRow[] => {
    const a = info.get(c.aId)
    const b = info.get(c.bId)
    return a && b ? [{ ...c, aStatus: "PUBLISHED", bStatus: "PUBLISHED", a, b }] : []
  })
  return { items, total: cands.length, page: p, pageCount, pageSize: DUPLICATE_PAGE_SIZE }
}

export async function dismissDuplicate(actor: AuthzUser, input: { aId: string; bId: string; ip?: string | null }): Promise<void> {
  assertCan(actor, "campsite.merge")
  const [aId, bId] = input.aId < input.bId ? [input.aId, input.bId] : [input.bId, input.aId]
  await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.merge")
    await tx.duplicateDismissal.upsert({ where: { aId_bId: { aId, bId } }, create: { aId, bId, dismissedBy: actor.id }, update: {} })
    await writeAudit(tx, { actorId: actor.id, action: "duplicate.dismiss", targetType: "CAMPSITE", targetId: aId, metadata: { otherId: bId }, ip: input.ip })
  })
}
