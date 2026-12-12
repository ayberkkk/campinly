import "server-only"
import { cookies } from "next/headers"
import { PENDING_TTL_MS } from "@/lib/services/email-tokens"

const NAME = "campinly-dogrulama"

/** E-posta kodunu, kaydı yapan tarayıcıya bağlayan çerez (bkz. lib/services/email-tokens.ts). */
export async function setVerifyCookie(id: string): Promise<void> {
  ;(await cookies()).set(NAME, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: PENDING_TTL_MS / 1000,
  })
}

export async function readVerifyCookie(): Promise<string | null> {
  const v = (await cookies()).get(NAME)?.value
  return v && /^[\w-]{32}$/.test(v) ? v : null
}

export async function clearVerifyCookie(): Promise<void> {
  ;(await cookies()).delete(NAME)
}
