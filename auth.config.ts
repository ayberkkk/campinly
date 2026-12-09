import type { NextAuthConfig } from "next-auth"
import type { Role, UserStatus } from "@/lib/authz"

/**
 * Edge-safe Auth.js yapılandırması (DB/argon2/nodemailer YOK).
 * proxy.ts bunu kullanır; tam yapılandırma auth.ts içindedir.
 */
export const authConfig = {
  providers: [],
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/giris", error: "/giris" },
  callbacks: {
    // JWT -> oturum eşlemesi (DB'siz). jwt callback'i auth.ts'te DB ile genişletilir.
    session({ session, token }) {
      if (token.id) {
        session.user.id = token.id
        session.user.username = token.username ?? ""
        session.user.role = (token.role ?? "MEMBER") as Role
        session.user.status = (token.status ?? "ACTIVE") as UserStatus
        session.user.suspendedUntil = token.suspendedUntil ?? null
        session.user.verified = token.emailVerified ?? false
        session.user.needsConsent = token.needsConsent ?? false
        session.user.image = token.picture ?? null
        session.user.authAt = token.authAt ?? 0
      }
      return session
    },
  },
} satisfies NextAuthConfig
