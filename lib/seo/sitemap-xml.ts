import type { SitemapEntry } from "@/lib/services/sitemap-data"

/**
 * Site haritası türlere bölünür: /sitemap.xml bir dizin (sitemapindex), her tür /sitemaps/<tür>.xml.
 * Search Console "Sayfalar" raporu site haritasına göre süzülebildiği için kampların kaçının dizinde
 * olduğu tek tek URL incelemeden görülür. Yeni bir yol türü eklenirse `sitemapGroup` güncellenmeli.
 */
export const SITEMAP_GROUPS = ["sayfalar", "yerler", "kamplar", "blog", "forum"] as const
export type SitemapGroup = (typeof SITEMAP_GROUPS)[number]

export const isSitemapGroup = (v: string | undefined): v is SitemapGroup => (SITEMAP_GROUPS as readonly string[]).includes(v ?? "")

export function sitemapGroup(url: string): SitemapGroup {
  switch (new URL(url).pathname.split("/")[1]) {
    case "kamp":
      return "kamplar"
    case "kamp-alanlari":
      return "yerler"
    case "blog":
      return "blog"
    case "forum":
      return "forum"
    default:
      return "sayfalar"
  }
}

export const sitemapPath = (g: SitemapGroup) => `/sitemaps/${g}.xml`

const escapeXml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!)

/** `use cache` sonrası tarih Date ya da metin gelebilir; geçersizse lastmod yazılmaz. */
function isoDate(d: Date | string | undefined): string | undefined {
  if (!d) return undefined
  const t = new Date(d)
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString()
}

const lastmodTag = (d: Date | string | undefined) => {
  const iso = isoDate(d)
  return iso ? `<lastmod>${iso}</lastmod>` : ""
}

export function renderUrlset(entries: readonly SitemapEntry[]): string {
  const rows = entries.map((e) => `<url><loc>${escapeXml(e.url)}</loc>${lastmodTag(e.lastModified)}</url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`
}

/** Boş türler dizine girmez (ör. yazı yokken blog). lastmod = türdeki en yeni tarih, hiç yoksa yazılmaz. */
export function renderSitemapIndex(entries: readonly SitemapEntry[], toAbsolute: (path: string) => string): string {
  const latest = new Map<SitemapGroup, number | undefined>()
  for (const e of entries) {
    const g = sitemapGroup(e.url)
    const t = isoDate(e.lastModified)
    const prev = latest.get(g)
    latest.set(g, t ? Math.max(prev ?? 0, Date.parse(t)) : prev)
  }
  const rows = SITEMAP_GROUPS.filter((g) => latest.has(g)).map((g) => {
    const t = latest.get(g)
    return `<sitemap><loc>${escapeXml(toAbsolute(sitemapPath(g)))}</loc>${t ? `<lastmod>${new Date(t).toISOString()}</lastmod>` : ""}</sitemap>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</sitemapindex>\n`
}

export const xmlResponse = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "application/xml; charset=utf-8" } })
