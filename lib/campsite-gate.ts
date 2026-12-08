import { prisma } from "@/lib/db"

/**
 * proxy.ts için `/kamp/:slug` ön kapısı: gerçek HTTP durumları (404 / 308) üretmek için hafif arama.
 * (Sayfa seviyesindeki notFound()/permanentRedirect() yedekleri korunur; streaming başlamış yanıtta durum 200 kalabilir.)
 * Sonuç ~60 sn işlem içinde tutulur (negatifler dahil; sayısı sınırlı). Veritabanı hatasında null döner => proxy yanıtı geçirir.
 */
export type SlugGate = { type: "ok" } | { type: "redirect"; slug: string } | { type: "notFound" }

const TTL_MS = 60_000
const MAX_ENTRIES = 5000
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const globalForGate = globalThis as unknown as { slugGate?: Map<string, { at: number; value: SlugGate }> }

export function isValidSlug(s: string): boolean {
  return s.length > 0 && s.length <= 200 && SLUG_RE.test(s)
}

async function followMerged(startId: string | null): Promise<string | null> {
  let id = startId
  for (let hop = 0; hop < 5 && id; hop++) {
    const c = await prisma.campsite.findUnique({ where: { id }, select: { slug: true, status: true, mergedIntoId: true } })
    if (!c) return null
    if (c.status === "PUBLISHED") return c.slug
    if (c.status !== "MERGED") return null
    id = c.mergedIntoId
  }
  return null
}

async function lookup(slug: string): Promise<SlugGate> {
  const c = await prisma.campsite.findUnique({ where: { slug }, select: { status: true, mergedIntoId: true } })
  if (c) {
    if (c.status === "PUBLISHED") return { type: "ok" }
    if (c.status !== "MERGED") return { type: "notFound" }
    const t = await followMerged(c.mergedIntoId)
    return t && t !== slug ? { type: "redirect", slug: t } : { type: "notFound" }
  }
  const r = await prisma.campsiteRedirect.findUnique({ where: { oldSlug: slug }, select: { campsiteId: true } })
  if (!r) return { type: "notFound" }
  const t = await followMerged(r.campsiteId)
  return t && t !== slug ? { type: "redirect", slug: t } : { type: "notFound" }
}

/** `slug` küçük harfli ve geçerli olmalıdır (çağıran doğrular). */
export async function resolveSlugGate(slug: string): Promise<SlugGate | null> {
  const cache = (globalForGate.slugGate ??= new Map())
  const hit = cache.get(slug)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  try {
    const value = await lookup(slug)
    if (cache.size >= MAX_ENTRIES) {
      const now = Date.now()
      for (const [k, v] of cache) if (now - v.at >= TTL_MS) cache.delete(k)
      if (cache.size >= MAX_ENTRIES) cache.clear()
    }
    cache.set(slug, { at: Date.now(), value })
    return value
  } catch (err) {
    console.error("[proxy] kamp slug araması başarısız (geçiriliyor)", err)
    return null
  }
}

export function clearSlugGateCache(): void {
  globalForGate.slugGate?.clear()
}
