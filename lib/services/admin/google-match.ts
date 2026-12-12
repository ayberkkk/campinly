import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma, Prisma } from "@/lib/db"
import { getCampsiteCoords } from "@/lib/geo/campsites"
import { campsiteTag } from "@/lib/services/campsites"
import { GoogleDisabledError, isGoogleConfigured, isValidPlaceId, searchPlaceCandidates, type GoogleCandidate } from "@/lib/services/google-places"
import { writeAudit } from "./audit"
import { CampsiteUnavailableError } from "./errors"
import { assertFreshCan, campDisplayName, CAMP_NAME_SELECT, InvalidInputError } from "./shared"

/**
 * Google yer eşleştirme (aşama g, yalnızca admin: `google.match`). Admin Text Search adaylarından birini seçer;
 * yalnızca `googlePlaceId` saklanır (Google içeriği değil). Her değişiklik `AuditLog`'a (`campsite.google_match` / `campsite.google_unmatch`).
 */

export type GoogleMatchInfo = { enabled: boolean; placeId: string | null; checkedAt: string | null }
export type GoogleCandidateRow = GoogleCandidate & { distanceM: number; current: boolean }

export async function getGoogleMatchInfo(actor: AuthzUser, id: string): Promise<GoogleMatchInfo | null> {
  assertCan(actor, "google.match")
  const c = await prisma.campsite.findUnique({ where: { id }, select: { googlePlaceId: true, googlePlaceIdCheckedAt: true } })
  if (!c) return null
  return { enabled: isGoogleConfigured(), placeId: c.googlePlaceId, checkedAt: c.googlePlaceIdCheckedAt?.toISOString() ?? null }
}

/** İki nokta arası metre (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
}

/** Text Search adayları, kampa uzaklığa göre sıralı. Bayrak kapalıysa `GoogleDisabledError`, limitte `GoogleLimitError`. */
export async function findGoogleCandidates(actor: AuthzUser, id: string): Promise<GoogleCandidateRow[]> {
  assertCan(actor, "google.match")
  if (!isGoogleConfigured()) throw new GoogleDisabledError()
  const c = await prisma.campsite.findUnique({ where: { id }, select: { ...CAMP_NAME_SELECT, googlePlaceId: true } })
  const pos = (await getCampsiteCoords([id])).get(id)
  if (!c || !pos) throw new CampsiteUnavailableError()
  const rows = await searchPlaceCandidates(`${campDisplayName(c)} ${[c.district?.name, c.province?.name].filter(Boolean).join(" ")}`.trim(), pos.lat, pos.lng)
  return rows
    .map((r) => ({ ...r, distanceM: distanceM(pos, r), current: r.placeId === c.googlePlaceId }))
    .sort((a, b) => a.distanceM - b.distanceM)
}

export class GooglePlaceAlreadyLinkedError extends Error {
  constructor() {
    super("Bu Google yeri başka bir kampa zaten eşleşmiş. Önce o eşleşmeyi kaldır.")
    this.name = "GooglePlaceAlreadyLinkedError"
  }
}

/** Eşleştir (`placeId`) ya da kaldır (`null`). */
export async function setGooglePlaceId(actor: AuthzUser, input: { id: string; placeId: string | null; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "google.match")
  if (input.placeId !== null && !isValidPlaceId(input.placeId)) throw new InvalidInputError()
  let slug: string
  try {
    slug = await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "google.match")
      await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${input.id} FOR UPDATE`
      const c = await tx.campsite.findUnique({ where: { id: input.id }, select: { slug: true, status: true, googlePlaceId: true } })
      if (!c || c.status === "MERGED") throw new CampsiteUnavailableError()
      if (input.placeId) {
        const other = await tx.campsite.findFirst({ where: { googlePlaceId: input.placeId, id: { not: input.id } }, select: { id: true } })
        if (other) throw new GooglePlaceAlreadyLinkedError()
      }
      await tx.campsite.update({ where: { id: input.id }, data: { googlePlaceId: input.placeId, googlePlaceIdCheckedAt: input.placeId ? new Date() : null } })
      await writeAudit(tx, {
        actorId: actor.id,
        action: input.placeId ? "campsite.google_match" : "campsite.google_unmatch",
        targetType: "CAMPSITE",
        targetId: input.id,
        metadata: { placeId: input.placeId ?? c.googlePlaceId },
        ip: input.ip,
      })
      return c.slug
    })
  } catch (err) {
    // Eşzamanlı iki eşleştirme: DB benzersizliği (P2002) aynı kullanıcı hatasına çevrilir.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new GooglePlaceAlreadyLinkedError()
    throw err
  }
  return { tags: [campsiteTag(slug)] }
}
