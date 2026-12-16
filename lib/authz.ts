/**
 * Yetki modeli (docs/PLAN.md §4). TEK yetki noktası: sunucu action/route'larının
 * hepsi `can()` üzerinden geçer; UI yalnızca düğme gizlemek için kullanır.
 * Saf fonksiyonlar: DB/Next bağımlılığı yok (edge ve istemcide de güvenle import edilir).
 */

export type Role = "MEMBER" | "MODERATOR" | "ADMIN"
export type UserStatus = "ACTIVE" | "SUSPENDED" | "DELETED"

export type AuthzUser = {
  id: string
  role: Role
  status: UserStatus
  /** Askı bitiş zamanı; geçmişteyse askı sona ermiş sayılır. */
  suspendedUntil?: Date | string | null
  /** E-postası doğrulanmamış kullanıcı = okuma + hesap ayarları. */
  emailVerified: boolean
  /** Güncel KVKK rızası yok: yalnızca okuma ve hesap ayarları (rıza verme/çıkış) açık. */
  needsConsent?: boolean
}

export const ACTIONS = [
  // Herkes
  "content.read",
  // Hesap (giriş yapmış herkes; askıdakiler dahil — KVKK hakları askıda da geçerli)
  "account.manage",
  // Doğrulanmış üye
  "review.create",
  "review.edit",
  "review.delete",
  "review.reply",
  "review.vote",
  "forum.topic.create",
  "forum.post.create",
  "forum.post.edit",
  "forum.post.delete",
  "forum.like",
  "favorite.manage",
  "stay.mark",
  "photo.upload",
  "photo.delete",
  "campsite.suggest",
  // Askıdakiler dahil giriş yapmış herkes
  "report.create",
  // Moderatör+
  "admin.access",
  "content.hide",
  "content.delete",
  "topic.lock",
  "topic.pin",
  "topic.move",
  "user.warn",
  "user.suspend",
  "suggestion.review",
  "campsite.edit",
  "report.handle",
  "campsite.claim.review",
  // Yalnızca admin
  "forum.category.manage",
  "campsite.merge",
  "campsite.claim.revoke",
  "osm.import",
  "google.match",
  "role.assign",
  "user.delete",
  "stats.view",
  "audit.view",
  "site.content.edit",
] as const

export type Action = (typeof ACTIONS)[number]

/** Eylemin hedefi hakkında bağlam (alanlar eyleme göre isteğe bağlı). */
export type AuthzResource = {
  /** İçeriğin sahibi (kendi içeriğini düzenleme/silme). */
  ownerId?: string
  /** user.suspend / user.warn / role.assign / user.delete için hedef kullanıcı. */
  targetUser?: { id: string; role: Role }
  /** forum.post.create için: konu kilitli mi. */
  topicLocked?: boolean
}

const rank: Record<Role, number> = { MEMBER: 0, MODERATOR: 1, ADMIN: 2 }

export function isSuspended(user: Pick<AuthzUser, "status" | "suspendedUntil">, now = new Date()): boolean {
  if (user.status !== "SUSPENDED") return false
  if (!user.suspendedUntil) return true
  return new Date(user.suspendedUntil).getTime() > now.getTime()
}

export function isModerator(user: Pick<AuthzUser, "role"> | null | undefined): boolean {
  return !!user && rank[user.role] >= rank.MODERATOR
}

export function isAdmin(user: Pick<AuthzUser, "role"> | null | undefined): boolean {
  return !!user && user.role === "ADMIN"
}

const MEMBER_ACTIONS = new Set<Action>([
  "review.create",
  "review.edit",
  "review.delete",
  "review.reply",
  "review.vote",
  "forum.topic.create",
  "forum.post.create",
  "forum.post.edit",
  "forum.post.delete",
  "forum.like",
  "favorite.manage",
  "stay.mark",
  "photo.upload",
  "photo.delete",
  "campsite.suggest",
])

const MODERATOR_ACTIONS = new Set<Action>([
  "admin.access",
  "content.hide",
  "content.delete",
  "topic.lock",
  "topic.pin",
  "topic.move",
  "user.warn",
  "user.suspend",
  "suggestion.review",
  "campsite.edit",
  "report.handle",
  "campsite.claim.review",
])

const ADMIN_ACTIONS = new Set<Action>([
  "forum.category.manage",
  "campsite.merge",
  "campsite.claim.revoke",
  "osm.import",
  "google.match",
  "role.assign",
  "user.delete",
  "stats.view",
  "audit.view",
  "site.content.edit",
])

/** Yalnızca sahibi düzenleyebilir (moderatör içeriği gizler/siler, düzenlemez). */
const OWNER_ONLY = new Set<Action>(["review.edit", "forum.post.edit"])

/** Sahibi veya moderatör+ silebilir. */
const OWN_OR_MOD = new Set<Action>(["review.delete", "forum.post.delete", "photo.delete"])

/** Üye eylemi reddedilince nedenini ve çözümünü söyler (genel "yetkin yok" yerine). */
export function deniedMessage(user: AuthzUser): string {
  if (user.needsConsent) return "Aydınlatma metnimiz güncellendi. Sayfayı yenile, onayını ver, sonra tekrar dene."
  if (isSuspended(user)) return "Hesabın askıda olduğu için bunu yapamazsın."
  if (!user.emailVerified) return "Önce e-posta adresini doğrulaman gerekiyor."
  return "Bu işlem için yetkin yok."
}

export function can(user: AuthzUser | null | undefined, action: Action, resource: AuthzResource = {}): boolean {
  if (action === "content.read") return true
  if (!user) return false
  if (user.status === "DELETED") return false
  if (user.needsConsent) return action === "account.manage"

  const suspended = isSuspended(user)

  // Hesap ayarları, KVKK (veri indir/sil): askıdakiler dahil
  if (action === "account.manage") return true
  // Şikâyet: askıdakiler dahil, ama e-postası doğrulanmış olmalı
  if (action === "report.create") return user.emailVerified

  // Askıdaki üye: yalnızca yukarıdakiler (moderatör olsa bile — askı rol yetkisini düşürür)
  if (suspended) return false

  // E-postası doğrulanmamış: okuma + hesap ayarları
  if (!user.emailVerified) return false

  if (MEMBER_ACTIONS.has(action)) {
    if (OWNER_ONLY.has(action)) return !!resource.ownerId && resource.ownerId === user.id
    if (OWN_OR_MOD.has(action)) {
      if (isModerator(user)) return true
      return !!resource.ownerId && resource.ownerId === user.id
    }
    if (action === "forum.post.create" && resource.topicLocked) return isModerator(user)
    return true
  }

  if (MODERATOR_ACTIONS.has(action)) {
    if (!isModerator(user)) return false
    if (action === "user.suspend" || action === "user.warn") {
      const target = resource.targetUser
      if (!target) return false
      if (target.id === user.id) return false // kendine uygulanamaz
      // Moderatör yalnızca üyelere; admin herkese (kendisi hariç)
      if (user.role === "MODERATOR") return target.role === "MEMBER"
      return true
    }
    return true
  }

  if (ADMIN_ACTIONS.has(action)) {
    if (!isAdmin(user)) return false
    if (action === "role.assign" || action === "user.delete") {
      const target = resource.targetUser
      if (target && target.id === user.id) return false // kendi rolünü değiştiremez / kendini yönetimden silemez (hesap ayarlarından silinir)
    }
    return true
  }

  return false
}

/** Sunucu kodunda kullanım: yetki yoksa hata fırlatır. */
export class ForbiddenError extends Error {
  constructor(public action: Action) {
    super(`Bu işlem için yetkiniz yok (${action})`)
    this.name = "ForbiddenError"
  }
}

export function assertCan(user: AuthzUser | null | undefined, action: Action, resource?: AuthzResource): asserts user is AuthzUser {
  if (!can(user, action, resource)) throw new ForbiddenError(action)
}
