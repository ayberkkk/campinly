import "server-only"
import { trustedPostCount } from "@/lib/services/trust"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { lookupAdmin } from "@/lib/geo/admin"
import { nearbyCampsites, setCampsiteLocation } from "@/lib/geo/campsites"
import { randomBytes } from "node:crypto"
import { NEARBY_LIMIT, NEARBY_RADIUS_M, type SuggestInput } from "@/lib/validation/suggest"
import { containsLinkStrict } from "@/lib/validation/links"
import { Prisma } from "@/lib/generated/prisma/client"
import { can, type AuthzUser } from "@/lib/authz"
import { SUGGESTION_REJECT_REASON_LABEL, type SuggestionRejectReason } from "@/lib/admin-labels"
import { OutsideTurkeyError } from "@/lib/services/admin/errors"
import { campTitle } from "@/lib/ui/display-name"

/**
 * Üye kamp önerisi (aşama f, dilim 2). Öneri `status=PENDING, source=USER` olarak yazılır; moderatör onaylayana kadar hiçbir
 * herkese açık yüzeyde görünmez. Slug, mevcut slug'lar VE eski (yönlendirme) slug'lar dışında üretilir. Yeni üyeler
 * (approvedPostCount < NEW_USER_LINK_THRESHOLD) ad / açıklama / ücret notu / not alanlarında bağlantı, ayrıca web sitesi gönderemez.
 * Slug: bekleyen öneri geçici `oneri-<rastgele>` slug'ı taşır; GÜZEL slug onayda atanır (reddedilen öneri güzel slug'ı işgal etmez).
 * Kullanıcı başına en çok 10 bekleyen öneri.
 */

export class SuggestForbiddenError extends Error {}
export class SuggestLinkError extends Error {
  constructor(public fields: string[]) {
    super("link")
  }
}
/** Kullanıcının bekleyen önerisi tavanda. */
export class SuggestPendingLimitError extends Error {}
export const MAX_PENDING_PER_USER = 10

/** 300 m içindeki YAYINDAKİ kamplar (öneri formunda "bunlardan biri mi?" uyarısı); `displayName` sitenin görünen ad kuralıyla. */
export async function nearbyForSuggest(lat: number, lng: number): Promise<{ id: string; slug: string; name: string; displayName: string; distanceM: number }[]> {
  const near = await nearbyCampsites(lat, lng, NEARBY_RADIUS_M / 1000, NEARBY_LIMIT)
  if (!near.length) return []
  const info = new Map(
    (await prisma.campsite.findMany({ where: { id: { in: near.map((n) => n.id) } }, select: { id: true, kind: true, province: { select: { name: true } }, district: { select: { name: true } } } })).map((c) => [c.id, c]),
  )
  return near.map((n) => {
    const c = info.get(n.id)
    return { id: n.id, slug: n.slug, name: n.name, displayName: campTitle({ name: n.name, kind: c?.kind ?? "CAMP_SITE", district: c?.district ?? null, province: c?.province ?? null }).title, distanceM: Math.round(n.distanceM) }
  })
}

const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002"

/** Onayda GÜZEL slug: mevcut slug'lar ve yönlendirmeler dışında benzersiz. */
export async function freeSlug(tx: Prisma.TransactionClient, base: string): Promise<string> {
  const root = base || "kamp-alani"
  for (let i = 1; i < 50; i++) {
    const cand = i === 1 ? root : `${root}-${i}`
    const [c, r] = await Promise.all([tx.campsite.findUnique({ where: { slug: cand }, select: { id: true } }), tx.campsiteRedirect.findUnique({ where: { oldSlug: cand }, select: { id: true } })])
    if (!c && !r) return cand
  }
  return `${root}-${Math.random().toString(36).slice(2, 8)}`
}

/** Benzersizlik çakışmasında (P2002) işlemi bir kez daha dener. */
export async function retryOnUnique<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (isUnique(e)) return fn()
    throw e
  }
}

export async function createSuggestion(user: AuthzUser, input: SuggestInput): Promise<{ id: string; slug: string }> {
  if (!can(user, "campsite.suggest")) throw new SuggestForbiddenError()
  const db = await prisma.user.findUnique({ where: { id: user.id }, select: { approvedPostCount: true } })
  if (!db) throw new SuggestForbiddenError()
  if ((await trustedPostCount(user.id)) < getEnv().NEW_USER_LINK_THRESHOLD) {
    const bad: string[] = (["name", "description", "feeNote", "note"] as const).filter((f) => {
      const v = input[f]
      return typeof v === "string" && containsLinkStrict(v)
    })
    if (input.website) bad.push("website")
    if (bad.length) throw new SuggestLinkError(bad)
  }
  if ((await prisma.campsite.count({ where: { submittedById: user.id, status: "PENDING" } })) >= MAX_PENDING_PER_USER) throw new SuggestPendingLimitError()
  return retryOnUnique(() =>
    prisma.$transaction(async (tx) => {
      const admin = (await lookupAdmin(tx, [{ key: "k", lat: input.lat, lng: input.lng }])).get("k")
      if (!admin?.provinceId) throw new OutsideTurkeyError()
      const c = await tx.campsite.create({
        data: {
          slug: `oneri-${randomBytes(5).toString("hex")}`, name: input.name, kind: input.kind, source: "USER", status: "PENDING", submittedById: user.id,
          provinceId: admin.provinceId, districtId: admin.districtId ?? null,
          hasWater: input.hasWater, hasElectricity: input.hasElectricity, hasShower: input.hasShower, hasToilet: input.hasToilet,
          petsAllowed: input.petsAllowed, tentsAllowed: input.tentsAllowed, caravansAllowed: input.caravansAllowed, nearSea: input.nearSea, forested: input.forested,
          fee: input.fee, feeNote: input.feeNote, description: input.description, website: input.website, phone: input.phone, suggestionNote: input.note,
        },
        select: { id: true, slug: true },
      })
      await setCampsiteLocation(c.id, { lat: input.lat, lng: input.lng }, tx)
      return c
    }),
  )
}

export type OwnSuggestion = {
  id: string
  /** Görünen ad (sitenin ad kuralı). */
  name: string
  status: "PENDING" | "PUBLISHED" | "HIDDEN" | "REJECTED" | "MERGED"
  /** Yalnızca YAYINDAKİ öneride dolu (bekleyenin slug'ı geçicidir, bağlantı verilmez). */
  slug: string | null
  /** Yalnızca REJECTED: Türkçe red etiketi. */
  rejectReasonLabel: string | null
  createdAt: string
}

/** Üyenin kendi önerileri (tüm durumlar), en yeni önce, en çok 20. */
export async function listOwnSuggestions(userId: string): Promise<OwnSuggestion[]> {
  const rows = await prisma.campsite.findMany({
    where: { submittedById: userId, source: "USER" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: { id: true, name: true, kind: true, slug: true, status: true, rejectionReason: true, createdAt: true, province: { select: { name: true } }, district: { select: { name: true } } },
  })
  return rows.map((r) => ({
    id: r.id,
    name: campTitle({ name: r.name, kind: r.kind, district: r.district, province: r.province }).title,
    status: r.status,
    slug: r.status === "PUBLISHED" ? r.slug : null,
    rejectReasonLabel: r.status === "REJECTED" && r.rejectionReason ? (SUGGESTION_REJECT_REASON_LABEL[r.rejectionReason as SuggestionRejectReason] ?? null) : null,
    createdAt: r.createdAt.toISOString(),
  }))
}

/** Üyenin gönderdiği toplam öneri sayısı (tüm durumlar; yalnızca kendisine gösterilir). */
export async function countOwnSuggestions(userId: string): Promise<number> {
  return prisma.campsite.count({ where: { submittedById: userId, source: "USER" } })
}
