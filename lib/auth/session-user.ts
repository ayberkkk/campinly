import type { Session } from "next-auth"
import type { AuthzUser } from "@/lib/authz"

/** Oturum kullanıcısını can() için AuthzUser'a çevirir. */
export function toAuthzUser(user: Session["user"] | null | undefined): AuthzUser | null {
  if (!user?.id) return null
  return {
    id: user.id,
    role: user.role,
    status: user.status,
    suspendedUntil: user.suspendedUntil,
    emailVerified: user.verified,
    needsConsent: user.needsConsent,
  }
}
