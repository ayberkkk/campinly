import "server-only"
import { CLAIM_REJECT_REASON_LABEL } from "@/lib/admin-labels"
import { can, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { campTitle } from "@/lib/ui/display-name"
import type { ClaimInput } from "@/lib/validation/campsite-claim"
import { containsLinkStrict } from "@/lib/validation/links"

/**
 * "Burası benim işletmem" başvurusu (üye tarafı). Sahipliği moderatör elle doğrular (lib/services/admin/campsite-claims.ts).
 * Üye ve kamp başına TEK bekleyen başvuru (yenisi eskisinin yerine geçer); üyenin toplam bekleyeni en çok 3.
 * Gizlilik: contactName/phone/note yalnızca yönetimde ve başvuranın kendisine döner; herkese açık okumalar yalnızca `verifiedOwner` bayrağını bilir.
 */
export class ClaimForbiddenError extends Error {}
export class ClaimNotFoundError extends Error {}
/** Kampın sahibi var (başkası ya da başvuranın kendisi). */
export class ClaimAlreadyOwnedError extends Error {
  constructor(public byViewer: boolean) {
    super("owned")
  }
}
export class ClaimPendingLimitError extends Error {}
export class ClaimLinkError extends Error {}
export const MAX_PENDING_CLAIMS = 3

export async function submitCampsiteClaim(user: AuthzUser, slug: string, input: Pick<ClaimInput, "contactName" | "role" | "phone" | "note">): Promise<{ id: string; replaced: boolean }> {
  if (!can(user, "campsite.suggest")) throw new ClaimForbiddenError()
  if (input.note && containsLinkStrict(input.note)) throw new ClaimLinkError()
  return prisma.$transaction(async (tx) => {
    // Aynı üyenin eşzamanlı gönderimleri sıraya girer (tek bekleyen + üst sınır kuralları).
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`
    // Kilit sırası onayla aynı: kullanıcı, kamp. Onay commit olurken eşzamanlı başvuru sahipli kampta yetim bekleyen bırakmaz.
    const found = await tx.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true } })
    if (!found) throw new ClaimNotFoundError()
    await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${found.id} FOR UPDATE`
    const camp = await tx.campsite.findFirst({ where: { id: found.id, status: "PUBLISHED" }, select: { id: true, ownerId: true } })
    if (!camp) throw new ClaimNotFoundError()
    if (camp.ownerId) throw new ClaimAlreadyOwnedError(camp.ownerId === user.id)
    const replaced = (await tx.campsiteClaim.deleteMany({ where: { campsiteId: camp.id, userId: user.id, status: "PENDING" } })).count > 0
    if ((await tx.campsiteClaim.count({ where: { userId: user.id, status: "PENDING" } })) >= MAX_PENDING_CLAIMS) throw new ClaimPendingLimitError()
    const row = await tx.campsiteClaim.create({
      data: { campsiteId: camp.id, userId: user.id, contactName: input.contactName, role: input.role, phone: input.phone, note: input.note },
      select: { id: true },
    })
    return { id: row.id, replaced }
  })
}

/** Hafif sahiplik denetimi (bilgi sayfası, kamp satırı): başvuru verisini okumaz. */
export async function isCampsiteOwner(slug: string, userId: string): Promise<boolean> {
  return (await prisma.campsite.count({ where: { slug, status: "PUBLISHED", ownerId: userId } })) > 0
}

export type ClaimContext = {
  campsiteId: string
  /** Kampın doğrulanmış işletmecisi var mı. */
  hasOwner: boolean
  /** Bakan üye bu kampın işletmecisi mi. */
  ownedByViewer: boolean
  /** Yalnızca bakanın kendi bekleyen başvurusu (forma geri doldurmak için). */
  pendingClaim: { id: string; createdAt: string; contactName: string; role: "OWNER" | "MANAGER" | "STAFF"; phone: string; note: string | null } | null
}

/** Başvuru / kamp sayfası bağlamı (kişiye özel: ÖNBELLEĞE ALMA). Kamp yayında değilse null. */
export async function getClaimContext(slug: string, userId?: string | null): Promise<ClaimContext | null> {
  const camp = await prisma.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true, ownerId: true } })
  if (!camp) return null
  const pending = userId ? await prisma.campsiteClaim.findFirst({ where: { campsiteId: camp.id, userId, status: "PENDING" }, orderBy: { createdAt: "desc" } }) : null
  return {
    campsiteId: camp.id,
    hasOwner: camp.ownerId !== null,
    ownedByViewer: !!userId && camp.ownerId === userId,
    pendingClaim: pending
      ? { id: pending.id, createdAt: pending.createdAt.toISOString(), contactName: pending.contactName, role: pending.role, phone: pending.phone, note: pending.note }
      : null,
  }
}

export type MyClaims = {
  owned: { slug: string; title: string; place: string }[]
  /** Bekleyen + son reddedilen/kaldırılan başvurular (onaylananlar `owned` içinde), yeniden eskiye, en çok 10. */
  claims: { id: string; status: "PENDING" | "REJECTED" | "REVOKED"; createdAt: string; reviewedAt: string | null; reasonLabel: string | null; campsite: { slug: string; title: string } }[]
}

const PLACE = { province: { select: { name: true } }, district: { select: { name: true } } } as const

/** Hesap sayfası: üyenin sahip olduğu kamplar ve başvuruları (kişiye özel). */
export async function listMyClaims(userId: string): Promise<MyClaims> {
  const [owned, claims] = await Promise.all([
    prisma.campsite.findMany({ where: { ownerId: userId, status: "PUBLISHED" }, orderBy: { name: "asc" }, take: 50, include: PLACE }),
    prisma.campsiteClaim.findMany({
      where: { userId, status: { in: ["PENDING", "REJECTED", "REVOKED"] }, campsite: { status: "PUBLISHED" } },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { campsite: { include: PLACE } },
    }),
  ])
  return {
    owned: owned.map((c) => ({ slug: c.slug, title: campTitle(c).title, place: [c.province?.name, c.district?.name].filter(Boolean).join(" / ") })),
    claims: claims.map((c) => ({
      id: c.id,
      status: c.status as "PENDING" | "REJECTED" | "REVOKED",
      createdAt: c.createdAt.toISOString(),
      reviewedAt: c.reviewedAt?.toISOString() ?? null,
      reasonLabel: c.rejectionReason ? ((CLAIM_REJECT_REASON_LABEL as Record<string, string>)[c.rejectionReason] ?? null) : null,
      campsite: { slug: c.campsite.slug, title: campTitle(c.campsite).title },
    })),
  }
}
