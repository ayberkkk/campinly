import "server-only"
import { auth } from "@/auth"
import type { AuthzUser } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"

/**
 * Hesap yazma eylemleri için oturum kullanıcısı: JWT (en çok ~5 dk bayat) yerine DB durumu da doğrulanır.
 * Silinmiş hesap = oturumsuz (null). Askıdaki üye KVKK haklarını kullanabilir (authz: account.manage), bu yüzden düşmez.
 */
export async function getLiveAccountUser(): Promise<{ user: AuthzUser; authAt: number } | null> {
  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) return null
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { status: true, deletedAt: true } })
  if (!row || row.status === "DELETED" || row.deletedAt) return null
  return { user: { ...user, status: row.status }, authAt: session?.user?.authAt ?? 0 }
}
