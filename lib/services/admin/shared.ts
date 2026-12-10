import "server-only"
import { assertCan, ForbiddenError, type AuthzUser } from "@/lib/authz"
import { ADMIN_REPORT_TARGETS, type AdminReportTarget } from "@/lib/admin-labels"
import type { Prisma } from "@/lib/generated/prisma/client"
import { campTitle } from "@/lib/ui/display-name"
import { UnsupportedTargetError } from "./errors"

/** Yönetim servislerinin ortak yardımcıları (tek yer: foto sayacı, depo anahtarları, aktör doğrulama, kamp görünen adı, girdi korumaları). */

type Tx = Prisma.TransactionClient

/** Kamp görünen adı için gereken alanlar (select'e yay). */
export const CAMP_NAME_SELECT = { name: true, kind: true, district: { select: { name: true } }, province: { select: { name: true } } } as const

/** Sitenin kullandığı görünen ad kuralı (`campTitle`): "1" gibi çöp OSM adları "Kaş'ta kamp alanı" olur. */
export function campDisplayName(c: { name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; district?: { name: string } | null; province?: { name: string } | null }): string {
  return campTitle(c).title
}

/** Kampın `photoCount` değerini yayındaki fotoğraflardan yeniden hesaplar. */
export function recountPhotos(tx: Tx, campsiteId: string) {
  return tx.$executeRaw`UPDATE "Campsite" c SET "photoCount" = (SELECT count(*)::int FROM "Photo" p WHERE p."campsiteId" = c."id" AND p."status" = 'PUBLISHED') WHERE c."id" = ${campsiteId}`
}

/** Bir fotoğrafın depodaki tüm nesne anahtarları (asıl + varyantlar). */
export function photoStorageKeys(p: { storageKey: string; variants: unknown }): string[] {
  const keys = new Set<string>([p.storageKey])
  for (const k of Object.values((p.variants ?? {}) as Record<string, unknown>)) if (typeof k === "string") keys.add(k)
  return [...keys]
}

/** Aktörün satırını transaction içinde yeniden okur (rol/askı/silinme değişmiş olabilir); yoksa Forbidden. */
export async function freshActor(tx: Tx, actor: AuthzUser): Promise<AuthzUser> {
  const row = await tx.user.findUnique({ where: { id: actor.id }, select: { role: true, status: true, suspendedUntil: true, emailVerified: true } })
  if (!row) throw new ForbiddenError("admin.access")
  return { ...actor, role: row.role, status: row.status, suspendedUntil: row.suspendedUntil, emailVerified: !!row.emailVerified }
}

/** Transaction içinde aktörü canlı DB durumuyla yeniden doğrulayıp `can()` denetler. */
export async function assertFreshCan(tx: Tx, actor: AuthzUser, action: Parameters<typeof assertCan>[1], resource?: Parameters<typeof assertCan>[2]): Promise<AuthzUser> {
  const fresh = await freshActor(tx, actor)
  assertCan(fresh, action, resource)
  return fresh
}

/** Servis katmanı girdi korumaları (action'daki Zod'a güvenmeden). */
export function assertTargetType(t: string): asserts t is AdminReportTarget {
  if (!(ADMIN_REPORT_TARGETS as readonly string[]).includes(t)) throw new UnsupportedTargetError()
}
export class InvalidInputError extends Error {}
export function assertOneOf<T extends string>(v: unknown, allowed: readonly T[]): asserts v is T {
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) throw new InvalidInputError()
}
