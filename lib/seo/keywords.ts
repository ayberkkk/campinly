/**
 * Sayfa başına <meta name="keywords"> listeleri. Değerler yalnız sayfanın kendi verisinden (il/ilçe adı, kayıtlı sayılar, kamp adı, yazı konusu) üretilir.
 * Not: Google ve Bing bu etiketi sıralamada kullanmaz; site içi tutarlılık ve SEO araçlarında görünürlük için yazılır.
 */
import type { PlaceSummary } from "@/lib/services/places"

const MAX = 10
const lower = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim()

/** Küçük harfe çevirir, boşları ve tekrarları atar, en çok MAX terim. */
export function keywordList(items: (string | null | undefined | false)[]): string[] {
  const out: string[] = []
  for (const it of items) {
    if (!it) continue
    const k = lower(it)
    if (k && !out.includes(k)) out.push(k)
    if (out.length >= MAX) break
  }
  return out
}

export const SITE_KEYWORDS = keywordList([
  "kamp alanları", "karavan parkı", "kamp yerleri", "ücretsiz kamp alanları", "çadır kampı",
  "kamp haritası", "türkiye kamp rehberi", "karavan kamp alanları",
])

export const MAP_KEYWORDS = keywordList(["kamp haritası", "kamp alanları haritası", "karavan parkı haritası", "türkiye kamp haritası", "yakınımdaki kamp alanları"])
export const BLOG_KEYWORDS = keywordList(["kamp blogu", "kamp rehberi", "kamp rotaları", "kamp ekipmanı", "ilk kamp", "karavan rehberi"])
export const FORUM_KEYWORDS = keywordList(["kamp forumu", "karavan forumu", "kamp ekipmanı tavsiyesi", "kamp rotası", "kamp arkadaşı"])

/** İl / ilçe sayfası: yalnız kayıtlı sayısı > 0 olan özellikler eklenir. `parent` ilçe sayfasında il adıdır. */
export function placeKeywords(name: string, s: PlaceSummary, parent?: string): string[] {
  return keywordList([
    `${name} kamp alanları`,
    `${name} kamp yerleri`,
    parent && `${parent} ${name} kamp`,
    s.caravan > 0 && `${name} karavan parkı`,
    s.free > 0 && `${name} ücretsiz kamp alanları`,
    (s.sea ?? 0) > 0 && `${name} deniz kenarı kamp`,
    (s.forest ?? 0) > 0 && `${name} orman kampı`,
    `${name} çadır kampı`,
    parent && `${parent} kamp alanları`,
  ])
}

/** Liste sayfası (/kamp-alanlari): il süzgeci varsa o ile göre. */
export function listKeywords(il?: string): string[] {
  return il
    ? keywordList([`${il} kamp alanları`, `${il} karavan parkları`, `${il} kamp yerleri`])
    : keywordList(["türkiye kamp alanları", "karavan parkları", "kamp yerleri", "ücretsiz kamp alanları", "çadır kampı"])
}

/** Kamp sayfası. Adsız kampın üretilmiş adı ("Kemer'de kamp alanı") anahtar kelime olarak yazılmaz. */
export function campKeywords(c: {
  name: string; unnamed: boolean; kind: string; free: boolean
  province?: { name: string } | null; district?: { name: string } | null
}): string[] {
  const p = c.province?.name, d = c.district?.name
  return keywordList([
    !c.unnamed && c.name,
    !c.unnamed && d && `${c.name} ${d}`,
    d && `${d} ${c.kind}`,
    p && `${p} ${c.kind}`,
    d && `${d} kamp alanları`,
    p && `${p} kamp alanları`,
    c.free && (d || p) && `${d ?? p} ücretsiz kamp`,
  ])
}

/** Blog yazısı: başlığın ilk cümleciği (":" ya da "?" öncesi) ve konu adı. */
export function blogPostKeywords(title: string, topic: string): string[] {
  const head = title.split(/[:?]/)[0]
  return keywordList([head, topic, `${topic} kamp`, "kamp rehberi"])
}

export function blogTopicKeywords(topic: string): string[] {
  return keywordList([topic, `${topic} kamp`, "kamp yazıları", "kamp rehberi"])
}
