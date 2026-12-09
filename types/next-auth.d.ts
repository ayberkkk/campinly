import type { DefaultSession } from "next-auth"
import type { Role, UserStatus } from "@/lib/authz"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      email: string
      username: string
      name: string | null
      image: string | null
      role: Role
      /** ACTIVE | SUSPENDED (DELETED oturum açamaz). */
      status: UserStatus
      /** Askı bitişi (ISO) — süresi dolmuş askı yetkiyi kısıtlamaz. */
      suspendedUntil: string | null
      /** E-posta doğrulanmış mı (oturum açanlar için her zaman true; can() için taşınır). */
      verified: boolean
      /** Güncel KVKK aydınlatma rızası yok: /hesap/onay'a yönlendirilir. */
      needsConsent: boolean
      /** Bu oturumun açıldığı an (ms); hassas işlemlerde "yakın zamanda giriş" denetimi için. */
      authAt: number
    } & DefaultSession["user"]
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string
    username?: string
    role?: Role
    status?: UserStatus
    suspendedUntil?: string | null
    picture?: string | null
    emailVerified?: boolean
    needsConsent?: boolean
    /** Oturum açılış zamanı (ms). iat Auth.js tarafından yenilendiği için geçersiz kılmada bu kullanılır. */
    authAt?: number
    /** Son DB tazeleme zamanı (ms). */
    checkedAt?: number
  }
}
