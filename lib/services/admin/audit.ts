import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { auditActionLabel, CAMPSITE_FIELD_LABEL, SUGGESTION_REJECT_REASON_LABEL, type SuggestionRejectReason, PHOTO_REJECT_REASON_LABEL, ROLE_LABEL, SUSPEND_DURATION_LABEL, type PhotoRejectReason, type SuspendDuration } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"

/**
 * Denetim kaydı (AuditLog, append-only). Yazma: her moderasyon eylemi KENDİ transaction'ında `writeAudit` çağırır.
 * KVKK/gizlilik: e-posta ve içerik metni metadata'ya YAZILMAZ; yalnızca gerekçe (moderatörün yazdığı), süre, rol, sayılar,
 * hedef yazarın kimliği (`targetUserId`).
 */

export const AUDIT_PAGE_SIZE = 50

type Tx = Prisma.TransactionClient

export type AuditEntry = {
  actorId: string | null
  action: string
  targetType: string
  targetId: string
  /** Yalnızca skaler/kimlik alanları; içerik metni ve e-posta KOYMA. */
  metadata?: Record<string, string | number | boolean | null | undefined>
  /** `getClientIp()` sonucu; "unknown" kaydedilmez. */
  ip?: string | null
}

export async function writeAudit(tx: Tx, e: AuditEntry): Promise<void> {
  const meta: Record<string, string | number | boolean | null> = {}
  for (const [k, v] of Object.entries(e.metadata ?? {})) if (v !== undefined) meta[k] = v
  await tx.auditLog.create({
    data: {
      actorId: e.actorId,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      metadata: Object.keys(meta).length ? (meta as Prisma.InputJsonObject) : Prisma.DbNull,
      ip: e.ip && e.ip !== "unknown" ? e.ip : null,
    },
  })
}

// ---------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------

export type AuditListItem = {
  id: string
  createdAt: string
  actor: { id: string; username: string; displayName: string } | null
  action: string
  /** Türkçe etiket; bilinmeyen kod olduğu gibi. */
  actionLabel: string
  targetType: string
  targetId: string
  /** Yönetim içi bağlantı (yalnızca USER hedefi); yoksa null. */
  targetHref: string | null
  /** Gerekçe/süre/rol özeti (düz metin); yoksa null. IP hiçbir zaman döndürülmez. */
  summary: string | null
}

export type AuditPage = { items: AuditListItem[]; page: number; pageCount: number; total: number; pageSize: number }

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null
}

/** Metadata → okunabilir özet. Bilinen anahtarlar sırayla; hepsi kısaltılır. */
export function summarizeAuditMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null
  const m = metadata as Record<string, unknown>
  const parts: string[] = []
  const reason = str(m.reason)
  if (reason) parts.push(`Gerekçe: ${reason.length > 200 ? `${reason.slice(0, 200)}…` : reason}`)
  const photo = str(m.photoReason)
  if (photo) parts.push(`Neden: ${PHOTO_REJECT_REASON_LABEL[photo as PhotoRejectReason] ?? photo}`)
  const dur = str(m.duration)
  if (dur) parts.push(`Süre: ${SUSPEND_DURATION_LABEL[dur as SuspendDuration] ?? dur}`)
  const from = str(m.from)
  const to = str(m.to)
  if (from && to) parts.push(`Rol: ${ROLE_LABEL[from as keyof typeof ROLE_LABEL] ?? from} → ${ROLE_LABEL[to as keyof typeof ROLE_LABEL] ?? to}`)
  const fromPath = str(m.fromPath)
  const toPath = str(m.toPath)
  if (fromPath && toPath) parts.push(`Adres: ${fromPath} → ${toPath}`)
  const slug = str(m.slug)
  if (slug) parts.push(`Adres: ${slug}`)
  if (typeof m.resolvedReports === "number" && m.resolvedReports > 0) parts.push(`${m.resolvedReports} şikâyet kapandı`)
  const fields = str(m.fields)
  if (fields) parts.push(`Alanlar: ${fields.split(",").map((f) => CAMPSITE_FIELD_LABEL[f] ?? f).join(", ")}`)
  const field = str(m.field)
  if (field) parts.push(`Alan: ${CAMPSITE_FIELD_LABEL[field] ?? field}`)
  const rr = str(m.rejectReason)
  if (rr) parts.push(`Neden: ${SUGGESTION_REJECT_REASON_LABEL[rr as SuggestionRejectReason] ?? rr}`)
  if (typeof m.mergedReviews === "number") parts.push(`${m.mergedReviews} yorum, ${m.mergedPhotos ?? 0} fotoğraf taşındı`)
  if (m.topicAlsoChanged === true) parts.push("Konu da etkilendi")
  if (typeof m.changedFields === "number" && m.changedFields > 0) parts.push(`${m.changedFields} metin alanı değişti`)
  if (m.faqChanged === true) parts.push("SSS güncellendi")
  const mode = str(m.contentMode)
  if (mode) parts.push(mode === "delete" ? "İçerikler silindi" : "İçerikler anonimleştirildi")
  return parts.length ? parts.join(" · ") : null
}

function toItem(r: {
  id: string
  createdAt: Date
  action: string
  targetType: string
  targetId: string
  metadata: Prisma.JsonValue
  actor: { id: string; username: string; displayName: string; status: string } | null
}): AuditListItem {
  return {
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    actor: r.actor ? (r.actor.status === "DELETED" ? { id: r.actor.id, username: r.actor.username, displayName: "Silinmiş üye" } : { id: r.actor.id, username: r.actor.username, displayName: r.actor.displayName }) : null,
    action: r.action,
    actionLabel: auditActionLabel(r.action),
    targetType: r.targetType,
    targetId: r.targetId,
    targetHref: r.targetType === "USER" ? `/admin/kullanicilar/${r.targetId}` : null,
    summary: summarizeAuditMetadata(r.metadata),
  }
}

const ACTOR_SELECT = { select: { id: true, username: true, displayName: true, status: true } } as const

/**
 * Bir kullanıcıyı ilgilendiren kayıtlar: hedefi o kullanıcı VEYA içeriğinin yazarı. `targetUserId` yönetim servislerinin,
 * `authorId` ise forum.ts `deletePost` ve review-social.ts `deleteReply`'ın (moderatörün herkese açık arayüzden sildiği içerik)
 * yazdığı anahtardır; ikisi de canlı. İfade indeksi eklenmedi: Prisma'nın JSON yol filtresi (`#>`) `->>` ifade indeksini
 * kullanmaz ve tablo küçük (yalnızca moderasyon eylemleri); sorgular zaten sayfalı/limitli. Büyürse ayrı `targetUserId` sütunu.
 */
export function aboutUserWhere(userId: string): Prisma.AuditLogWhereInput {
  return {
    OR: [
      { targetType: "USER", targetId: userId },
      { metadata: { path: ["targetUserId"], equals: userId } },
      { metadata: { path: ["authorId"], equals: userId } },
    ],
  }
}

/** Yalnızca admin (`audit.view`). Filtreler: eylem kodu, aktör kullanıcı adı, hedef kullanıcı adı. */
export async function listAuditLog(
  viewer: AuthzUser,
  filter: { action?: string; actor?: string; targetUser?: string; page?: number } = {},
): Promise<AuditPage> {
  assertCan(viewer, "audit.view")
  const and: Prisma.AuditLogWhereInput[] = []
  if (filter.action) and.push({ action: filter.action })
  const lookup = async (name: string) => (await prisma.user.findFirst({ where: { username: { equals: name.trim().replace(/^@/, ""), mode: "insensitive" } }, select: { id: true } }))?.id ?? null
  if (filter.actor?.trim()) {
    const id = await lookup(filter.actor)
    and.push({ actorId: id ?? "__none__" })
  }
  if (filter.targetUser?.trim()) {
    const id = await lookup(filter.targetUser)
    and.push(id ? aboutUserWhere(id) : { id: "__none__" })
  }
  const where: Prisma.AuditLogWhereInput = and.length ? { AND: and } : {}
  const total = await prisma.auditLog.count({ where })
  const pageCount = Math.max(Math.ceil(total / AUDIT_PAGE_SIZE), 1)
  const page = Math.min(Math.max(Math.trunc(filter.page ?? 1) || 1, 1), pageCount)
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
    select: { id: true, createdAt: true, action: true, targetType: true, targetId: true, metadata: true, actor: ACTOR_SELECT },
  })
  return { items: rows.map(toItem), page, pageCount, total, pageSize: AUDIT_PAGE_SIZE }
}

/** Filtre açılır listesi için kayıtlı eylem kodları (etiketli). */
export async function listAuditActions(viewer: AuthzUser): Promise<{ action: string; label: string }[]> {
  assertCan(viewer, "audit.view")
  const rows = await prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } })
  return rows.map((r) => ({ action: r.action, label: auditActionLabel(r.action) }))
}

/** Bir üyenin moderasyon geçmişi (moderatör de görür; yalnızca bu üyeye ait kayıtlar). */
export async function listModerationHistory(viewer: AuthzUser, userId: string, limit = 30): Promise<AuditListItem[]> {
  assertCan(viewer, "admin.access")
  const rows = await prisma.auditLog.findMany({
    where: aboutUserWhere(userId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(limit, 1), 100),
    select: { id: true, createdAt: true, action: true, targetType: true, targetId: true, metadata: true, actor: ACTOR_SELECT },
  })
  return rows.map(toItem)
}
