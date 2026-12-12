import { prisma } from "@/lib/db"

/**
 * proxy.ts için blog ve il/ilçe sayfalarının ön kapısı: gerçek 404 (kabuk akışla gönderildiğinden sayfadaki notFound() 200 kalır).
 * Sonuç ~60 sn işlem içinde tutulur. Veritabanı hatasında null döner => proxy yanıtı geçirir.
 */
export type PageGate = { type: "ok" } | { type: "notFound" }

const TTL_MS = 60_000
const MAX_ENTRIES = 5000
const globalForGate = globalThis as unknown as { pageGate?: Map<string, { at: number; value: PageGate }> }

/** `[yazı]`, `["konu", konu]` */
async function blogExists(parts: string[]): Promise<boolean> {
  const where = parts.length === 1 ? { slug: parts[0] } : parts[0] === "konu" ? { topic: parts[1] } : null
  return !!where && !!(await prisma.blogPost.findFirst({ where: { ...where, status: "PUBLISHED" }, select: { id: true } }))
}

/** `[il]`, `[il, ilçe]`; ilçe ancak yayında alanı varsa sayfadır. */
async function placeExists([il, ilce]: string[]): Promise<boolean> {
  if (!ilce) return !!(await prisma.province.findUnique({ where: { slug: il }, select: { id: true } }))
  return !!(await prisma.campsite.findFirst({ where: { status: "PUBLISHED", district: { slug: ilce, province: { slug: il } } }, select: { id: true } }))
}

/** Parçalar küçük harfli ve geçerli slug olmalıdır (çağıran doğrular). */
export async function resolvePageGate(section: "blog" | "kamp-alanlari", parts: string[]): Promise<PageGate | null> {
  const cache = (globalForGate.pageGate ??= new Map())
  const key = `${section}/${parts.join("/")}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  try {
    const value: PageGate = { type: (await (section === "blog" ? blogExists(parts) : placeExists(parts))) ? "ok" : "notFound" }
    if (cache.size >= MAX_ENTRIES) cache.clear()
    cache.set(key, { at: Date.now(), value })
    return value
  } catch (err) {
    console.error("[proxy] sayfa araması başarısız (geçiriliyor)", err)
    return null
  }
}

/** Yazı yayınlanınca, kaldırılınca ya da silinince sonuç beklemeden tazelensin. */
export function forgetBlogGate(): void {
  for (const key of globalForGate.pageGate?.keys() ?? []) if (key.startsWith("blog/")) globalForGate.pageGate?.delete(key)
}
