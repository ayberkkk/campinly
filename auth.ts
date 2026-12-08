import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { authConfig } from "@/auth.config"
import { campinlyAdapter } from "@/lib/auth/adapter"
import { buildJwt } from "@/lib/auth/jwt"
import { googleProvider } from "@/lib/auth/providers"
import { loginBlock } from "@/lib/auth/user-state"
import { prisma } from "@/lib/db"
import { ipFromHeaders } from "@/lib/rate-limit"
import { attemptLogin } from "@/lib/services/auth"
import { CONSENT_VERSIONS } from "@/lib/services/consent"
import { loginSchema } from "@/lib/validation/auth"

class InvalidCredentials extends CredentialsSignin {
  code = "invalid_credentials"
}
class Unverified extends CredentialsSignin {
  code = "unverified"
}
class Suspended extends CredentialsSignin {
  code = "suspended"
}
class RateLimited extends CredentialsSignin {
  code = "rate_limited"
}

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter: campinlyAdapter(),
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw)
        if (!parsed.success) throw new InvalidCredentials()
        const res = await attemptLogin(parsed.data.email, parsed.data.password, ipFromHeaders(request.headers))
        if (res.ok) return res.user
        if (res.reason === "unverified") throw new Unverified()
        if (res.reason === "suspended") throw new Suspended()
        if (res.reason === "rate") throw new RateLimited()
        throw new InvalidCredentials()
      },
    }),
    ...googleProvider(),
  ],
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true

      if (!profile?.email || profile.email_verified !== true) return "/giris?error=google_email_unverified"
      const email = profile.email.toLowerCase()

      const linked = await prisma.account.findUnique({
        where: { provider_providerAccountId: { provider: "google", providerAccountId: account.providerAccountId } },
        include: { user: true },
      })
      const existing = linked?.user ?? (await prisma.user.findUnique({ where: { email } }))
      if (existing) {
        const block = loginBlock(existing)
        if (block === "deleted") return "/giris?error=account_unavailable"
        if (block === "suspended") return "/giris?error=suspended"
        if (!linked && !existing.emailVerified) {
          // Öncü kayıt (pre-registration) saldırısı önlemi: e-posta adresini kayıt eden kişi sahibi olmayabilir.
          // Google e-postayı doğruladığı için hesap bu kişiye aittir; saldırganın belirlemiş olabileceği
          // şifreyi sil, e-postayı doğrulanmış say, açık oturumları düşür, bekleyen jetonları iptal et.
          await prisma.$transaction([
            prisma.user.update({
              where: { id: existing.id },
              data: { passwordHash: null, emailVerified: new Date(), sessionsValidAfter: new Date() },
            }),
            prisma.emailToken.deleteMany({ where: { userId: existing.id } }),
          ])
        }
      }
      return true
    },

    jwt: ({ token, user, trigger }) =>
      buildJwt(
        { token, user, trigger },
        {
          loadUser: (id) => prisma.user.findUnique({ where: { id } }),
          hasCurrentConsent: async (userId) =>
            (await prisma.consentRecord.count({
              where: { userId, type: "KVKK_AYDINLATMA", version: CONSENT_VERSIONS.KVKK_AYDINLATMA, revokedAt: null },
            })) > 0,
        },
      ),
  },
})
