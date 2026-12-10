import "server-only"
import { auth } from "@/auth"
import type { AuthzUser } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"

/**
 * Yönetim eylemleri için oturum kullanıcısı: rol, durum ve askı JWT'den (≤5 dk bayat) DEĞİL anlık DB'den okunur.
 * Silinmiş hesap = oturumsuz (null).
 */
export async function getLiveActor(): Promise<AuthzUser | null> {
  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) return null
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true, status: true, suspendedUntil: true, emailVerified: true, deletedAt: true } })
  if (!row || row.status === "DELETED" || row.deletedAt) return null
  return { ...user, role: row.role, status: row.status, suspendedUntil: row.suspendedUntil, emailVerified: !!row.emailVerified }
}
