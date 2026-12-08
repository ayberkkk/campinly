import { publicUrl } from "@/lib/storage/url"
import type { Role, UserStatus } from "@/lib/authz"
import type { JWT } from "@auth/core/jwt"

/** DB'den rol/durum tazeleme aralığı (ms): askı/rol değişikliği en geç bu sürede oturuma yansır. */
export const REFRESH_MS = 5 * 60 * 1000

export type JwtDbUser = {
  id: string
  email: string
  displayName: string
  username: string
  role: Role
  status: UserStatus
  suspendedUntil: Date | null
  emailVerified: Date | null
  avatarKey: string | null
  image: string | null
  sessionsValidAfter: Date | null
}

export type JwtDeps = {
  loadUser: (id: string) => Promise<JwtDbUser | null>
  /** Kullanıcının güncel sürümde aktif KVKK aydınlatma rızası var mı. */
  hasCurrentConsent: (userId: string) => Promise<boolean>
  now?: () => number
}

/**
 * Auth.js jwt callback mantığı (test edilebilsin diye ayrı).
 *  - Oturum açılışında `authAt` damgalanır. NOT: Auth.js her /session çağrısında `iat`'i yeniler,
 *    bu yüzden geçersiz kılma `iat` ile değil bu özel damga ile karşılaştırılır.
 *  - null döndürmek oturumu sonlandırır (silinmiş hesap veya sessionsValidAfter öncesi oturum).
 */
export async function buildJwt(
  params: { token: JWT; user?: { id?: string } | null; trigger?: string },
  deps: JwtDeps,
): Promise<JWT | null> {
  const { token, user, trigger } = params
  const now = (deps.now ?? Date.now)()
  if (user) token.authAt = now

  const stale = !token.checkedAt || now - token.checkedAt > REFRESH_MS
  if (!user && !stale && trigger !== "update") return token

  const id = user?.id ?? token.id
  if (!id) return token
  const db = await deps.loadUser(id)
  if (!db || db.status === "DELETED") return null
  if (db.sessionsValidAfter && (token.authAt ?? 0) < db.sessionsValidAfter.getTime()) return null

  token.id = db.id
  token.email = db.email
  token.name = db.displayName
  token.username = db.username
  token.role = db.role
  token.status = db.status
  token.suspendedUntil = db.suspendedUntil ? db.suspendedUntil.toISOString() : null
  token.emailVerified = db.emailVerified !== null
  token.needsConsent = !(await deps.hasCurrentConsent(db.id))
  token.picture = db.avatarKey ? publicUrl(db.avatarKey) : db.image
  token.checkedAt = now
  return token
}

