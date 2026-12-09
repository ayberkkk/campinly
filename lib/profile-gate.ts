import { prisma } from "@/lib/db"

/**
 * proxy.ts için `/u/:username` ön kapısı: gerçek 404 (sayfadaki notFound() Suspense içinde 200 kalabilir).
 * Yalnızca ACTIVE ve silinmemiş üyeler "ok". Sonuç ~60 sn işlem içinde tutulur. DB hatasında null (proxy geçirir).
 * KVKK: yalnızca var/yok bilgisi; zaten herkese açık profil sayfasının kendisi de bunu açıklar.
 */
export type ProfileGate = { type: "ok" } | { type: "notFound" }

const TTL_MS = 60_000
const MAX_ENTRIES = 5000
const globalForGate = globalThis as unknown as { profileGate?: Map<string, { at: number; value: ProfileGate }> }

/** Üye durumu/adı değişince (askı, silme) sonucu beklemeden tazelemek için. */
export function forgetProfileGate(username: string): void {
  globalForGate.profileGate?.delete(username.toLowerCase())
}

/** Kullanıcı adı küçük harfli ve geçerli olmalıdır (çağıran doğrular). */
export async function resolveProfileGate(username: string): Promise<ProfileGate | null> {
  const cache = (globalForGate.profileGate ??= new Map())
  const hit = cache.get(username)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  try {
    const u = await prisma.user.findFirst({ where: { username, status: "ACTIVE", deletedAt: null }, select: { id: true } })
    const value: ProfileGate = u ? { type: "ok" } : { type: "notFound" }
    if (cache.size >= MAX_ENTRIES) {
      const now = Date.now()
      for (const [k, v] of cache) if (now - v.at >= TTL_MS) cache.delete(k)
      if (cache.size >= MAX_ENTRIES) cache.clear()
    }
    cache.set(username, { at: Date.now(), value })
    return value
  } catch (err) {
    console.error("[proxy] profil araması başarısız (geçiriliyor)", err)
    return null
  }
}
