import Google from "next-auth/providers/google"
import type { Provider } from "next-auth/providers"

/**
 * Google yalnızca GOOGLE_CLIENT_ID ve GOOGLE_CLIENT_SECRET tanımlıysa etkin.
 * (fr: giriş/kayıt sayfalarında `googleEnabled` ile butonu gizleyin; yalnızca sunucuda import edin.)
 */
export const googleEnabled: boolean = Boolean(
  process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
)

export function googleProvider(): Provider[] {
  if (!googleEnabled) return []
  return [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!.trim(),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      // Aynı e-postalı mevcut hesaba bağlama: YALNIZCA mevcut hesabın e-postası doğrulanmışsa
      // (auth.ts signIn callback'i bunu zorlar; doğrulanmamışsa girişi reddeder).
      allowDangerousEmailAccountLinking: true,
    }),
  ]
}
