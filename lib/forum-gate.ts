import { prisma } from "@/lib/db"

/**
 * proxy.ts için `/forum/:kategori[/:konu]` ön kapısı: gerçek 404 üretmek için hafif arama
 * (sayfadaki notFound() Suspense içinde olduğundan durum 200 kalır). Sonuç ~60 sn işlem içinde tutulur
 * (negatifler dahil; sayısı sınırlı). Veritabanı hatasında null döner => proxy yanıtı geçirir.
 */
/** /forum/<ad> altında kategori sluğu OLAMAYAN sabit rotalar (proxy 404 kapısından muaf; seed/yönetim bu sluglarla kategori açmamalı). */
export const RESERVED_FORUM_SLUGS: readonly string[] = ["yeni", "ara"]
export const isReservedForumSlug = (slug: string): boolean => RESERVED_FORUM_SLUGS.includes(slug)

/** `moved`: konu başka kategoriye taşınmış; `to` = `<kategori>/<konu>` (yayındaki güncel adres). */
export type ForumGate = { type: "ok" } | { type: "notFound" } | { type: "moved"; to: string }

const TTL_MS = 60_000
const MAX_ENTRIES = 5000
const globalForGate = globalThis as unknown as { forumGate?: Map<string, { at: number; value: ForumGate }> }

async function lookup(categorySlug: string, topicSlug: string | null): Promise<ForumGate> {
  if (topicSlug === null) {
    const c = await prisma.forumCategory.findUnique({ where: { slug: categorySlug }, select: { id: true } })
    return c ? { type: "ok" } : { type: "notFound" }
  }
  const t = await prisma.forumTopic.findFirst({ where: { slug: topicSlug, status: "PUBLISHED", category: { slug: categorySlug } }, select: { id: true } })
  if (t) return { type: "ok" }
  // Taşınmış konu: adresi denetim kaydında aranır, hedef konunun GÜNCEL adresinden okunur (art arda taşımada zincir oluşmaz).
  const move = await prisma.auditLog.findFirst({
    where: { action: "forum_topic.move", targetType: "FORUM_TOPIC", metadata: { path: ["fromPath"], equals: `${categorySlug}/${topicSlug}` } },
    orderBy: { createdAt: "desc" },
    select: { targetId: true },
  })
  if (!move) return { type: "notFound" }
  const now = await prisma.forumTopic.findFirst({ where: { id: move.targetId, status: "PUBLISHED" }, select: { slug: true, category: { select: { slug: true } } } })
  return now ? { type: "moved", to: `${now.category.slug}/${now.slug}` } : { type: "notFound" }
}

/** Slug'lar küçük harfli ve geçerli olmalıdır (çağıran doğrular). */
export async function resolveForumGate(categorySlug: string, topicSlug: string | null): Promise<ForumGate | null> {
  const key = topicSlug === null ? categorySlug : `${categorySlug}/${topicSlug}`
  const cache = (globalForGate.forumGate ??= new Map())
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  try {
    const value = await lookup(categorySlug, topicSlug)
    if (cache.size >= MAX_ENTRIES) {
      const now = Date.now()
      for (const [k, v] of cache) if (now - v.at >= TTL_MS) cache.delete(k)
      if (cache.size >= MAX_ENTRIES) cache.clear()
    }
    cache.set(key, { at: Date.now(), value })
    return value
  } catch (err) {
    console.error("[proxy] forum araması başarısız (geçiriliyor)", err)
    return null
  }
}

/** Konu açılınca/silinince "yok" (ya da "var") sonucu beklemeden tazelensin. */
export function forgetForumGate(categorySlug: string, topicSlug: string | null): void {
  globalForGate.forumGate?.delete(topicSlug === null ? categorySlug : `${categorySlug}/${topicSlug}`)
}

export function clearForumGateCache(): void {
  globalForGate.forumGate?.clear()
}
